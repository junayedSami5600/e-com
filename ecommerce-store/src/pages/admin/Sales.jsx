import { cur } from '../../lib/format'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useStore, collectSaleDue, deleteSale, updateSale, discPct } from '../../lib/store'
import { money, fmtDateTime, RANGES, rangeBounds, inRange, downloadCSV } from '../../lib/format'
import { FormModal, Modal } from '../../components/ui'
import Receipt from '../../components/Receipt'

function EditSale({ sale, onClose }) {
  const { db, update, notify } = useStore()
  const [customer, setCustomer] = useState(sale.customer || '')
  const [method, setMethod] = useState(sale.method)
  const [lines, setLines] = useState(sale.items.map((i) => ({ ...i })))
  const [mode, setMode] = useState('tk')
  const [discount, setDiscount] = useState(String(sale.discount || ''))
  const [paid, setPaid] = useState(String(sale.paid0 ?? sale.paid ?? ''))
  const [note, setNote] = useState(sale.note || '')
  const stockless = sale.source === 'online' && !!sale.orderId
  const setLine = (i, patch) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  const oldQty = (id) => (stockless ? 0 : sale.items.filter((x) => x.id === id).reduce((s, x) => s + x.qty, 0))
  const subtotal = lines.reduce((s, l) => s + (+l.price || 0) * (+l.qty || 0), 0)
  const disc = mode === 'pct' ? Math.round(subtotal * Math.min(+discount || 0, 100)) / 100 : Math.min(+discount || 0, subtotal)
  const total = Math.max(0, subtotal - disc + (sale.delivery || 0))
  const paidNum = method === 'Due' ? 0 : paid === '' ? total : Math.min(Math.max(+paid || 0, 0), total)
  const free = db.products.filter((p) => !lines.some((l) => l.id === p.id))
  const save = () => {
    const items = lines.filter((l) => +l.qty > 0).map((l) => ({ id: l.id, name: l.name, price: +l.price || 0, cost: l.cost || 0, qty: +l.qty }))
    if (!items.length) return notify('Keep at least one product', 'error')
    const bad = items.find((i) => { const p = db.products.find((x) => x.id === i.id); return !stockless && p && i.qty > p.stock + oldQty(i.id) })
    if (bad && !confirm(`"${bad.name}" is low on stock. Save anyway? (stock will go negative)`)) return
    update((d) => updateSale(d, sale.id, { items, customerName: customer.trim(), method, discount: disc, paid: paidNum, note }))
    notify(`Invoice ${sale.invoice} Updated — stock and accounts corrected ✓`)
    onClose()
  }
  return (
    <Modal title={`Edit Invoice — ${sale.invoice}`} onClose={onClose} wide>
      <div className="formgrid">
        <label><span className="flabel">Customer</span>
          <input list="editcust" value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Walk-in / Name" />
          <datalist id="editcust">{db.customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
        </label>
        <label><span className="flabel">Payment method</span>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>{[...new Set(['Cash', 'bKash', 'Nagad', 'Card', 'Due', sale.method])].map((m) => <option key={m}>{m}</option>)}</select>
        </label>
        <div className="wide">
          <table className="linetable">
            <thead><tr><th>Product</th><th style={{ width: 80 }}>Qty</th><th style={{ width: 110 }}>Price</th><th style={{ width: 110 }}>Total</th><th style={{ width: 30 }}></th></tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={l.id}>
                  <td>{l.name}</td>
                  <td><input type="number" min="1" value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} /></td>
                  <td><input type="number" min="0" step="0.01" value={l.price} onChange={(e) => setLine(i, { price: e.target.value })} /></td>
                  <td>{money((+l.price || 0) * (+l.qty || 0))}</td>
                  <td>{lines.length > 1 && <button type="button" className="mini del" onClick={() => setLines(lines.filter((_, k) => k !== i))}>✕</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {free.length > 0 && (
            <select className="cell" style={{ marginTop: 8 }} value="" onChange={(e) => { const p = db.products.find((x) => x.id === e.target.value); if (p) setLines([...lines, { id: p.id, name: p.name, qty: 1, price: p.price, cost: p.cost }]) }}>
              <option value="">+ Add another product…</option>
              {free.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code}) — Stock {p.stock}</option>)}
            </select>
          )}
        </div>
        <label><span className="flabel">off</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <select style={{ width: 70 }} value={mode} onChange={(e) => { setMode(e.target.value); setDiscount('') }}><option value="tk">{cur()}</option><option value="pct">%</option></select>
            <input type="number" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
          </div>
        </label>
        <label><span className="flabel">Payment</span><input type="number" min="0" disabled={method === 'Due'} value={method === 'Due' ? 0 : paid} placeholder={String(total)} onChange={(e) => setPaid(e.target.value)} /></label>
        <label className="wide"><span className="flabel">Note</span><input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="wide sumline">Subtotal: <b>{money(subtotal)}</b> · off: <b>{money(disc)} ({discPct(subtotal, disc)}%)</b>{sale.delivery > 0 && <> · Delivery: <b>{money(sale.delivery)}</b></>} · Total: <b>{money(total)}</b> · Due: <b style={{ color: total - paidNum > 0 ? '#e74b5c' : undefined }}>{money(total - paidNum)}</b></div>
        <div className="modalfoot wide"><button className="btn secondary" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Update Invoice</button></div>
      </div>
    </Modal>
  )
}

