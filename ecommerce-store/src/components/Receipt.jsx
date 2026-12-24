import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { createPortal } from 'react-dom'
import { Modal } from './ui'
import { tk, fmtDateTime } from '../lib/format'
import { printThermal } from '../lib/print'
import { discPct } from '../lib/logic'

const width = (settings) => (settings.receiptWidth === '58' ? 'w58' : settings.receiptWidth === '80' ? 'w80' : 'w76')

// The same markup is shown as a preview in the dialog and printed from #print-root.
function Thermal({ settings, children }) {
  return (
    <div className={'thermal ' + width(settings)}>
      <div className="t-center">
        {settings.receiptLogo !== false && <img className="t-logo" src="logo.svg" alt="" />}
        <div className="t-shop">{settings.shopName}</div>
        <div>{settings.address}</div>
        {settings.phone && <div>Phone: {settings.phone}</div>}
      </div>
      <hr />
      {children}
    </div>
  )
}

const Row = ({ a, b, cls = '' }) => <div className={'t-row ' + cls}><span>{a}</span><span>{b}</span></div>
const Items = ({ items }) => (
  <>
    {items.map((i, k) => (
      <div className="t-item" key={k}>
        <div className="n">{i.name}</div>
        <Row a={`${i.qty} × ${tk(i.price)}`} b={tk(i.price * i.qty)} />
      </div>
    ))}
  </>
)

// QR holding the bill summary (scan with any phone)
function BillQR({ sale, settings }) {
  const [src, setSrc] = useState('')
  const MAX = 15
  const lines = sale.items.slice(0, MAX).map((i, k) => `${k + 1}. ${i.name} ${i.qty} x ${i.price} = ${i.price * i.qty}`)
  if (sale.items.length > MAX) lines.push(`... +${sale.items.length - MAX} more`)
  const text = [
    settings.shopName, settings.phone ? `Phone: ${settings.phone}` : '',
    `Invoice: ${sale.invoice}`, `Date: ${fmtDateTime(sale.date)}`, `Customer: ${sale.customer || 'Walk-in'}`,
    '--------', ...lines, '--------',
    `Subtotal: ${sale.subtotal}`, sale.discount > 0 ? `Discount: ${sale.discount}` : '', sale.delivery > 0 ? `Delivery: ${sale.delivery}` : '',
    `TOTAL: ${sale.total}`, `Paid (${sale.method}): ${sale.paid}`, sale.due > 0 ? `Due: ${sale.due}` : '', 'Thank you!',
  ].filter(Boolean).join('\n')
  useEffect(() => { QRCode.toDataURL(text, { margin: 0, width: 320, errorCorrectionLevel: 'L' }).then(setSrc).catch(() => {}) }, [text])
  return src ? <div className="t-center t-qr"><img src={src} alt="QR" /></div> : null
}

function SaleBody({ sale, settings }) {
  return (
    <Thermal settings={settings}>
      <Row a="Invoice" b={sale.invoice} />
      <Row a="Date" b={fmtDateTime(sale.date)} />
      <Row a="Customer" b={sale.customer || 'Walk-in'} />
      <hr />
      <Items items={sale.items} />
      <hr />
      <Row a="Subtotal" b={tk(sale.subtotal)} />
      {sale.discount > 0 && <Row a={`off (${discPct(sale.subtotal, sale.discount)}%)`} b={'− ' + tk(sale.discount)} />}
      {sale.delivery > 0 && <Row a="Delivery" b={tk(sale.delivery)} />}
      <Row a="Grand total" b={tk(sale.total)} cls="t-big" />
      <Row a={`Payment (${sale.method})`} b={tk(sale.paid)} />
      {sale.due > 0 && <Row a="Due" b={tk(sale.due)} cls="t-big" />}
      <hr />
      {settings.receiptQR !== false && <BillQR sale={sale} settings={settings} />}
      <div className="t-center">{settings.receiptFooter || `Thank you! Visit again`}<br />{settings.tagline}</div>
    </Thermal>
  )
}

const root = () => document.getElementById('print-root')

export default function Receipt({ sale, settings, onClose, autoPrint }) {
  useEffect(() => {
    if (!autoPrint) return
    const t = setTimeout(printThermal, 450)
    return () => clearTimeout(t)
  }, [])
  return (
    <>
      <Modal title="Invoice / Receipt" onClose={onClose}>
        <div className="receipt-preview"><SaleBody sale={sale} settings={settings} /></div>
        <div className="modalfoot">
          <button className="btn secondary" onClick={onClose}>Close</button>
          <button className="btn" onClick={printThermal}>🖨 Print ({settings.receiptWidth === '58' ? '58mm' : settings.receiptWidth === '80' ? '80mm' : '3 inch'})</button>
        </div>
      </Modal>
      {root() && createPortal(<SaleBody sale={sale} settings={settings} />, root())}
    </>
  )
}

// Delivery slip for an online order (hand it to the courier / delivery person)
export function OrderSlip({ order, settings }) {
  const cod = order.payMethod === 'cod'
  const body = (
    <Thermal settings={settings}>
      <div className="t-center t-big">Order slip</div>
      <Row a="Order no." b={order.no} />
      <Row a="Date" b={fmtDateTime(order.createdAt)} />
      <hr />
      <div className="t-cust">
        <b>{order.customer.name}</b>
        <div>📞 {order.customer.phone}</div>
        <div>📍 {order.customer.address}</div>
        {order.zoneName && <div>Area: {order.zoneName}</div>}
      </div>
      <hr />
      <Items items={order.items} />
      <hr />
      <Row a="Subtotal" b={tk(order.subtotal)} />
      {order.discount > 0 && <Row a={`off (${order.coupon}, ${discPct(order.subtotal, order.discount)}%)`} b={'− ' + tk(order.discount)} />}
      <Row a="Delivery charge" b={tk(order.delivery)} />
      <Row a="Grand total" b={tk(order.total)} cls="t-big" />
      <div className="t-box">
        {cod ? <>Collect amount<br /><span className="t-big">{tk(order.total)}</span></> : <>✔ Paid — {order.payLabel || order.payMethod}{order.trxId ? <><br />TrxID: {order.trxId}</> : null}</>}
      </div>
      {order.note && <div>Note: {order.note}</div>}
    </Thermal>
  )
  return root() ? createPortal(body, root()) : null
}
