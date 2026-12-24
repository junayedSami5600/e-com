import { useEffect, useRef } from 'react'
import JsBarcode from 'jsbarcode'
import { labelSize, barcodeValue } from '../lib/scan'
import { tk } from '../lib/format'

function Bars({ value }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !value) return
    try {
      JsBarcode(el, value, { format: 'CODE128', displayValue: false, margin: 0, height: 40, width: 2 })
      el.setAttribute('viewBox', `0 0 ${parseFloat(el.getAttribute('width'))} ${parseFloat(el.getAttribute('height'))}`)
      el.removeAttribute('width'); el.removeAttribute('height')
      el.setAttribute('preserveAspectRatio', 'none')
    } catch { /* not encodable */ }
  }, [value])
  return <svg ref={ref} className="bl-bars" />
}

// one sticker, sized in millimetres from the settings
export default function Label({ p, s }) {
  const { w, h } = labelSize(s)
  const v = barcodeValue(p)
  const fs = Math.min(9, Math.max(5, h * 0.2))
  return (
    <div className="blabel" style={{ width: w + 'mm', height: h + 'mm', fontSize: fs + 'pt' }}>
      {s.barcodeShowShop !== false && h >= 28 && <div className="bl-shop">{s.shopName}</div>}
      {s.barcodeShowName !== false && <div className="bl-name" style={{ WebkitLineClamp: h >= 38 ? 3 : 2 }}>{p.name}</div>}
      <Bars value={v} />
      <div className="bl-foot">
        {s.barcodeShowCode !== false && <span className="bl-code">{v}</span>}
        {s.barcodeShowPrice !== false && <b className="bl-price">{tk(p.price)}</b>}
      </div>
    </div>
  )
}
