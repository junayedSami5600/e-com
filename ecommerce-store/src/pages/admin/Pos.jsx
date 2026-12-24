import { cur } from '../../lib/format'
import { useEffect, useMemo, useRef, useState } from 'react'
import { beep, findByScan } from '../../lib/scan'
import { useStore, recordSale, discPct } from '../../lib/store'
import { money } from '../../lib/format'
import { Thumb } from '../../components/ui'
import CameraScan from '../../components/CameraScan'
import Receipt from '../../components/Receipt'

export default function Pos() {
  const { db, update, notify } = useStore()
  const [q, setQ] = useState('')
  const [cart, setCart] = useState([])
  const [customer, setCustomer] = useState('')
  const [method, setMethod] = useState('Cash')
  const [discount, setDiscount] = useState('')
  const [discMode, setDiscMode] = useState('tk') // 'tk' = taka, 'pct' = percent
  const [paid, setPaid] = useState('')
  const [receipt, setReceipt] = useState(null)

  const active = db.products.filter((p) => p.active !== false)
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase()
    const list = t ? active.filter((p) => (p.name + ' ' + p.code + ' ' + (p.barcode || '')).toLowerCase().includes(t)) : active
    return list.slice(0, 30)
  }, [q, db.products])

  const add = (p, qty = 1) => {
    if (p.stock <= 0) return notify('No stock', 'error')
    setCart((c) => {
      const ex = c.find((x) => x.id === p.id)
      if (ex) {
        if (ex.qty + qty > p.stock) { notify(`Only in stock: ${p.stock}in stock`, 'error'); return c }
        return c.map((x) => (x.id === p.id ? { ...x, qty: x.qty + qty } : x))
      }
      return [...c, { id: p.id, name: p.name, price: p.price, cost: p.cost, qty, stock: p.stock }]
    })
  }
  // scanner / Enter: exact code or barcode first, else the only/first match
  const onEnter = (e) => {
    if (e.key !== 'Enter') return
    scan(q)
  }
  const sound = (ok) => { if (db.settings.scanBeep !== false) beep(ok) }
  // exact barcode/code = add straight away; otherwise only if a single name match
  const scan = (text) => {
    const t = text.trim()
    if (!t) return
    const lc = t.toLowerCase()
    const p = findByScan(active, t) || (() => {
      const m = active.filter((x) => (x.name + ' ' + x.code + ' ' + (x.barcode || '')).toLowerCase().includes(lc))
      return m.length === 1 ? m[0] : null
    })()
    if (p) { add(p); setQ(''); sound(p.stock > 0); notify(`${p.name} added`) }
    else { sound(false); notify(matches.length > 1 ? 'Several products matched — pick from the list' : 'Product not found', 'error') }
  }
  const searchRef = useRef(null)
  const [cam, setCam] = useState(false)
  // scanner typing while nothing is focused → send it to the search box
  useEffect(() => {
    const h = (e) => {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key.length === 1 || e.key === 'Enter') searchRef.current?.focus()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  const setQty = (id, qty) => setCart((c) => c.map((x) => (x.id === id ? { ...x, qty: Math.max(1, Math.min(qty || 1, x.stock)) } : x)))
  const setPrice = (id, price) => setCart((c) => c.map((x) => (x.id === id ? { ...x, price: +price || 0 } : x)))

  const subtotal = cart.reduce((s, x) => s + x.price * x.qty, 0)
  const disc = discMode === 'pct' ? Math.round(subtotal * Math.min(+discount || 0, 100)) / 100 : Math.min(+discount || 0, subtotal)
  const pct = discPct(subtotal, disc)
  const total = subtotal - disc
  const paidNum = method === 'Due' ? 0 : paid === '' ? total : Math.min(+paid || 0, total)
  const due = total - paidNum

  const checkout = () => {
    if (!cart.length) return notify('Cart is empty', 'error')
    if (due > 0 && !customer.trim()) return notify('Enter the customer name to keep a due', 'error')
    const sale = update((d) =>
      recordSale(d, { items: cart, customerName: customer.trim(), method, discount: disc, paid: method === 'Due' ? 0 : paid === '' ? undefined : +paid, source: 'pos' }),
    )
    setCart([]); setCustomer(''); setDiscount(''); setDiscMode('tk'); setPaid(''); setMethod('Cash'); setQ('')
    notify('Sale completed ✓')
    setReceipt(sale)
  }

  return (
    <>
      <div className="pagehead"><h2>New Sale / Sales</h2></div>
      <div className="pos">
        <div className="pos-left">
          <div className="tablecard">
            <div className="toolbar">
              <input ref={searchRef} autoFocus placeholder="Product name / code / barcode — scan and press Enter" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onEnter} />
              <button type="button" className="btn secondary small" onClick={() => setCam(true)}>📷</button>
            </div>
            <div className="pos-grid">
              {matches.map((p) => (
                <button key={p.id} className={'pos-item' + (p.stock <= 0 ? ' out' : '')} onClick={() => add(p)}>
                  <Thumb src={p.images?.[0]} size={44} fallback="▣" />
                  <span className="pn">{p.name}</span>
                  <span className="pp">{money(p.price)}{p.oldPrice > p.price && <em className="offtag">-{Math.round((1 - p.price / p.oldPrice) * 100)}%</em>}</span>
                  <span className="ps">Stock: {p.stock}</span>
                </button>
              ))}
              {!matches.length && <div className="empty">No products found</div>}
            </div>
          </div>
        </div>

        <div className="pos-right">
          <div className="tablecard">
            <table>
              <thead><tr><th>Product</th><th>Price</th><th>Qty</th><th>Total</th><th></th></tr></thead>
              <tbody>
                {cart.map((x) => (
                  <tr key={x.id}>
                    <td style={{ whiteSpace: 'normal', minWidth: 120 }}>{x.name}</td>
                    <td><input className="cell" type="number" min="0" value={x.price} onChange={(e) => setPrice(x.id, e.target.value)} /></td>
                    <td>
                      <div className="qty">
                        <button onClick={() => setQty(x.id, x.qty - 1)}>−</button>
                        <input value={x.qty} onChange={(e) => setQty(x.id, +e.target.value)} />
                        <button onClick={() => setQty(x.id, x.qty + 1)}>+</button>
                      </div>
                    </td>
                    <td>{money(x.price * x.qty)}</td>
                    <td><button className="mini del" onClick={() => setCart(cart.filter((c) => c.id !== x.id))}>✕</button></td>
                  </tr>
                ))}
                {!cart.length && <tr><td colSpan="5" className="empty">Cart is empty</td></tr>}
              </tbody>
            </table>
            <div className="pos-sum">
              <div className="row"><span>Subtotal</span><b>{money(subtotal)}</b></div>
              <div className="row">
                <span>Discount</span>
                <select className="cell" style={{ width: 62 }} value={discMode} onChange={(e) => { setDiscMode(e.target.value); setDiscount('') }}><option value="tk">{cur()}</option><option value="pct">%</option></select>
                <input className="cell" type="number" min="0" max={discMode === 'pct' ? 100 : undefined} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
              </div>
              {disc > 0 && <div className="row"><span>Discount type</span><b style={{ color: '#15803d' }}>− {money(disc)} ({pct}%)</b></div>}
              <div className="row total"><span>Total</span><b>{money(total)}</b></div>
              <div className="row">
                <span>Customer</span>
                <input list="custlist" className="cell wide" placeholder="Walk-in / Name" value={customer} onChange={(e) => setCustomer(e.target.value)} />
                <datalist id="custlist">{db.customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
              </div>
              <div className="row">
                <span>Payment</span>
                <select className="cell wide" value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="Cash">Cash</option><option value="bKash">bKash</option><option value="Nagad">Nagad</option><option value="Card">Card</option><option value="Due">Due (due)</option>
                </select>
              </div>
              {method !== 'Due' && (
                <div className="row"><span>Paid</span><input className="cell" type="number" min="0" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={String(total)} /></div>
              )}
              {due > 0 && <div className="row due"><span>Due</span><b>{money(due)}</b></div>}
              <button className="btn big" onClick={checkout}>Complete Sale</button>
            </div>
          </div>
        </div>
      </div>
      {cam && <CameraScan onScan={scan} onClose={() => setCam(false)} />}
      <div className="notice">Barcode scanner: Click the search box and scan a barcode — the product is added to the cart.</div>
      {receipt && <Receipt autoPrint={!!db.settings.autoPrint} sale={receipt} settings={db.settings} onClose={() => setReceipt(null)} />}
    </>
  )
}
