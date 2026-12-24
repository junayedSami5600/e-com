import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useStore } from '../lib/store'
import { taka, bn } from '../lib/format'
import { Tracker } from './Account'

export default function OrderDone() {
  const { no } = useParams()
  const { db, api, customer } = useStore()
  const [o, setO] = useState(undefined)
  const s = db.settings
  useEffect(() => { api(`api/orders/${no}`).then((r) => setO(r.ok ? r.order : null)) }, [no])

  if (o === undefined) return <div className="wrap empty-sf" style={{ margin: '60px auto' }}>Loading…</div>
  if (!o) return <div className="wrap empty-sf" style={{ margin: '60px auto' }}>Order not found. <Link to={customer ? '/account' : '/login'}>{customer ? 'My orders' : 'Log in'}</Link></div>

  // optional shortcut: tell the shop on WhatsApp too
  const waText = `Hello, I placed order ${o.no} . Total ${o.total} taka.`
  const waUrl = s.whatsapp ? `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(waText)}` : ''

  return (
    <div className="wrap done">
      <div className="done-card">
        <div className="tick">✓</div>
        <h1>Thank you, {o.customer.name}!</h1>
        <p>Your order number is <b>{o.no}</b></p>
        <p className="muted">We will confirm your order soon. Track it under “My account”.{s.phone && <> Call if needed: <a href={`tel:${s.phone}`}>{s.phone}</a></>}</p>
        <Tracker order={o} />
        <div className="done-sum">
          {o.items.map((i, k) => <div key={k}><span>{i.name} × {bn(i.qty)}</span><b>{taka(i.price * i.qty)}</b></div>)}
          {o.discount > 0 && <div className="green"><span>off ({o.coupon})</span><b>− {taka(o.discount)}</b></div>}
          <div><span>Delivery ({o.zoneName})</span><b>{o.delivery ? taka(o.delivery) : 'Free'}</b></div>
          <div className="t"><span>Grand total</span><b>{taka(o.total)}</b></div>
          <div><span>Payment</span><b>{o.payLabel || o.payMethod}{o.trxId ? ` (TrxID: ${o.trxId})` : ''}</b></div>
          <div><span>Delivery address</span><b style={{ textAlign: 'right', maxWidth: 260 }}>{o.customer.address}</b></div>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/account" className="btn-sf alt">My orders</Link>
          <Link to="/shop" className="btn-sf">Continue shopping</Link>
          {waUrl && <a className="btn-sf wa" href={waUrl} target="_blank" rel="noreferrer">💬 WhatsApp-Send on</a>}
        </div>
      </div>
    </div>
  )
}
