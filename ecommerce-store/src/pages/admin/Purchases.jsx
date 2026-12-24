import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import ProductPicker from '../../components/ProductPicker'
import { useStore, OUT_METHODS, recordPurchase, updatePurchase, deletePurchase, paySupplierDue } from '../../lib/store'
import { money, fmtDateTime } from '../../lib/format'
import { Modal, FormModal } from '../../components/ui'

function PurchaseModal({ onClose, edit }) {
  const { db, update, notify } = useStore()
  const [supplierId, setSupplierId] = useState(edit?.supplierId || '')
  const [supplierName, setSupplierName] = useState(edit && !edit.supplierId ? edit.supplier || '' : '')
  const [lines, setLines] = useState(edit ? edit.items.map((i) => ({ pid: i.id, qty: i.qty, cost: i.cost })) : [{ pid: '', qty: 1, cost: '' }])
  const [paid, setPaid] = useState(edit ? String(edit.paid0 ?? edit.paid) : '')
  const [method, setMethod] = useState(edit?.method || 'Cash')
  const [note, setNote] = useState(edit?.note || '')

  const setLine = (i, patch) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  const pick = (i, pid) => {
    const p = db.products.find((x) => x.id === pid)
    setLine(i, { pid, cost: p ? p.cost : '' })
  }
  const valid = lines.filter((l) => l.pid && +l.qty > 0)
  const total = valid.reduce((s, l) => s + (+l.cost || 0) * +l.qty, 0)
  const paidNum = paid === '' ? total : Math.min(+paid || 0, total)

  const save = () => {
    if (!valid.length) return notify('Select at least one product', 'error')
    if (!supplierId && !supplierName.trim()) return notify('Select or enter a supplier', 'error')
    const items = valid.map((l) => {
      const p = db.products.find((x) => x.id === l.pid)
      return { id: p.id, name: p.name, qty: +l.qty, cost: +l.cost || 0 }
    })
    let short = 0
    update((d) => {
      let sid = supplierId
      const nm = supplierName.trim()
      if (!sid && nm) {
        let s = d.suppliers.find((x) => x.name.toLowerCase() === nm.toLowerCase())
        if (!s) { s = { id: crypto.randomUUID?.() || String(Date.now()), name: nm, phone: '', address: '', openingDue: 0 }; d.suppliers.push(s) }
        sid = s.id
      }
      const data = { supplierId: sid, supplierName: nm, items, paid: paidNum, method, note }
      if (edit) short = updatePurchase(d, edit.id, data)
      else recordPurchase(d, data)
    })
    notify(edit ? (short ? 'Purchase updated (some stock was already sold, so it was set to 0)' : 'Purchase updated — stock corrected ✓') : 'Purchase saved — stock increased ✓')
    onClose()
  }

  return (
    <Modal title={edit ? 'Edit Purchase / Edit purchase' : 'Add Purchase / Product purchase'} onClose={onClose} wide>
      <div className="formgrid">
        <label><span className="flabel">Supplier</span>
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">— New / type a name —</option>
            {db.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {!supplierId && <label><span className="flabel">New supplier name</span><input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} /></label>}
        <div className="wide">
          <table className="linetable">
            <thead><tr><th>Product</th><th style={{ width: 80 }}>Qty</th><th style={{ width: 110 }}>Cost price</th><th style={{ width: 110 }}>Total</th><th style={{ width: 30 }}></th></tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i}>
                  <td>
                    <ProductPicker products={db.products} value={l.pid} onChange={(id) => pick(i, id)} />
                  </td>
                  <td><input type="number" min="1" value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} /></td>
                  <td><input type="number" min="0" step="0.01" value={l.cost} onChange={(e) => setLine(i, { cost: e.target.value })} /></td>
                  <td>{money((+l.cost || 0) * (+l.qty || 0))}</td>
                  <td>{lines.length > 1 && <button type="button" className="mini del" onClick={() => setLines(lines.filter((_, k) => k !== i))}>✕</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" className="btn secondary small" onClick={() => setLines([...lines, { pid: '', qty: 1, cost: '' }])}>+ Another product</button>
        </div>
        <label><span className="flabel">Payment</span><input type="number" min="0" value={paid} placeholder={String(total)} onChange={(e) => setPaid(e.target.value)} /></label>
        <label><span className="flabel">Payment method</span>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>{OUT_METHODS.map((x) => <option key={x}>{x}</option>)}</select>
        </label>
        <label className="wide"><span className="flabel">Note</span><input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="wide sumline">Total: <b>{money(total)}</b> · Payment: <b>{money(paidNum)}</b> · Due: <b style={{ color: total - paidNum > 0 ? '#e74b5c' : undefined }}>{money(total - paidNum)}</b></div>
        <div className="modalfoot wide">
          <button className="btn secondary" onClick={onClose}>Cancel</button>
          <button className="btn" onClick={save}>{edit ? 'Update Purchase' : 'Save Purchase'}</button>
        </div>
      </div>
    </Modal>
  )
}

