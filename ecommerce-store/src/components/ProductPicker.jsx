import { useEffect, useMemo, useRef, useState } from 'react'

// searchable product dropdown (name / code / barcode)
export default function ProductPicker({ products, value, onChange, placeholder = '— Search products —' }) {
  const cur = products.find((p) => p.id === value)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const [pos, setPos] = useState(null)
  const box = useRef(null)
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    const r = t ? products.filter((p) => (p.name + ' ' + p.code + ' ' + (p.barcode || '')).toLowerCase().includes(t)) : products
    return r.slice(0, 60)
  }, [q, products])
  useEffect(() => { setHi(0) }, [q])
  const show = () => {
    const r = box.current.getBoundingClientRect()
    const below = window.innerHeight - r.bottom
    setPos(below > 220 ? { left: r.left, top: r.bottom + 2, width: Math.max(r.width, 260), maxHeight: Math.min(320, below - 12) }
      : { left: r.left, bottom: window.innerHeight - r.top + 2, width: Math.max(r.width, 260), maxHeight: Math.min(320, r.top - 12) })
    setOpen(true)
  }
  const pick = (p) => { onChange(p.id); setOpen(false); setQ('') }
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (list[hi]) pick(list[hi]) }
    else if (e.key === 'Escape') { setOpen(false); setQ('') }
  }
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <input
        value={open ? q : cur ? `${cur.name} (${cur.code})` : ''}
        placeholder={open && cur ? `${cur.name} (${cur.code})` : placeholder}
        onFocus={(e) => { show(); e.target.select?.() }}
        onChange={(e) => { setQ(e.target.value); if (!open) show() }}
        onBlur={() => setTimeout(() => { setOpen(false); setQ('') }, 150)}
        onKeyDown={key}
      />
      {open && pos && (
        <div style={{ position: 'fixed', zIndex: 9999, background: '#fff', border: '1px solid #cfd5e6', borderRadius: 8, boxShadow: '0 8px 24px #0003', overflowY: 'auto', ...pos }}>
          {list.map((p, i) => (
            <div key={p.id} onMouseDown={(e) => { e.preventDefault(); pick(p) }} onMouseEnter={() => setHi(i)}
              style={{ padding: '7px 10px', cursor: 'pointer', fontSize: 14, background: i === hi ? '#eef1ff' : 'transparent', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span>{p.name}</span><span style={{ color: '#7b83a0', whiteSpace: 'nowrap' }}>{p.code} · Stock {p.stock}</span>
            </div>
          ))}
          {!list.length && <div style={{ padding: 10, color: '#7b83a0' }}>No matching product</div>}
        </div>
      )}
    </div>
  )
}
