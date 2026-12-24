import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore, saleProfit, returnProfitImpact, customerDue, supplierDue } from '../../lib/store'
import { exportXLSX, exportPDF } from '../../lib/export'
import { ORDER_STATUS } from '../../components/ui'
import { money, fmtDate, fmtDateTime, REPORT_RANGES, rangeBounds, dayKey, downloadCSV } from '../../lib/format'

const BASE_METHODS = ['Cash', 'bKash', 'Nagad', 'Card', 'Bank', 'Capital']
const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0)
// 'YYYY-MM-DD' strings (from date inputs) are local dates; everything else is an ISO timestamp
const dt = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x)) ? new Date(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)) : new Date(x))
const within = (x, b) => !b || (dt(x) >= b[0] && dt(x) < b[1])

export function Accounts() {
  const { db } = useStore()
  const methods = [...new Set([...BASE_METHODS, ...db.sales.map((s) => s.method), ...db.payments.map((p) => p.method), ...db.purchases.map((p) => p.method || 'Cash'), ...db.expenses.map((e) => e.method || 'Cash')].filter(Boolean))]
  const rows = methods.map((m) => {
    const inc =
      sum(db.sales.filter((s) => s.method === m), (s) => s.paid0 ?? s.paid) +
      sum(db.payments.filter((p) => p.type === 'in' && p.method === m), (p) => p.amount) +
      (m === 'Capital' ? +db.settings.openingFund || 0 : 0)
    const out =
      sum(db.purchases.filter((p) => (p.method || 'Cash') === m), (p) => p.paid0 ?? p.paid) +
      sum(db.payments.filter((p) => p.type === 'out' && p.method === m), (p) => p.amount) +
      sum(db.expenses.filter((e) => (e.method || 'Cash') === m), (e) => e.amount) +
      (m === 'Cash' ? sum(db.returns, (r) => r.amount) : 0)
    return { m, inc, out, bal: inc - out }
  })
  const tot = (k) => sum(rows, (r) => r[k])
  return (
    <>
      <div className="pagehead"><h2>Accounts / Accounts</h2><div style={{ display: 'flex', gap: 8 }}><Link className="btn secondary" to="/admin/supplier-ledger">≡ Supplier due / payment</Link></div></div>
      <div className="notice box">Money by method is calculated from sales, purchases, expenses, returns and due payments. (No opening balance)</div>
      <div className="metrics">
        <div className="metric"><div className="label">Total income (Cash In)</div><div className="value">{money(tot('inc'))}</div><div className="accent" /></div>
        <div className="metric"><div className="label">Total spending (Cash Out)</div><div className="value">{money(tot('out'))}</div><div className="accent" /></div>
        <div className="metric"><div className="label">Net balance</div><div className="value">{money(tot('bal'))}</div><div className="accent" /></div>
        <div className="metric"><div className="label">Cash in hand (Cash)</div><div className="value">{money(rows[0].bal)}</div><div className="accent" /></div>
      </div>
      <div className="tablecard">
        <table>
          <thead><tr><th>Method</th><th>In</th><th>Out</th><th>Balance</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.m}><td><b>{r.m}</b></td><td>{money(r.inc)}</td><td>{money(r.out)}</td><td style={{ fontWeight: 700 }}>{money(r.bal)}</td></tr>)}</tbody>
        </table>
      </div>
      <h3 style={{ margin: '18px 2px 8px' }}>Recent due collections / payments</h3>
      <div className="tablecard">
        <table>
          <thead><tr><th>Date</th><th>Type</th><th>Party</th><th>Method</th><th>Amount</th><th>Note</th></tr></thead>
          <tbody>
            {db.payments.slice().reverse().slice(0, 30).map((p) => (
              <tr key={p.id}><td>{fmtDateTime(p.date)}</td><td>{p.type === 'in' ? '⬇ Deposit' : '⬆ Payment'}</td><td>{p.party}</td><td>{p.method}</td><td>{money(p.amount)}</td><td>{p.note}</td></tr>
            ))}
            {!db.payments.length && <tr><td colSpan="6" className="empty">Nothing here</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}

const REPORT_TYPES = [
  ['full', '📊 Full report'], ['sales', '🧾 Sales list'], ['items', '📦 Sales by product'], ['purchases', '🚚 Purchase list'],
  ['expenses', 'Expense'], ['orders', '🛒 Online order'], ['dues', '⏳ Due (Due)'], ['stock', '▣ Stock report'],
]