export function SalesList() {
  const { db, update, notify } = useStore()
  const [range, setRange] = useState('All')
  const [q, setQ] = useState('')
  const [view, setView] = useState(null)
  const [edit, setEdit] = useState(null)
  const [sp, setSp] = useSearchParams()
  useEffect(() => { // /admin/sales?edit=<id> (coming from Cash In / Out)
    const id = sp.get('edit')
    const s = id && db.sales.find((x) => x.id === id)
    if (s) { setEdit(s); setSp({}, { replace: true }) }
  }, [])
  const b = rangeBounds(range)
  const rows = db.sales
    .filter((s) => inRange(s.date, b))
    .filter((s) => !q.trim() || (s.invoice + ' ' + s.customer).toLowerCase().includes(q.toLowerCase()))
    .slice()
    .reverse()
  const total = rows.reduce((a, s) => a + s.total, 0)

  const del = (s) => {
    if (!confirm(`Invoice ${s.invoice} Delete? (stock will be restored)`)) return
    update((d) => deleteSale(d, s.id))
    notify('Invoice deleted')
  }
  const exp = () =>
    downloadCSV('sales.csv', ['Invoice', 'Date', 'Customer', 'Source', 'Payment', 'Total', 'Paid', 'Due'],
      rows.map((s) => [s.invoice, s.date, s.customer, s.source, s.method, s.total, s.paid, s.due]))

  return (
    <>
      <div className="pagehead"><h2>Sales List</h2><button className="btn secondary" onClick={exp}>Export CSV</button></div>
      <div className="tablecard">
        <div className="toolbar">
          <input placeholder="Invoice / customer search..." value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={range} onChange={(e) => setRange(e.target.value)} className="cell">{RANGES.map((r) => <option key={r}>{r}</option>)}</select>
        </div>
        <table>
          <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Source</th><th>Payment</th><th>Discount</th><th>Amount</th><th>Due</th><th>Actions</th></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>{s.invoice}</td><td>{fmtDateTime(s.date)}</td><td>{s.customer || 'Walk-in'}</td>
                <td><span className="pill" style={s.source === 'online' ? { background: '#e0f6fb', color: '#0e7490' } : undefined}>{s.source === 'online' ? 'Online' : 'POS'}</span></td>
                <td>{s.method}</td><td>{s.discount > 0 ? <span style={{ color: '#15803d' }}>{money(s.discount)} <small>({discPct(s.subtotal, s.discount)}%)</small></span> : '-'}</td><td>{money(s.total)}</td>
                <td style={{ color: s.due > 0 ? '#e74b5c' : undefined }}>{money(s.due)}</td>
                <td><button className="mini" onClick={() => setView(s)}>View</button> <button className="mini" onClick={() => setEdit(s)}>✎ Edit</button> <button className="mini del" onClick={() => del(s)}>Delete</button></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="8" className="empty">No sales recorded</td></tr>}
          </tbody>
          {rows.length > 0 && <tfoot><tr><td colSpan="6"><b>Total ({rows.length} invoices)</b></td><td colSpan="3"><b>{money(total)}</b></td></tr></tfoot>}
        </table>
      </div>
      {view && <Receipt sale={view} settings={db.settings} onClose={() => setView(null)} />}
      {edit && <EditSale key={edit.id} sale={edit} onClose={() => setEdit(null)} />}
    </>
  )
}

export function SaleAdjust() {
  const { db, update, notify } = useStore()
  const [pay, setPay] = useState(null)
  const rows = db.sales.filter((s) => s.due > 0).slice().reverse()
  return (
    <>
      <div className="pagehead"><h2>Sale Adjust / Due collection</h2></div>
      <div className="notice box">Invoices with a due appear here. When paid, press “Collect” to record it.</div>
      <div className="tablecard">
        <table>
          <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Total</th><th>Paid</th><th>Due</th><th></th></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>{s.invoice}</td><td>{fmtDateTime(s.date)}</td><td>{s.customer || 'Walk-in'}</td><td>{money(s.total)}</td><td>{money(s.paid)}</td>
                <td style={{ color: '#e74b5c' }}>{money(s.due)}</td>
                <td><button className="mini" onClick={() => setPay(s)}>Collect</button></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="7" className="empty">No dues ✓</td></tr>}
          </tbody>
        </table>
      </div>
      {pay && (
        <FormModal
          title={`Due collection — ${pay.invoice}`}
          initial={{ amount: pay.due, method: 'Cash' }}
          fields={[
            { name: 'amount', label: `Amount (maximum ${pay.due})`, type: 'number', required: true },
            { name: 'method', label: 'Payment method', type: 'select', allowEmpty: false, options: ['Cash', 'bKash', 'Nagad', 'Card'].map((x) => ({ value: x, label: x })) },
          ]}
          onClose={() => setPay(null)}
          onSave={(v) => {
            if (v.amount <= 0 || v.amount > pay.due) return notify('Invalid amount', 'error')
            update((d) => collectSaleDue(d, pay.id, v.amount, v.method))
            notify('Collection saved')
            setPay(null)
          }}
        />
      )}
    </>
  )
}
