// beep for scanner feedback
let ctx
export function beep(ok = true) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = ok ? 1300 : 260
    o.type = ok ? 'sine' : 'square'
    g.gain.value = 0.08
    o.connect(g); g.connect(ctx.destination)
    o.start(); o.stop(ctx.currentTime + (ok ? 0.09 : 0.25))
  } catch { /* sound is optional */ }
}

export const SIZES = {
  '25x25': { w: 25, h: 25, label: '1 inch (25 × 25 mm)' },
  '38x25': { w: 38, h: 25, label: '1.5 × 1 inch (38 × 25 mm)' },
  '50x30': { w: 50, h: 30, label: '2 × 1.2 inch (50 × 30 mm)' },
  '76x25': { w: 76, h: 25, label: '3 × 1 inch (76 × 25 mm)' },
  '76x38': { w: 76, h: 38, label: '3 × 1.5 inch (76 × 38 mm)' },
  '76x50': { w: 76, h: 50, label: '3 × 2 inch (76 × 50 mm)' },
  custom: { w: 0, h: 0, label: 'Custom size (enter in mm below)' },
}
export function labelSize(s) {
  if (s.barcodeSize === 'custom') return { w: Math.max(15, +s.barcodeW || 50), h: Math.max(10, +s.barcodeH || 30) }
  const z = SIZES[s.barcodeSize] || SIZES['38x25']
  return { w: z.w, h: z.h }
}
export const barcodeValue = (p) => String(p.barcode || p.code || '').trim()

// find a product from scanned text: exact barcode/code first
export function findByScan(products, text) {
  const t = text.trim().toLowerCase()
  if (!t) return null
  return products.find((x) => (x.barcode || '').toLowerCase() === t) || products.find((x) => (x.code || '').toLowerCase() === t) || null
}