const isNum = (v) => typeof v === 'number'
function GenericReport({ rep }) {
  const fmt = (v, i) => (isNum(v) && !/^(#|Product count|Qty sold|Stock|Invoices)$/.test(rep.cols[i]) ? money(v) : v)
  const right = (i) => rep.rows.some((r) => isNum(r[i])) || (rep.totals && isNum(rep.totals[i]))
  return (
    <table className="rp-table full">
      <thead><tr>{rep.cols.map((c, i) => <th key={i} style={right(i) ? { textAlign: 'right' } : undefined}>{c}</th>)}</tr></thead>
      <tbody>
        {rep.rows.map((r, k) => <tr key={k}>{r.map((v, i) => <td key={i} style={right(i) ? { textAlign: 'right' } : undefined}>{fmt(v, i)}</td>)}</tr>)}
        {!rep.rows.length && <tr><td colSpan={rep.cols.length} className="muted">No data for this period</td></tr>}
      </tbody>
      {rep.totals && rep.rows.length > 0 && <tfoot><tr>{rep.totals.map((v, i) => <td key={i} style={right(i) ? { textAlign: 'right' } : undefined}><b>{fmt(v, i)}</b></td>)}</tr></tfoot>}
    </table>
  )
}

export function Reports() {
  const { db, notify } = useStore()
  const [type, setType] = useState('full')
  const [busy, setBusy] = useState('')
  const repRef = useRef(null)
  const [period, setPeriod] = useState('This Week')
  const [from, setFrom] = useState(dayKey(new Date(Date.now() - 6 * 864e5)))
  const [to, setTo] = useState(dayKey(new Date()))

  const bounds = useMemo(() => {
    if (period === 'Custom') {
      if (!from || !to) return [new Date(0), new Date(0)]
      const a = dt(from), b = dt(to)
      return [a, new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1)]
    }
    return rangeBounds(period)
  }, [period, from, to])

  const sales = db.sales.filter((s) => within(s.date, bounds))
  const purchases = db.purchases.filter((s) => within(s.date, bounds))
  const expenses = db.expenses.filter((s) => within(s.date, bounds))
  const returns = db.returns.filter((s) => within(s.date, bounds))
  const damages = db.damages.filter((s) => within(s.date, bounds))
  const orders = db.orders.filter((o) => within(o.createdAt, bounds))

  const salesTotal = sum(sales, (s) => s.total)
  const online = sales.filter((s) => s.source === 'online')
  const pos = sales.filter((s) => s.source !== 'online')
  const dmgLoss = sum(damages, (x) => x.cost * x.qty)
  const gross = sum(sales, saleProfit) + sum(returns, returnProfitImpact)
  const net = gross - sum(expenses, (e) => e.amount) - dmgLoss

  // breakdown rows: per day (≤ 62 days) or per month
  const spanDays = bounds ? Math.round((bounds[1] - bounds[0]) / 864e5) : Infinity
  const monthly = spanDays > 62
  const keyOf = (x) => { const d = dt(x); return monthly ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : dayKey(d) }
  const rowsMap = new Map()
  const bucket = (k) => { if (!rowsMap.has(k)) rowsMap.set(k, { k, n: 0, sale: 0, buy: 0, exp: 0, profit: 0 }); return rowsMap.get(k) }
  if (bounds && !monthly) for (let t = new Date(bounds[0]); t < bounds[1]; t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) bucket(dayKey(t))
  sales.forEach((s) => { const r = bucket(keyOf(s.date)); r.n += 1; r.sale += s.total; r.profit += saleProfit(s) })
  purchases.forEach((p) => { bucket(keyOf(p.date)).buy += p.total })
  expenses.forEach((e) => { const r = bucket(keyOf(e.date)); r.exp += e.amount; r.profit -= e.amount })
  returns.forEach((x) => { bucket(keyOf(x.date)).profit += returnProfitImpact(x) })
  damages.forEach((x) => { bucket(keyOf(x.date)).profit -= x.cost * x.qty })
  const breakdown = [...rowsMap.values()].sort((a, b) => (a.k < b.k ? -1 : 1))

  const prod = {}
  sales.forEach((s) => s.items.forEach((i) => {
    prod[i.id] = prod[i.id] || { name: i.name, qty: 0, rev: 0, profit: 0 }
    prod[i.id].qty += i.qty; prod[i.id].rev += i.qty * i.price; prod[i.id].profit += i.qty * (i.price - (i.cost || 0))
  }))
  const top = Object.values(prod).sort((a, b) => b.rev - a.rev).slice(0, 10)
  const byMethod = {}
  sales.forEach((s) => { byMethod[s.method] = (byMethod[s.method] || 0) + s.total })
  const byExp = {}
  expenses.forEach((e) => { byExp[e.category] = (byExp[e.category] || 0) + e.amount })
  const low = db.products.filter((p) => p.stock <= db.settings.lowStock).sort((a, b) => a.stock - b.stock)
  const stockValue = sum(db.products, (p) => p.stock * p.cost)

  const label = period === 'Custom' ? 'Custom dates' : REPORT_RANGES.find(([k]) => k === period)[1]
  const periodText = bounds
    ? `${fmtDate(bounds[0])} — ${fmtDate(new Date(bounds[1].getTime() - 1))}`
    : 'From the beginning to today'
  const cnt = (st) => orders.filter((o) => o.status === st).length
  const colLabel = (k) => (monthly ? new Date(k + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : new Date(k).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }))

  const catName = (id) => db.categories.find((c) => c.id === id)?.name || ''
  const allItems = Object.values(
    sales.reduce((acc, s) => {
      s.items.forEach((i) => {
        const r = (acc[i.id] = acc[i.id] || { name: i.name, qty: 0, rev: 0, profit: 0 })
        r.qty += i.qty; r.rev += i.qty * i.price; r.profit += i.qty * (i.price - (i.cost || 0))
      })
      return acc
    }, {}),
  ).sort((a, b) => b.rev - a.rev)
  const sheetDefs = {
    sales: { name: 'Sales', title: 'Sales list', cols: ['Invoice', 'Date', 'Customer', 'Type', 'Payment', 'off', 'Delivery', 'Total', 'Payment', 'Due', 'Profit'],
      rows: sales.slice().reverse().map((x) => [x.invoice, fmtDateTime(x.date), x.customer || 'Walk-in', x.source === 'online' ? 'Online' : 'POS', x.method, x.discount || 0, x.delivery || 0, x.total, x.paid, x.due || 0, Math.round(saleProfit(x))]),
      sumCols: [5, 6, 7, 8, 9, 10] },
    items: { name: 'Product', title: 'Sales by product', cols: ['#', 'Product', 'Qty sold', 'Sales value', 'Profit'],
      rows: allItems.map((x, i) => [i + 1, x.name, x.qty, x.rev, Math.round(x.profit)]), sumCols: [2, 3, 4] },
    purchases: { name: 'Purchase', title: 'Purchase list', cols: ['Date', 'Supplier', 'Product count', 'Total', 'Payment', 'Due'],
      rows: purchases.slice().reverse().map((x) => [fmtDateTime(x.date), x.supplier || '-', x.itemsCount || 0, x.total, x.paid, x.due || 0]), sumCols: [2, 3, 4, 5] },
    expenses: { name: 'Expense', title: 'Expense list', cols: ['Date', 'Category', 'Description', 'Method', 'taka'],
      rows: expenses.slice().reverse().map((x) => [fmtDateTime(x.date), x.category, x.details || '', x.method || 'Cash', x.amount]), sumCols: [4] },
    orders: { name: 'Order', title: 'Online order', cols: ['Order no.', 'Date', 'Name', 'Phone', 'Address', 'Status', 'Payment', 'Delivery', 'Total'],
      rows: orders.slice().reverse().map((o) => [o.no, fmtDateTime(o.createdAt), o.customer.name, o.customer.phone, o.customer.address, ORDER_STATUS[o.status]?.label || o.status, o.payLabel || o.payMethod, o.delivery, o.total]), sumCols: [7, 8] },
    dues: { name: 'Due', title: 'Due list (current)', cols: ['Type', 'Name', 'Phone', 'Due amount'],
      rows: [
        ...db.customers.map((c) => ['Customers (receivable)', c.name, c.phone || '', customerDue(db, c)]),
        ...db.suppliers.map((c) => ['Suppliers (payable)', c.name, c.phone || '', supplierDue(db, c)]),
      ].filter((r) => r[3] > 0).sort((a, b) => b[3] - a[3]), sumCols: [] },
    stock: { name: 'Stock', title: 'Stock report (current)', cols: ['Code', 'Product', 'Categories', 'Unit', 'Stock', 'Cost price', 'Sales value', 'Stock value'],
      rows: db.products.slice().sort((a, b) => a.name.localeCompare(b.name)).map((p) => [p.code, p.name, catName(p.categoryId), p.unit, p.stock, p.cost, p.price, p.stock * p.cost]), sumCols: [7] },
  }
  const mkSheet = (k) => {
    const d = sheetDefs[k]
    let totals = null
    if (d.sumCols.length) totals = d.cols.map((_, i) => (i === 0 ? 'Total' : d.sumCols.includes(i) ? d.rows.reduce((s, r) => s + (+r[i] || 0), 0) : ''))
    else if (k === 'dues') totals = ['', 'Total', '', d.rows.reduce((s, r) => s + r[3], 0)]
    return { ...d, totals, sub: `${db.settings.shopName} — ${label}: ${periodText}` }
  }
  const rep = type === 'full' ? null : mkSheet(type)
  const fileBase = `${type === 'full' ? 'report' : type}-${dayKey(new Date())}`
  const run = async (what, fn) => {
    setBusy(what)
    try { await fn() } catch (e) { console.error(e); notify('Could not create the file', 'error') }
    setBusy('')
  }
  const toExcel = () => run('xlsx', () => {
    if (type !== 'full') return exportXLSX(fileBase + '.xlsx', [rep])
    const summary = { name: 'Summary', title: 'Sales and profit/loss report', sub: `${db.settings.shopName} — ${label}: ${periodText}`, cols: ['Item', 'taka'], rows: [
      ['Total sales', salesTotal], ['Shop sales (POS)', sum(pos, (s) => s.total)], ['Online sales', sum(online, (s) => s.total)], ['Delivery charges collected', sum(sales, (s) => s.delivery)],
      ['off', sum(sales, (s) => s.discount)], ['Due (Due)', sum(sales, (s) => s.due)], ['Total purchases', sum(purchases, (p) => p.total)], ['Total expenses', sum(expenses, (e) => e.amount)],
      ['Return', sum(returns, (r) => r.amount)], ['Damage loss', dmgLoss], ['Gross profit', Math.round(gross)], ['Net profit', Math.round(net)], ['Stock value', stockValue]] }
    const daily = { name: monthly ? 'Monthly' : 'Daily', title: monthly ? 'By month' : 'By day', sub: summary.sub, cols: [monthly ? 'Month' : 'Date', 'Invoice', 'Sale', 'Purchase', 'Expense', 'Profit/Loss'],
      rows: breakdown.map((r) => [r.k, r.n, r.sale, r.buy, r.exp, Math.round(r.profit)]), totals: ['Total', sales.length, salesTotal, sum(purchases, (p) => p.total), sum(expenses, (e) => e.amount), Math.round(net)] }
    return exportXLSX(fileBase + '.xlsx', [summary, daily, ...['sales', 'items', 'purchases', 'expenses', 'orders', 'dues', 'stock'].map((k) => { const m = mkSheet(k); return { ...m, sub: summary.sub } })])
  })
  const toPDF = () => run('pdf', () => exportPDF(repRef.current, fileBase + '.pdf'))
  const printIt = () => window.print()
  const csv = () =>
    downloadCSV(`report-${dayKey(new Date())}.csv`, [monthly ? 'Month' : 'Date', 'Invoices', 'Sales', 'Purchase', 'Expense', 'Profit'],
      breakdown.map((r) => [r.k, r.n, r.sale, r.buy, r.exp, r.profit]))

  return (
    <>
      <div className="pagehead no-print"><h2>Reports & Analysis / Report</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn secondary" onClick={toExcel} disabled={!!busy}>{busy === 'xlsx' ? '…' : '📗 Excel'}</button>
          <button className="btn secondary" onClick={toPDF} disabled={!!busy}>{busy === 'pdf' ? '…' : '📄 PDF'}</button>
          <button className="btn" onClick={printIt}>🖨 Print</button>
        </div>
      </div>
      <div className="range no-print" style={{ justifyContent: 'flex-start', flexWrap: 'wrap', marginBottom: 6 }}>
        {REPORT_TYPES.map(([k, l]) => <button key={k} className={type === k ? 'selected' : ''} onClick={() => setType(k)}>{l}</button>)}
      </div>
      <div className="range no-print" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
        {REPORT_RANGES.map(([k, l]) => <button key={k} className={period === k ? 'selected' : ''} onClick={() => setPeriod(k)}>{l}</button>)}
      </div>
      {period === 'Custom' && (
        <div className="toolbar no-print" style={{ padding: '0 0 10px', gap: 6 }}>
          <span style={{ fontSize: 12 }}>Start</span><input type="date" className="cell" style={{ width: 150 }} value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          <span style={{ fontSize: 12 }}>End</span><input type="date" className="cell" style={{ width: 150 }} value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </div>
      )}
      <div className="notice box no-print">The Print button opens the browser print window — choose a printer or “Save as PDF”.</div>

      <div className="report-print" ref={repRef}>
        <div className="rp-head">
          <img src="logo.svg" alt="" />
          <div>
            <h1>{db.settings.shopName}</h1>
            <div>{db.settings.address}{db.settings.phone ? ` · Phone: ${db.settings.phone}` : ''}</div>
          </div>
          <div className="rp-title"><b>{rep ? rep.title : 'Sales and profit/loss report'}</b><span>{label} — {periodText}</span><small>Prepared: {fmtDateTime(new Date().toISOString())}</small></div>
        </div>

        {rep ? <GenericReport rep={rep} /> : (<>
        <div className="metrics">
          <div className="metric"><div className="label">Total sales ({sales.length} Invoices)</div><div className="value">{money(salesTotal)}</div><div className="accent" /></div>
          <div className="metric"><div className="label">Total purchases</div><div className="value">{money(sum(purchases, (p) => p.total))}</div><div className="accent" /></div>
          <div className="metric"><div className="label">Total expenses</div><div className="value">{money(sum(expenses, (e) => e.amount))}</div><div className="accent" /></div>
          <div className="metric"><div className="label">Net profit</div><div className="value" style={{ color: net < 0 ? '#e74b5c' : undefined }}>{money(net)}</div><div className="accent" /></div>
        </div>

        <div className="rp-grid">
          <table className="rp-table">
            <thead><tr><th colSpan="2">Summary</th></tr></thead>
            <tbody>
              <tr><td>Shop sales (POS)</td><td>{money(sum(pos, (s) => s.total))} <small>({pos.length})</small></td></tr>
              <tr><td>Online sales</td><td>{money(sum(online, (s) => s.total))} <small>({online.length})</small></td></tr>
              <tr><td>Delivery charges from sales</td><td>{money(sum(sales, (s) => s.delivery))}</td></tr>
              <tr><td>Discount given</td><td>{money(sum(sales, (s) => s.discount))}</td></tr>
              <tr><td>Due for this period (Due)</td><td>{money(sum(sales, (s) => s.due))}</td></tr>
              <tr><td>Returns (refunds)</td><td>{money(sum(returns, (r) => r.amount))}</td></tr>
              <tr><td>Damage loss</td><td>{money(dmgLoss)}</td></tr>
              <tr><td><b>Gross profit</b></td><td><b>{money(gross)}</b></td></tr>
              <tr><td><b>Net profit (after expenses and losses)</b></td><td><b>{money(net)}</b></td></tr>
              <tr><td>Current stock value (at cost)</td><td>{money(stockValue)}</td></tr>
            </tbody>
          </table>
          <div>
            <table className="rp-table">
              <thead><tr><th colSpan="2">Online order ({orders.length})</th></tr></thead>
              <tbody>
                {Object.entries({ pending: 'Pending', confirmed: 'Confirmed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' }).map(([k, l]) => <tr key={k}><td>{l}</td><td>{cnt(k)}</td></tr>)}
              </tbody>
            </table>
            <table className="rp-table" style={{ marginTop: 10 }}>
              <thead><tr><th colSpan="2">Sales by payment method</th></tr></thead>
              <tbody>
                {Object.entries(byMethod).map(([k, v]) => <tr key={k}><td>{k}</td><td>{money(v)}</td></tr>)}
                {!Object.keys(byMethod).length && <tr><td colSpan="2" className="muted">No data</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <h3 className="rp-h">{monthly ? 'By month' : 'By day'}</h3>
        <table className="rp-table full">
          <thead><tr><th>{monthly ? 'Month' : 'Date'}</th><th>Invoice</th><th>Sale</th><th>Purchase</th><th>Expense</th><th>Profit/Loss</th></tr></thead>
          <tbody>
            {breakdown.map((r) => (
              <tr key={r.k}><td>{colLabel(r.k)}</td><td>{r.n}</td><td>{money(r.sale)}</td><td>{money(r.buy)}</td><td>{money(r.exp)}</td><td style={{ color: r.profit < 0 ? '#c0392b' : undefined }}>{money(r.profit)}</td></tr>
            ))}
            {!breakdown.length && <tr><td colSpan="6" className="muted">No data</td></tr>}
          </tbody>
          {breakdown.length > 0 && (
            <tfoot><tr><td><b>Total</b></td><td><b>{sales.length}</b></td><td><b>{money(salesTotal)}</b></td><td><b>{money(sum(purchases, (p) => p.total))}</b></td><td><b>{money(sum(expenses, (e) => e.amount))}</b></td><td><b>{money(net)}</b></td></tr></tfoot>
          )}
        </table>

        <div className="rp-grid">
          <div>
            <h3 className="rp-h">Best selling products (Top 10)</h3>
            <table className="rp-table full">
              <thead><tr><th>#</th><th>Product</th><th>Quantity</th><th>Sale</th><th>Profit</th></tr></thead>
              <tbody>
                {top.map((p, i) => <tr key={i}><td>{i + 1}</td><td>{p.name}</td><td>{p.qty}</td><td>{money(p.rev)}</td><td>{money(p.profit)}</td></tr>)}
                {!top.length && <tr><td colSpan="5" className="muted">No sales in this period</td></tr>}
              </tbody>
            </table>
          </div>
          <div>
            <h3 className="rp-h">Expense details</h3>
            <table className="rp-table full">
              <thead><tr><th>Category</th><th>taka</th></tr></thead>
              <tbody>
                {Object.entries(byExp).map(([k, v]) => <tr key={k}><td>{k}</td><td>{money(v)}</td></tr>)}
                {!Object.keys(byExp).length && <tr><td colSpan="2" className="muted">No expenses</td></tr>}
              </tbody>
            </table>
            <h3 className="rp-h">Low / out of stock ({low.length})</h3>
            <table className="rp-table full">
              <thead><tr><th>Product</th><th>Stock</th></tr></thead>
              <tbody>
                {low.slice(0, 12).map((p) => <tr key={p.id}><td>{p.name}</td><td style={{ color: p.stock <= 0 ? '#c0392b' : undefined }}>{p.stock} {p.unit}</td></tr>)}
                {!low.length && <tr><td colSpan="2" className="muted">All products are well stocked</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        </>)}

        <div className="rp-sign"><span>Prepared by</span><span>Approved by (owner)</span></div>
      </div>

      <div className="no-print">
        <h3 style={{ margin: '18px 2px 8px' }}>Export (CSV)</h3>
        <div className="tablecard"><div className="toolbar" style={{ flexWrap: 'wrap' }}>
          <button className="btn secondary" onClick={() => downloadCSV('sales.csv', ['Invoice', 'Date', 'Customer', 'Source', 'Payment', 'Total', 'Paid', 'Due'], sales.map((s) => [s.invoice, s.date, s.customer, s.source, s.method, s.total, s.paid, s.due]))}>Sales</button>
          <button className="btn secondary" onClick={() => downloadCSV('purchases.csv', ['Date', 'Supplier', 'Items', 'Total', 'Paid', 'Due'], purchases.map((p) => [p.date, p.supplier, p.itemsCount, p.total, p.paid, p.due]))}>Purchases</button>
          <button className="btn secondary" onClick={() => downloadCSV('expenses.csv', ['Date', 'Category', 'Details', 'Amount'], expenses.map((e) => [e.date, e.category, e.details, e.amount]))}>Expenses</button>
          <button className="btn secondary" onClick={() => downloadCSV('orders.csv', ['Order', 'Date', 'Name', 'Phone', 'Address', 'Status', 'Payment', 'TrxID', 'Total'], orders.map((o) => [o.no, o.createdAt, o.customer.name, o.customer.phone, o.customer.address, o.status, o.payLabel || o.payMethod, o.trxId, o.total]))}>Online Orders</button>
        </div></div>
      </div>
    </>
  )
}
