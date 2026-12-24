import { useEffect, useRef, useState } from 'react'
import { Modal } from './ui'

// phone-camera barcode reader: native BarcodeDetector if present, ZXing fallback elsewhere. Needs HTTPS.
export default function CameraScan({ onScan, onClose }) {
  const vid = useRef(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let stop = false, stream, timer, last = '', lastT = 0
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setErr('The camera needs an HTTPS link — open your domain or tunnel over https.')
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        vid.current.srcObject = stream; await vid.current.play()
        let det
        if ('BarcodeDetector' in window) det = new window.BarcodeDetector()
        else {
          // other browsers (iPhone Safari, Firefox…): decode with ZXing
          const { BrowserMultiFormatReader } = await import('@zxing/browser')
          const reader = new BrowserMultiFormatReader()
          det = { detect: async (v) => { try { return [{ rawValue: reader.decode(v).getText() }] } catch { return [] } } }
        }
        const tick = async () => {
          if (stop) return
          try {
            const r = await det.detect(vid.current)
            const v = r[0]?.rawValue
            if (v && (v !== last || Date.now() - lastT > 2000)) { last = v; lastT = Date.now(); onScan(v) }
          } catch { /* frame not ready */ }
          timer = setTimeout(tick, 250)
        }
        tick()
      } catch { setErr('Could not start the camera — allow access.') }
    })()
    return () => { stop = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [])
  return (
    <Modal title="📷 Scan with camera" onClose={onClose}>
      {err ? <p>{err}</p> : <video ref={vid} playsInline muted style={{ width: '100%', borderRadius: 10, background: '#000' }} />}
      <div className="modalfoot"><button className="btn secondary" onClick={onClose}>Close</button></div>
    </Modal>
  )
}
