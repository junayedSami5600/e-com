import { useState } from 'react'
import { useStore, stockReconcile } from '../../lib/store'
import { money, downloadCSV } from '../../lib/format'
import { Thumb } from '../../components/ui'

export default function Stock() {
  const { db } = useStore()
  const [f, setF] = useState('all')
  const [q, setQ] = useState('')
  const [rec, setRec] = useState(false)
  const R = rec ? stockReconcile(db) : null
  const low = db.settings.lowStock
  const cat = (id) => db.categories.find((c) => c.id === id)?.name || '-'
  let rows = db.products.filter((p) => (p.name + p.code).toLowerCase().includes(q.toLowerCase()))
  if (f === 'low') rows = rows.filter((p) => p.stock > 0 && p.stock <= low)
  if (f === 'out') rows = rows.filter((p) => p.stock <= 0)
  const cost = rows.reduce((s, p) => s + p.stock * p.cost, 0)
  const retail = rows.reduce((s, p) => s + p.stock * p.price, 0)

  const exp = () =>
    downloadCSV('stock-report.csv', ['Code', 'Product', 'Category', 'Unit', 'Cost', 'Price', 'Stock', 'Cost Value', 'Retail Value'],
      db.products.map((p) => [p.code, p.name, cat(p.categoryId), p.unit, p.cost, p.price, p.stock, p.stock * p.cost, p.stock * p.price]))

  return (
    <>
      <div className="pagehead"><h2>Stock Report</h2><div style={{ display: 'flex', gap: 8 }}><button className="btn" onClick={() => setRec(!rec)}>🔍 Reconcile stock</button><button className="btn secondary" onClick={exp}>Export CSV</button></div></div>
      {R && (
        <div className="tablecard" style={{ padding: 14, marginBottom: 14 }}>
          <h3 style={{ margin: '0 0 6px' }}>How the stock value is calculated</h3>
          <div className="hint" style={{ marginBottom: 10 }}>Stock value is <b>at cost,</b>, but total sales are counted <b>at sale price</b> ((including profit, delivery and discount). So “total purchases − total sales” does not match stock. The correct calculation is below:</div>
          <table>
            <tbody>
              <tr><td>Total purchases (Purchase Amount)</td><td style={{ textAlign: 'right' }}>{money(R.bought)}</td></tr>
              <tr><td>− Sold products’ <b>Cost price</b> <small>(Total sales {money(R.salesAmount)} not)</small></td><td style={{ textAlign: 'right' }}>− {money(R.cogs)}</td></tr>
              {R.held > 0 && <tr><td>− Products in confirmed but undelivered online orders</td><td style={{ textAlign: 'right' }}>− {money(R.held)}</td></tr>}
              {R.damage > 0 && <tr><td>− Damaged goods</td><td style={{ textAlign: 'right' }}>− {money(R.damage)}</td></tr>}
              {R.back > 0 && <tr><td>+ Returned to stock</td><td style={{ textAlign: 'right' }}>+ {money(R.back)}</td></tr>}
              <tr><td><b>= Expected stock value</b></td><td style={{ textAlign: 'right' }}><b>{money(R.expectedValue)}</b></td></tr>
              <tr><td><b>Actual stock value (Available Stock Amount)</b></td><td style={{ textAlign: 'right' }}><b>{money(R.actualValue)}</b></td></tr>
              <tr><td style={{ color: Math.abs(R.diff) < 1 ? '#15803d' : '#c0392b' }}><b>Difference</b></td><td style={{ textAlign: 'right', color: Math.abs(R.diff) < 1 ? '#15803d' : '#c0392b' }}><b>{Math.abs(R.diff) < 1 ? '✓ Matched' : (R.diff > 0 ? '+ ' : '− ') + money(Math.abs(R.diff))}</b></td></tr>
              {Math.abs(R.diff) >= 1 && <tr><td style={{ paddingLeft: 24 }}>↳ Stock counts differ (manual edit / opening stock / deleted records)</td><td style={{ textAlign: 'right' }}>{(R.qtyDiffValue >= 0 ? '+ ' : '− ') + money(Math.abs(R.qtyDiffValue))}</td></tr>}
              {Math.abs(R.costDiff) >= 1 && <tr><td style={{ paddingLeft: 24 }}>↳ Cost price changes (a new purchase or product edit also revalues old stock)</td><td style={{ textAlign: 'right' }}>{(R.costDiff >= 0 ? '+ ' : '− ') + money(Math.abs(R.costDiff))}</td></tr>}
            </tbody>
          </table>
          {R.rows.length > 0 && (
            <>
              <h4 style={{ margin: '14px 0 6px' }}>Products whose stock differs from records ({R.rows.length}items)</h4>
              <table>
                <thead><tr><th>Product</th><th>Purchase</th><th>Sale</th><th>Damage</th><th>Return</th><th>Expected</th><th>Actual</th><th>Difference</th><th>Value</th></tr></thead>
                <tbody>
                  {R.rows.map((r) => (
                    <tr key={r.id}><td>{r.name}{r.deleted && <small> (deleted)</small>}</td><td>{r.bought}</td><td>{r.sold + r.held}</td><td>{r.damaged}</td><td>{r.returned}</td><td>{r.expected}</td><td>{r.actual}</td>
                      <td style={{ color: r.diff > 0 ? '#15803d' : '#c0392b', fontWeight: 700 }}>{r.diff > 0 ? '+' : ''}{r.diff}</td><td>{money(r.diff * r.cost)}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="hint" style={{ marginTop: 8 }}>“+” means stock is higher than purchase/sale records (e.g. opening stock); “−” means lower (e.g. manual reduction or deleted record). If wrong, edit the Product or Purchase to match.</div>
            </>
          )}
        </div>
      )}
      <div className="tablecard">
        <div className="toolbar">
          <input placeholder="Search product..." value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="cell" value={f} onChange={(e) => setF(e.target.value)}>
            <option value="all">All products</option><option value="low">Low stock (≤{low})</option><option value="out">Out of stock</option>
          </select>
        </div>
        <table>
          <thead><tr><th></th><th>Product</th><th>Category</th><th>Stock</th><th>Cost Value</th><th>Retail Value</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td><Thumb src={p.images?.[0]} size={32} /></td>
                <td>{p.name}</td><td>{cat(p.categoryId)}</td><td>{p.stock} {p.unit}</td>
                <td>{money(p.stock * p.cost)}</td><td>{money(p.stock * p.price)}</td>
                <td>{p.stock <= 0 ? <span className="pill red">Out of stock</span> : p.stock <= low ? <span className="pill amber">Low stock</span> : <span className="pill">In stock</span>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="7" className="empty">No stock records</td></tr>}
          </tbody>
          {rows.length > 0 && <tfoot><tr><td colSpan="4"><b>Total</b></td><td><b>{money(cost)}</b></td><td colSpan="2"><b>{money(retail)}</b></td></tr></tfoot>}
        </table>
      </div>
    </>
  )
}
