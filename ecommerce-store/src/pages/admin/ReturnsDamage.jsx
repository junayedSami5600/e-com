import { useState } from 'react'
import { useStore, addReturn, addDamage } from '../../lib/store'
import { money, fmtDateTime } from '../../lib/format'
import { FormModal } from '../../components/ui'

const productOptions = (db) => db.products.map((p) => ({ value: p.id, label: `${p.name} (${p.code || '-'}) — Stock ${p.stock}` }))

export function Returns() {
  const { db, update, notify } = useStore()
  const [open, setOpen] = useState(false)
  const rows = db.returns.slice().reverse()
  return (
    <>
      <div className="pagehead"><h2>Returns / Return</h2><button className="btn" onClick={() => setOpen(true)}>+ Add Return</button></div>
      <div className="notice box">Record customer returns here. With “Return to stock” ticked the product is added back, and the refund reduces profit.</div>
      <div className="tablecard">
        <table>
          <thead><tr><th>Date</th><th>Product</th><th>Invoice</th><th>Qty</th><th>Refund</th><th>Restock</th><th>Reason</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><td>{fmtDateTime(r.date)}</td><td>{r.name}</td><td>{r.invoice || '-'}</td><td>{r.qty}</td><td>{money(r.amount)}</td><td>{r.restock ? 'Yes' : 'No'}</td><td>{r.reason || '-'}</td></tr>
            ))}
            {!rows.length && <tr><td colSpan="7" className="empty">No returns</td></tr>}
          </tbody>
        </table>
      </div>
      {open && (
        <FormModal
          title="Add Return"
          initial={{ qty: 1, restock: true }}
          fields={[
            { name: 'productId', label: 'Product', type: 'select', options: productOptions, required: true, wide: true },
            { name: 'qty', label: 'Quantity', type: 'number', required: true, step: '1' },
            { name: 'amount', label: 'Refund', type: 'number', required: true },
            { name: 'invoice', label: 'Invoice number (optional)' },
            { name: 'reason', label: 'Reason' },
            { name: 'restock', type: 'checkbox', label: '', checkLabel: 'Add the product back to stock' },
          ]}
          onClose={() => setOpen(false)}
          onSave={(v) => {
            if (v.qty <= 0) return notify('Enter a quantity', 'error')
            update((d) => addReturn(d, v))
            notify('Return saved')
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

export function Damage() {
  const { db, update, notify } = useStore()
  const [open, setOpen] = useState(false)
  const rows = db.damages.slice().reverse()
  return (
    <>
      <div className="pagehead"><h2>Damage & Wastage / Damaged goods</h2><button className="btn" onClick={() => setOpen(true)}>+ Add Damage</button></div>
      <div className="notice box">Recording damaged, broken or expired goods reduces stock and deducts the loss at cost from profit.</div>
      <div className="tablecard">
        <table>
          <thead><tr><th>Date</th><th>Product</th><th>Qty</th><th>Loss</th><th>Reason</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><td>{fmtDateTime(r.date)}</td><td>{r.name}</td><td>{r.qty}</td><td>{money(r.cost * r.qty)}</td><td>{r.reason || '-'}</td></tr>
            ))}
            {!rows.length && <tr><td colSpan="5" className="empty">No damage records</td></tr>}
          </tbody>
        </table>
      </div>
      {open && (
        <FormModal
          title="Add Damage"
          initial={{ qty: 1 }}
          fields={[
            { name: 'productId', label: 'Product', type: 'select', options: productOptions, required: true, wide: true },
            { name: 'qty', label: 'Quantity', type: 'number', required: true, step: '1' },
            { name: 'reason', label: 'Reason' },
          ]}
          onClose={() => setOpen(false)}
          onSave={(v) => {
            const p = db.products.find((x) => x.id === v.productId)
            if (v.qty <= 0 || (p && v.qty > p.stock)) return notify('Invalid quantity (more than stock)', 'error')
            update((d) => addDamage(d, v))
            notify('Damage saved')
            setOpen(false)
          }}
        />
      )}
    </>
  )
}
