import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { useStore } from '../../lib/store'
import Label from '../../components/Label'
import { printLabels } from '../../lib/print'
import { SIZES, labelSize, barcodeValue } from '../../lib/scan'

export default function Barcodes() {
  const { db, update, notify } = useStore()
  const s = db.settings
  const [sp] = useSearchParams()
  const pre = (sp.get('ids') || '').split(',').filter(Boolean)
  const [q, setQ] = useState('')
  const [copies, setCopies] = useState(() => Object.fromEntries(pre.map((id) => [id, 1])))
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return db.products.filter((p) => !t || (p.name + ' ' + p.code + ' ' + (p.barcode || '')).toLowerCase().includes(t))
  }, [q, db.products])
  const chosen = db.products.filter((p) => (copies[p.id] || 0) > 0 && barcodeValue(p))
  const total = chosen.reduce((n, p) => n + copies[p.id], 0)
  const { w, h } = labelSize(s)
  const setC = (id, n) => setCopies((c) => ({ ...c, [id]: Math.max(0, Math.min(500, +n || 0)) }))
  const setS = (k, v) => update((d) => { d.settings[k] = v })
  const sheet = chosen.flatMap((p) => Array.from({ length: copies[p.id] }, (_, i) => <Label key={p.id + i} p={p} s={s} />))
  const doPrint = () => {
    if (!total) return notify('Enter copies for a product', 'error')
    printLabels({ w, h, mode: s.barcodePaper })
  }
  return (
    <div>
      <div className="pagehead"><h2>🏷 Print barcode stickers</h2></div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="formgrid">
          <label><span className="flabel">Sticker size</span>
            <select value={s.barcodeSize} onChange={(e) => setS('barcodeSize', e.target.value)}>
              {Object.entries(SIZES).map(([k, z]) => <option key={k} value={k}>{z.label}</option>)}
            </select></label>
          <label><span className="flabel">Print type</span>
            <select value={s.barcodePaper} onChange={(e) => setS('barcodePaper', e.target.value)}>
              <option value="roll">Label printer (roll)</option>
              <option value="a4">A4 Sheet</option>
            </select></label>
          {s.barcodeSize === 'custom' && <>
            <label><span className="flabel">Width (mm)</span><input type="number" value={s.barcodeW} onChange={(e) => setS('barcodeW', +e.target.value)} /></label>
            <label><span className="flabel">Height (mm)</span><input type="number" value={s.barcodeH} onChange={(e) => setS('barcodeH', +e.target.value)} /></label>
          </>}
        </div>
        <p className="muted" style={{ margin: '8px 0 0' }}>In the print dialog "Margins: None" and "Scale: 100%" set. Without a barcode number the product code is used. More options: Settings page.</p>
      </div>
      <div className="card">
        <div className="toolbar" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <input placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
          <button className="btn secondary small" onClick={() => setCopies(Object.fromEntries(db.products.filter((p) => p.stock > 0).map((p) => [p.id, p.stock])))}>All products (by stock)</button>
          <button className="btn secondary small" onClick={() => setCopies({})}>Clear all</button>
          <button className="btn" onClick={doPrint}>🖨 Print ({total}items)</button>
        </div>
        <div className="tablewrap"><table>
          <thead><tr><th>Code</th><th>Product</th><th>Barcode</th><th>Stock</th><th>Copies</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{p.code}</td><td>{p.name}</td><td>{barcodeValue(p) || <span className="muted">None</span>}</td><td>{p.stock}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <input type="number" min="0" style={{ width: 64 }} value={copies[p.id] || ''} onChange={(e) => setC(p.id, e.target.value)} />{' '}
                  <button className="mini" onClick={() => setC(p.id, p.stock)}>=Stock</button>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="5" className="muted">No products</td></tr>}
          </tbody>
        </table></div>
      </div>
      {total > 0 && (
        <div className="card" style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>Preview ({w}×{h} mm)</h3>
          <div className="label-preview">{sheet}</div>
        </div>
      )}
      {createPortal(<div className="label-sheet" style={{ '--bx': (+s.barcodeOffX || 0) + 'mm', '--by': (+s.barcodeOffY || 0) + 'mm' }}>{sheet}</div>, document.getElementById('print-root'))}
    </div>
  )
}
