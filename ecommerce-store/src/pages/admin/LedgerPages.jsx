import { useRef, useState } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import { useStore, uid, cashEntries, fundSummary, supplierLedger, supplierDue } from '../../lib/store'
import { FormModal } from '../../components/ui'
import { MANUAL_KINDS, kindOf } from '../../lib/ledger'
import { money, fmtDateTime, dayKey } from '../../lib/format'
import { exportXLSX } from '../../lib/export'
import { usePeriod, PeriodBar, ExportBar, ReportHead, sum, before, within } from './reportKit'

const BASE = ['Cash', 'bKash', 'Nagad', 'Card', 'Bank', 'Capital']
const red = '#c0392b', green = '#15803d'
const MOPTS = ['Cash', 'bKash', 'Nagad', 'Card', 'Bank', 'Capital'].map((x) => ({ value: x, label: x }))
// keep the original time of day when only the date is edited
const withDate = (iso, day) => { const o = new Date(iso), n = new Date(day + 'T00:00:00'); n.setHours(o.getHours(), o.getMinutes(), o.getSeconds()); return n.toISOString() }

/* ---------------- Cash Book: every taka in and out, with running balance ---------------- */
export function CashBook() {
  const { db, update, notify } = useStore()
  const nav = useNavigate()
  const [form, setForm] = useState(null) // { entry } to edit or {} to add
  const p = usePeriod('This Month')
  const [method, setMethod] = useState('')
  const ref = useRef(null)
  const all = cashEntries(db)
  const methods = [...new Set([...BASE, ...all.map((e) => e.method)].filter(Boolean))]
  const list = method ? all.filter((e) => e.method === method) : all
  const opening = sum(list.filter((e) => before(e.date, p.bounds)), (e) => (e.type === 'in' ? e.amount : -e.amount))
  const rows = list.filter((e) => within(e.date, p.bounds))
  let bal = opening
  const lines = rows.map((e) => { bal += e.type === 'in' ? e.amount : -e.amount; return { ...e, balance: bal } })
  const cin = sum(rows.filter((e) => e.type === 'in'), (e) => e.amount)
  const cout = sum(rows.filter((e) => e.type === 'out'), (e) => e.amount)
  const byCat = {}
  rows.forEach((e) => { const k = e.type + '|' + e.cat; byCat[k] = (byCat[k] || 0) + e.amount })
  const catRows = (t) => Object.entries(byCat).filter(([k]) => k.startsWith(t)).map(([k, v]) => [k.slice(4), v]).sort((a, b) => b[1] - a[1])
  // sales / purchases are edited on their own page (the edit window opens straight away)
  const editRow = (l) => {
    if (l.src === 'sale') return nav('/admin/sales?edit=' + l.id)
    if (l.src === 'purchase') return nav('/admin/purchase?edit=' + l.id)
    if (l.src === 'return') return nav('/admin/returns')
    if (l.src === 'fund') return setForm({ entry: l, fund: true })
    setForm({ entry: l })
  }
  const delRow = (l) => {
    if (!confirm(`"${l.text}" — ${money(l.amount)} Delete?`)) return
    update((d) => { if (l.src === 'fund') d.settings.openingFund = 0; else if (l.src === 'expense') d.expenses = d.expenses.filter((x) => x.id !== l.id); else d.payments = d.payments.filter((x) => x.id !== l.id) })
    notify('deleted')
  }
  const saveForm = (v) => {
    if (!(v.amount > 0)) return notify('Enter an amount', 'error')
    const en = form.entry
    update((d) => {
      if (form.fund) {
        d.settings.openingFund = v.amount
        d.settings.openingFundBy = (v.by || '').trim()
        d.settings.openingFundNote = (v.note || '').trim()
        d.settings.openingFundDate = d.settings.openingFund > 0 && d.settings.openingFundDate ? withDate(d.settings.openingFundDate, v.date) : withDate(new Date().toISOString(), v.date)
      } else if (!en) {
        d.payments.push({ id: uid(), date: withDate(new Date().toISOString(), v.date), type: MANUAL_KINDS[v.kind].type, kind: v.kind, party: v.text, amount: v.amount, method: v.method, note: v.note || '', cat: MANUAL_KINDS[v.kind].label, manual: true })
      } else if (en.src === 'expense') {
        const x = d.expenses.find((r) => r.id === en.id)
        if (x) Object.assign(x, { date: v.date, category: v.cat, details: v.note, amount: v.amount, method: v.method })
      } else {
        const x = d.payments.find((r) => r.id === en.id)
        if (!x) return
        x.date = withDate(x.date, v.date); x.method = v.method
        if (en.manual) Object.assign(x, { type: MANUAL_KINDS[v.kind].type, kind: v.kind, party: v.text, amount: v.amount, note: v.note || '', cat: MANUAL_KINDS[v.kind].label })
        else if (v.amount !== x.amount) notify('Due payments cannot be changed here (they would not match the invoice or supplier due)', 'error')
      }
    })
    notify('saved ✓')
    setForm(null)
  }
  const en = form?.entry
  const fund = fundSummary(db)
  const isExp = en?.src === 'expense', isDue = en && en.src === 'payment' && !en.manual
  const exp0 = isExp ? db.expenses.find((x) => x.id === en.id) : null
  const pay0 = en && en.src === 'payment' ? db.payments.find((x) => x.id === en.id) : null
  const title = 'Cash in / out report' + (method ? ` — ${method}` : '')

  const excel = () => exportXLSX(`cashbook-${dayKey(new Date())}.xlsx`, [
    { name: 'Cash book', title, sub: `${db.settings.shopName} — ${p.label}: ${p.periodText}`, cols: ['Date', 'Description', 'Method', 'Cash In', 'Cash Out', 'Balance'],
      rows: [['', 'Opening balance', '', '', '', opening], ...lines.map((l) => [fmtDateTime(l.date), l.text, l.method, l.type === 'in' ? l.amount : '', l.type === 'out' ? l.amount : '', l.balance])],
      totals: ['Total', '', '', cin, cout, opening + cin - cout] },
    { name: 'Summary', title: 'By category', sub: p.periodText, cols: ['Type', 'Category', 'taka'], rows: [...catRows('in').map(([k, v]) => ['Income (In)', k, v]), ...catRows('out').map(([k, v]) => ['Spending (Out)', k, v])] },
  ])

  return (
    <>
      <div className="pagehead no-print"><h2>Cash Book / Cash in/out</h2><ExportBar onExcel={excel} targetRef={ref} fileBase={`cashbook-${dayKey(new Date())}`} /></div>
      <PeriodBar p={p} />
      <div className="toolbar no-print" style={{ padding: '0 0 10px' }}>
        <select className="cell" style={{ width: 200 }} value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="">All methods (Cash, bKash…)</option>{methods.map((m) => <option key={m}>{m}</option>)}
        </select>
        <button className="btn" onClick={() => setForm({})}>+ Add cash in / out</button>
        <button className="btn secondary" onClick={() => setForm({ entry: { src: 'fund' }, fund: true })}>💰 {db.settings.openingFund > 0 ? 'Change opening fund' : 'Set business fund'}</button>
      </div>
      <div className="metrics no-print" style={{ marginBottom: 10 }}>
        <div className="metric"><div className="label">💰 Current fund (available now)</div><div className="value" style={{ color: fund.balance < 0 ? red : green }}>{money(fund.balance)}</div><div className="accent" /></div>
        <div className="metric"><div className="label">Capital (remaining) · started {money(fund.opening)}</div><div className="value" style={{ color: fund.capitalLeft < 0 ? red : undefined }}>{money(fund.capitalLeft)}</div><div className="accent" /></div>
        <div className="metric"><div className="label">Spent on purchases (paid)</div><div className="value" style={{ color: red }}>{money(fund.bought)}</div><div className="accent" /></div>
        <div className="metric"><div className="label">Returned from sales</div><div className="value" style={{ color: green }}>{money(fund.sold)}</div><div className="accent" /></div>
      </div>
      <div className="report-print" ref={ref}>
        <ReportHead title={title} sub={`${p.label} — ${p.periodText}`} />
        <div className="metrics">
          <div className="metric"><div className="label">Opening balance</div><div className="value">{money(opening)}</div><div className="accent" /></div>
          <div className="metric"><div className="label">⬇ Cash In (income)</div><div className="value" style={{ color: green }}>{money(cin)}</div><div className="accent" /></div>
          <div className="metric"><div className="label">⬆ Cash Out (spending)</div><div className="value" style={{ color: red }}>{money(cout)}</div><div className="accent" /></div>
          <div className="metric"><div className="label">Closing balance</div><div className="value">{money(opening + cin - cout)}</div><div className="accent" /></div>
        </div>
        <div className="rp-grid">
          <table className="rp-table"><thead><tr><th colSpan="2">Income sources</th></tr></thead><tbody>
            {catRows('in').map(([k, v]) => <tr key={k}><td>{k}</td><td>{money(v)}</td></tr>)}{!catRows('in').length && <tr><td colSpan="2" className="muted">Nothing here</td></tr>}
          </tbody></table>
          <table className="rp-table"><thead><tr><th colSpan="2">Spending breakdown</th></tr></thead><tbody>
            {catRows('out').map(([k, v]) => <tr key={k}><td>{k}</td><td>{money(v)}</td></tr>)}{!catRows('out').length && <tr><td colSpan="2" className="muted">Nothing here</td></tr>}
          </tbody></table>
        </div>
        <h3 className="rp-h">Transaction list</h3>
        <table className="rp-table full">
          <thead><tr><th>Date</th><th>Description</th><th>Method</th><th style={{ textAlign: 'right' }}>Cash In</th><th style={{ textAlign: 'right' }}>Cash Out</th><th style={{ textAlign: 'right' }}>Balance</th><th className="no-print" data-html2canvas-ignore="true"></th></tr></thead>
          <tbody>
            <tr><td></td><td><b>Opening balance</b></td><td></td><td></td><td></td><td style={{ textAlign: 'right' }}><b>{money(opening)}</b></td><td className="no-print" data-html2canvas-ignore="true"></td></tr>
            {lines.map((l, i) => (
              <tr key={i}><td>{fmtDateTime(l.date)}</td><td>{l.text}</td><td>{l.method}</td>
                <td style={{ textAlign: 'right', color: green }}>{l.type === 'in' ? money(l.amount) : ''}</td>
                <td style={{ textAlign: 'right', color: red }}>{l.type === 'out' ? money(l.amount) : ''}</td>
                <td style={{ textAlign: 'right' }}>{money(l.balance)}</td>
                <td className="no-print" data-html2canvas-ignore="true" style={{ whiteSpace: 'nowrap' }}>
                  <button className="mini" onClick={() => editRow(l)}>✎ Edit</button>{' '}
                  {(l.manual || l.src === 'expense' || l.src === 'fund') && <button className="mini del" onClick={() => delRow(l)}>🗑</button>}
                </td></tr>
            ))}
            {!lines.length && <tr><td colSpan="7" className="muted">No transactions in this period</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan="3"><b>Total</b></td><td style={{ textAlign: 'right' }}><b>{money(cin)}</b></td><td style={{ textAlign: 'right' }}><b>{money(cout)}</b></td><td style={{ textAlign: 'right' }}><b>{money(opening + cin - cout)}</b></td><td className="no-print" data-html2canvas-ignore="true"></td></tr></tfoot>
        </table>
        <div className="rp-sign"><span>Prepared by</span><span>Approved by (owner)</span></div>
      </div>
      {form && (
        <FormModal
          key={en?.id || 'new'}
          title={form.fund ? '💰 Business opening fund (capital)' : en ? 'Edit transaction' : 'Add cash in / out'}
          saveLabel={en && !form.fund ? 'Update' : 'Save'}
          initial={form.fund
            ? { date: dayKey(new Date(db.settings.openingFundDate || Date.now())), amount: db.settings.openingFund || '', by: db.settings.openingFundBy || '', note: db.settings.openingFundNote || '' }
            : en
            ? isExp ? { date: String(exp0?.date || '').slice(0, 10), type: 'out', cat: exp0?.category, text: '', note: exp0?.details || '', amount: exp0?.amount, method: exp0?.method || 'Cash' }
              : { date: dayKey(new Date(pay0?.date)), kind: pay0?.manual ? kindOf(pay0) : '', text: pay0?.party, note: pay0?.manual ? pay0?.note : '', amount: pay0?.amount, method: pay0?.method }
            : { date: dayKey(new Date()), kind: 'owner_in', text: '', note: '', amount: '', method: 'Cash' }}
          fields={form.fund ? [
            { name: 'date', label: 'Fund start date', type: 'date', required: true },
            { name: 'amount', label: 'Fund amount', type: 'number', required: true, hint: 'e.g. 1,000,000. Purchases reduce this fund and sales add to it.' },
            { name: 'by', label: 'Provided by (name)', hint: 'e.g. Owner / partner / bank loan' },
            { name: 'note', label: 'Reason / description', wide: true, hint: 'e.g. startup capital, value of old stock' },
          ] : [
            { name: 'date', label: 'Date', type: 'date', required: true },
            ...(isExp || isDue ? [] : [{ name: 'kind', label: 'Type', type: 'select', allowEmpty: false, options: Object.entries(MANUAL_KINDS).map(([value, k]) => ({ value, label: (k.type === 'in' ? '⬇ Cash In — ' : '⬆ Cash Out — ') + k.label })), hint: 'Owner deposits and withdrawals are not counted in P&L; other income and expenses are.' }]),
            ...(isExp ? [{ name: 'cat', label: 'Expense category', type: 'select', required: true, options: db.expenseCats.map((c) => ({ value: c.name, label: c.name })) }, { name: 'note', label: 'Description', wide: true }]
              : isDue ? []
              : [{ name: 'text', label: 'Description (what it was for)', required: true, wide: true }, { name: 'note', label: 'Note' }]),
            { name: 'amount', label: 'taka', type: 'number', required: true, ...(isDue ? { hint: 'To change a due payment, use the related invoice or supplier page' } : {}) },
            { name: 'method', label: 'Method', type: 'select', allowEmpty: false, options: MOPTS },
          ]}
          onClose={() => setForm(null)}
          onSave={saveForm}
        />
      )}
    </>
  )
}

/* ---------------- Supplier ledger: purchases / paid / due ---------------- */
export function SupplierLedger() {
  const { db } = useStore()
  const [sp, setSp] = useSearchParams()
  const id = sp.get('id') || ''
  const p = usePeriod('All')
  const ref = useRef(null)
  const sup = db.suppliers.find((s) => s.id === id)
  const sums = db.suppliers.map((s) => ({ s, ...supplierLedger(db, s) }))
  const subTitle = `${p.label} — ${p.periodText}`

  if (!sup) {
    const tot = (k) => sum(sums, (x) => x[k])
    const excel = () => exportXLSX(`supplier-due-${dayKey(new Date())}.xlsx`, [{
      name: 'Supplier', title: 'Supplier dues and payments', sub: db.settings.shopName, cols: ['Supplier', 'Phone', 'Total purchases', 'Total paid', 'Opening due', 'Current due'],
      rows: sums.map((x) => [x.s.name, x.s.phone || '', x.owed, x.paid, x.opening, x.due]), totals: ['Total', '', tot('owed'), tot('paid'), tot('opening'), tot('due')],
    }])
    return (
      <>
        <div className="pagehead no-print"><h2>Supplier Ledger / Supplier account</h2><ExportBar onExcel={excel} targetRef={ref} fileBase={`supplier-due-${dayKey(new Date())}`} /></div>
        <div className="report-print" ref={ref}>
          <ReportHead title="Supplier — dues and payments" sub="All suppliers (current)" />
          <div className="metrics">
            <div className="metric"><div className="label">Total purchases</div><div className="value">{money(tot('owed'))}</div><div className="accent" /></div>
            <div className="metric"><div className="label">Total paid</div><div className="value" style={{ color: green }}>{money(tot('paid'))}</div><div className="accent" /></div>
            <div className="metric"><div className="label">Total due (payable)</div><div className="value" style={{ color: tot('due') > 0 ? red : undefined }}>{money(tot('due'))}</div><div className="accent" /></div>
          </div>
          <table className="rp-table full">
            <thead><tr><th>Supplier</th><th>Phone</th><th style={{ textAlign: 'right' }}>Total purchases</th><th style={{ textAlign: 'right' }}>Payment</th><th style={{ textAlign: 'right' }}>Due</th><th className="no-print"></th></tr></thead>
            <tbody>
              {sums.map((x) => (
                <tr key={x.s.id}><td><b>{x.s.name}</b></td><td>{x.s.phone || '-'}</td><td style={{ textAlign: 'right' }}>{money(x.owed)}</td><td style={{ textAlign: 'right', color: green }}>{money(x.paid)}</td>
                  <td style={{ textAlign: 'right', color: x.due > 0 ? red : undefined, fontWeight: 700 }}>{money(x.due)}</td>
                  <td className="no-print"><button className="mini" onClick={() => setSp({ id: x.s.id })}>View account</button></td></tr>
              ))}
              {!sums.length && <tr><td colSpan="6" className="muted">No suppliers — <Link to="/admin/suppliers">Add</Link></td></tr>}
            </tbody>
            {sums.length > 0 && <tfoot><tr><td colSpan="2"><b>Total</b></td><td style={{ textAlign: 'right' }}><b>{money(tot('owed'))}</b></td><td style={{ textAlign: 'right' }}><b>{money(tot('paid'))}</b></td><td style={{ textAlign: 'right' }}><b>{money(tot('due'))}</b></td><td className="no-print"></td></tr></tfoot>}
          </table>
          <div className="rp-sign"><span>Prepared by</span><span>Approved by (owner)</span></div>
        </div>
      </>
    )
  }

  const L = supplierLedger(db, sup)
  const open = L.events.length ? (L.events.filter((e) => before(e.date, p.bounds)).slice(-1)[0]?.balance ?? L.opening) : L.opening
  const ev = L.events.filter((e) => within(e.date, p.bounds))
  const debit = sum(ev, (e) => e.debit), credit = sum(ev, (e) => e.credit)
  const excel = () => exportXLSX(`supplier-${sup.name}-${dayKey(new Date())}.xlsx`, [{
    name: 'Accounts', title: `Supplier account — ${sup.name}`, sub: `${db.settings.shopName} — ${subTitle}`, cols: ['Date', 'Description', 'Method', 'Purchase (payable)', 'Payment', 'Due'],
    rows: [['', 'Opening due', '', '', '', open], ...ev.map((e) => [fmtDateTime(e.date), e.text, e.method, e.debit || '', e.credit || '', e.balance])], totals: ['Total', '', '', debit, credit, open + debit - credit],
  }])
  return (
    <>
      <div className="pagehead no-print"><h2>Accounts — {sup.name}</h2><ExportBar onExcel={excel} targetRef={ref} fileBase={`supplier-${dayKey(new Date())}`} /></div>
      <div className="toolbar no-print" style={{ padding: '0 0 8px' }}>
        <button className="btn secondary small" onClick={() => setSp({})}>← All suppliers</button>
        <select className="cell" style={{ width: 220 }} value={id} onChange={(e) => setSp({ id: e.target.value })}>{db.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </div>
      <PeriodBar p={p} />
      <div className="report-print" ref={ref}>
        <ReportHead title={`Supplier account — ${sup.name}`} sub={subTitle} />
        <div className="metrics">
          <div className="metric"><div className="label">Total purchases (all time)</div><div className="value">{money(L.owed)}</div><div className="accent" /></div>
          <div className="metric"><div className="label">Total paid</div><div className="value" style={{ color: green }}>{money(L.paid)}</div><div className="accent" /></div>
          <div className="metric"><div className="label">Current due</div><div className="value" style={{ color: L.due > 0 ? red : undefined }}>{money(L.due)}</div><div className="accent" /></div>
          <div className="metric"><div className="label">Phone</div><div className="value" style={{ fontSize: 15 }}>{sup.phone || '-'}</div><div className="accent" /></div>
        </div>
        <table className="rp-table full" style={{ marginTop: 12 }}>
          <thead><tr><th>Date</th><th>Description</th><th>Method</th><th style={{ textAlign: 'right' }}>Purchase (payable)</th><th style={{ textAlign: 'right' }}>Payment</th><th style={{ textAlign: 'right' }}>Due</th></tr></thead>
          <tbody>
            <tr><td></td><td><b>Opening due</b></td><td></td><td></td><td></td><td style={{ textAlign: 'right' }}><b>{money(open)}</b></td></tr>
            {ev.map((e, i) => (
              <tr key={i}><td>{fmtDateTime(e.date)}</td><td>{e.text}</td><td>{e.method}</td><td style={{ textAlign: 'right' }}>{e.debit ? money(e.debit) : ''}</td><td style={{ textAlign: 'right', color: green }}>{e.credit ? money(e.credit) : ''}</td><td style={{ textAlign: 'right', color: e.balance > 0 ? red : undefined }}>{money(e.balance)}</td></tr>
            ))}
            {!ev.length && <tr><td colSpan="6" className="muted">No transactions in this period</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan="3"><b>Total</b></td><td style={{ textAlign: 'right' }}><b>{money(debit)}</b></td><td style={{ textAlign: 'right' }}><b>{money(credit)}</b></td><td style={{ textAlign: 'right' }}><b>{money(open + debit - credit)}</b></td></tr></tfoot>
        </table>
        <div className="rp-sign"><span>Supplier signature</span><span>Approved by (owner)</span></div>
      </div>
    </>
  )
}
