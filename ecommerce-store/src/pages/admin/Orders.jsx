import { useState } from 'react'
import { useStore, setOrderStatus, setOrderDelivery } from '../../lib/store'
import { money, fmtDateTime } from '../../lib/format'
import { Modal, StatusPill, ORDER_STATUS } from '../../components/ui'
import { OrderSlip } from '../../components/Receipt'
import { printThermal } from '../../lib/print'

const NEXT = { pending: 'confirmed', confirmed: 'shipped', shipped: 'delivered' }
const NEXT_LABEL = { pending: '✓ Confirm', confirmed: '🚚 Ship', shipped: '📦 Mark delivered' }
const payName = (o) => o.payLabel || o.payMethod

export default function Orders() {
  const { db, update, notify } = useStore()
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState(null)
  const [dv, setDv] = useState('')
  const order = db.orders.find((o) => o.id === openId)

  const rows = db.orders
    .filter((o) => tab === 'all' || o.status === tab)
    .filter((o) => !q.trim() || (o.no + ' ' + o.customer.name + ' ' + o.customer.phone).toLowerCase().includes(q.toLowerCase()))
    .slice().reverse()
  const count = (s) => db.orders.filter((o) => o.status === s).length

  const open = (o) => { setOpenId(o.id); setDv(String(o.delivery)) }
  const change = (o, status) => {
    if (status === 'cancelled' && !confirm('Cancel this order?')) return
    const res = update((d) => setOrderStatus(d, o.id, status))
    if (!res.ok) notify(res.msg, 'error')
    else notify('Status updated ✓')
  }
  const saveDelivery = (o) => {
    const res = update((d) => setOrderDelivery(d, o.id, dv))
    if (!res.ok) notify(res.msg, 'error')
    else notify('Delivery charge changed ✓')
  }
  const canEditDelivery = order && ['pending', 'confirmed'].includes(order.status)

  return (
    <>
      <div className="pagehead no-print"><h2>Online Orders / Online order</h2></div>
      <div className="range" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
        <button className={tab === 'all' ? 'selected' : ''} onClick={() => setTab('all')}>All ({db.orders.length})</button>
        {Object.entries(ORDER_STATUS).map(([k, v]) => (
          <button key={k} className={tab === k ? 'selected' : ''} onClick={() => setTab(k)}>{v.label} ({count(k)})</button>
        ))}
      </div>
      <div className="notice box">
        Customer orders appear here automatically (refreshed every 10 seconds). Confirming reduces stock; delivered orders are added to the Sale List and P&L. Cancelling returns the stock.
      </div>
      <div className="tablecard">
        <div className="toolbar"><input placeholder="Search by order number / name / phone..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <table>
          <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td><b>{o.no}</b></td><td>{fmtDateTime(o.createdAt)}</td>
                <td>{o.customer.name}<br /><small className="muted">{o.customer.phone}</small></td>
                <td>{o.items.reduce((s, i) => s + i.qty, 0)}</td><td>{money(o.total)}</td>
                <td>{payName(o)}{o.trxId && <><br /><small className="muted">TrxID: {o.trxId}</small></>}</td>
                <td><StatusPill s={o.status} /></td>
                <td><button className="mini" onClick={() => open(o)}>View</button></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="8" className="empty">No orders</td></tr>}
          </tbody>
        </table>
      </div>

      {order && (
        <Modal title={`Order ${order.no}`} onClose={() => setOpenId(null)} wide>
          <div className="order-detail">
            <div className="od-grid">
              <div>
                <h4>Customer</h4>
                <p><b>{order.customer.name}</b><br />📞 {order.customer.phone}<br />📍 {order.customer.address}</p>
                {order.note && <p className="muted">Note: {order.note}</p>}
              </div>
              <div>
                <h4>Payment and delivery</h4>
                <p>{payName(order)}{order.trxId && <><br />TrxID: <b>{order.trxId}</b></>}</p>
                <p>Area: {order.zoneName || '-'}<br />Status: <StatusPill s={order.status} /></p>
              </div>
            </div>
            <table className="linetable">
              <thead><tr><th>Product</th><th>Price</th><th>Qty</th><th>Total</th></tr></thead>
              <tbody>{order.items.map((i, k) => <tr key={k}><td>{i.name}</td><td>{money(i.price)}</td><td>{i.qty}</td><td>{money(i.price * i.qty)}</td></tr>)}</tbody>
            </table>
            {canEditDelivery && (
              <div className="dvedit">
                <span>Delivery charge for this order:</span>
                <input className="cell" type="number" min="0" value={dv} onChange={(e) => setDv(e.target.value)} />
                <button className="btn secondary small" onClick={() => saveDelivery(order)} disabled={+dv === order.delivery}>Change charge</button>
              </div>
            )}
            <div className="od-tot">
              <div><span>Subtotal</span><span>{money(order.subtotal)}</span></div>
              {order.discount > 0 && <div><span>off ({order.coupon})</span><span>- {money(order.discount)}</span></div>}
              <div><span>Delivery charge</span><span>{money(order.delivery)}</span></div>
              <div className="big"><span>Total</span><span>{money(order.total)}</span></div>
            </div>
            <div className="od-hist">
              {order.history.map((h, k) => <span key={k}><StatusPill s={h.status} /> {fmtDateTime(h.at)}</span>)}
            </div>
          </div>
          <div className="modalfoot">
            <button className="btn secondary" onClick={() => setOpenId(null)}>Close</button>
            <button className="btn secondary" onClick={printThermal}>🖨 Order slip</button>
            {order.status !== 'delivered' && order.status !== 'cancelled' && (
              <>
                <button className="btn danger" onClick={() => change(order, 'cancelled')}>Cancel order</button>
                <button className="btn" onClick={() => change(order, NEXT[order.status])}>{NEXT_LABEL[order.status]}</button>
              </>
            )}
          </div>
          <OrderSlip order={order} settings={db.settings} />
        </Modal>
      )}
    </>
  )
}