export default function Purchases() {
  const { db, update, notify } = useStore()
  const [add, setAdd] = useState(false)
  const [view, setView] = useState(null)
  const [pay, setPay] = useState(null)
  const [edit, setEdit] = useState(null)
  const [sp, setSp] = useSearchParams()
  useEffect(() => { // /admin/purchase?edit=<id> (coming from Cash In / Out)
    const id = sp.get('edit')
    const p = id && db.purchases.find((x) => x.id === id)
    if (p?.items?.length) { setEdit(p); setSp({}, { replace: true }) }
  }, [])
  const remove = (p) => {
    if (!confirm(`This purchase (${p.supplier || '-'}, ${money(p.total)}) Delete?\nProduct stock will be restored.`)) return
    let short = 0
    update((d) => { short = deletePurchase(d, p.id) })
    notify(short ? 'Purchase deleted (some product stock was set to 0)' : 'Purchase deleted — stock corrected ✓')
  }
  const rows = db.purchases.slice().reverse()

  return (
    <>
      <div className="pagehead"><h2>Purchase / Product purchase</h2><button className="btn" onClick={() => setAdd(true)}>+ Add Purchase</button></div>
      <div className="notice box">Saving a purchase increases stock and updates the cost price.</div>
      <div className="tablecard">
        <table>
          <thead><tr><th>Date</th><th>Supplier</th><th>Items</th><th>Amount</th><th>Paid</th><th>Due</th><th></th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{fmtDateTime(p.date)}</td><td>{p.supplier || '-'}</td><td>{p.itemsCount || 0}</td><td>{money(p.total)}</td><td>{money(p.paid)}</td>
                <td style={{ color: p.due > 0 ? '#e74b5c' : undefined }}>{money(p.due)}</td>
                <td>
                  {p.items?.length > 0 && <button className="mini" onClick={() => setView(p)}>Items</button>}{' '}
                  {p.due > 0 && p.supplierId && <button className="mini" onClick={() => setPay(p)}>Pay due</button>}{' '}
                  {p.items?.length > 0 && <button className="mini" onClick={() => setEdit(p)}>✎ Edit</button>}{' '}
                  <button className="mini del" onClick={() => remove(p)}>🗑 Delete</button>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="7" className="empty">No purchases recorded</td></tr>}
          </tbody>
        </table>
      </div>
      {add && <PurchaseModal onClose={() => setAdd(false)} />}
      {edit && <PurchaseModal key={edit.id} edit={edit} onClose={() => setEdit(null)} />}
      {view && (
        <Modal title={`Purchase list — ${view.supplier}`} onClose={() => setView(null)}>
          <table className="linetable"><thead><tr><th>Product</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead>
            <tbody>{view.items.map((i, k) => <tr key={k}><td>{i.name}</td><td>{i.qty}</td><td>{money(i.cost)}</td><td>{money(i.cost * i.qty)}</td></tr>)}</tbody></table>
          <div className="modalfoot"><button className="btn secondary" onClick={() => setView(null)}>Close</button></div>
        </Modal>
      )}
      {pay && (
        <FormModal
          title={`Pay supplier — ${pay.supplier}`}
          initial={{ amount: pay.due, method: 'Cash' }}
          fields={[
            { name: 'amount', label: `Amount (due ${pay.due})`, type: 'number', required: true },
            { name: 'method', label: 'Method', type: 'select', allowEmpty: false, options: OUT_METHODS.map((x) => ({ value: x, label: x })) },
          ]}
          onClose={() => setPay(null)}
          onSave={(v) => {
            if (v.amount <= 0 || v.amount > pay.due) return notify('Invalid amount', 'error')
            update((d) => paySupplierDue(d, pay.supplierId, v.amount, v.method))
            notify('Payment saved')
            setPay(null)
          }}
        />
      )}
    </>
  )
}
