import { useMemo, useState } from 'react'
import { useStore } from '../../lib/store'
import { fmtDate, fmtDateTime, REPORT_RANGES, rangeBounds, dayKey } from '../../lib/format'
import { exportPDF } from '../../lib/export'

export const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0)
// 'YYYY-MM-DD' strings (date inputs, expenses) are local dates; everything else is an ISO timestamp
export const dt = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x)) ? new Date(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)) : new Date(x))
export const before = (x, b) => !!b && dt(x) < b[0]
export const within = (x, b) => !b || (dt(x) >= b[0] && dt(x) < b[1])

export function usePeriod(initial = 'This Month') {
  const [period, setPeriod] = useState(initial)
  const [from, setFrom] = useState(dayKey(new Date(Date.now() - 29 * 864e5)))
  const [to, setTo] = useState(dayKey(new Date()))
  const bounds = useMemo(() => {
    if (period === 'Custom') {
      if (!from || !to) return [new Date(0), new Date(0)]
      const a = dt(from), b = dt(to)
      return [a, new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1)]
    }
    return rangeBounds(period)
  }, [period, from, to])
  const label = period === 'Custom' ? 'Custom dates' : REPORT_RANGES.find(([k]) => k === period)[1]
  const periodText = bounds ? `${fmtDate(bounds[0])} — ${fmtDate(new Date(bounds[1].getTime() - 1))}` : 'From the beginning to today'
  return { period, setPeriod, from, setFrom, to, setTo, bounds, label, periodText }
}

export function PeriodBar({ p }) {
  return (
    <>
      <div className="range no-print" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
        {REPORT_RANGES.map(([k, l]) => <button key={k} className={p.period === k ? 'selected' : ''} onClick={() => p.setPeriod(k)}>{l}</button>)}
      </div>
      {p.period === 'Custom' && (
        <div className="toolbar no-print" style={{ padding: '0 0 10px', gap: 6 }}>
          <span style={{ fontSize: 12 }}>Start</span><input type="date" className="cell" style={{ width: 150 }} value={p.from} max={p.to} onChange={(e) => p.setFrom(e.target.value)} />
          <span style={{ fontSize: 12 }}>End</span><input type="date" className="cell" style={{ width: 150 }} value={p.to} min={p.from} onChange={(e) => p.setTo(e.target.value)} />
        </div>
      )}
    </>
  )
}

// Excel / PDF / Print buttons. `onExcel` builds the workbook, `targetRef` is the element rendered to PDF.
export function ExportBar({ onExcel, targetRef, fileBase }) {
  const { notify } = useStore()
  const [busy, setBusy] = useState('')
  const run = async (k, fn) => {
    setBusy(k)
    try { await fn() } catch (e) { console.error(e); notify('Could not create the file', 'error') }
    setBusy('')
  }
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button className="btn secondary" disabled={!!busy} onClick={() => run('x', onExcel)}>{busy === 'x' ? '…' : '📗 Excel'}</button>
      <button className="btn secondary" disabled={!!busy} onClick={() => run('p', () => exportPDF(targetRef.current, fileBase + '.pdf'))}>{busy === 'p' ? '…' : '📄 PDF'}</button>
      <button className="btn" onClick={() => window.print()}>🖨 Print</button>
    </div>
  )
}

export function ReportHead({ title, sub }) {
  const { db } = useStore()
  return (
    <div className="rp-head">
      <img src="logo.svg" alt="" />
      <div><h1>{db.settings.shopName}</h1><div>{db.settings.address}{db.settings.phone ? ` · Phone: ${db.settings.phone}` : ''}</div></div>
      <div className="rp-title"><b>{title}</b><span>{sub}</span><small>Prepared: {fmtDateTime(new Date().toISOString())}</small></div>
    </div>
  )
}
