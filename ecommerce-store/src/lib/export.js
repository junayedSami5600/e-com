// Excel (.xlsx) and PDF downloads for reports. Libraries load on demand so the app stays light.
export async function exportXLSX(fileName, sheets) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  sheets.forEach((s) => {
    const aoa = [[s.title || s.name], [s.sub || ''], [], s.cols, ...s.rows, ...(s.totals ? [s.totals] : [])]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = s.cols.map((c, i) => ({ wch: Math.min(42, Math.max(String(c).length, ...s.rows.slice(0, 300).map((r) => String(r[i] ?? '').length)) + 2) }))
    XLSX.utils.book_append_sheet(wb, ws, s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))
  })
  XLSX.writeFile(wb, fileName)
}

// Renders an element to a multi-page A4 PDF (as images, so Bangla text always looks right).
// Page breaks are placed between table rows, never through the middle of a line.
export async function exportPDF(el, fileName) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
  const scale = 2
  const top = el.getBoundingClientRect().top
  const cuts = [...el.querySelectorAll('tr, .metrics, h3, .rp-head, .rp-grid > *')]
    .map((n) => Math.round((n.getBoundingClientRect().bottom - top) * scale))
    .sort((a, b) => a - b)
  const canvas = await html2canvas(el, { scale, backgroundColor: '#ffffff', useCORS: true, windowWidth: Math.max(1000, el.scrollWidth) })
  const pdf = new jsPDF('p', 'mm', 'a4')
  const m = 8, iw = 210 - 2 * m, pageH = 297 - 2 * m
  const perPage = Math.floor((pageH * canvas.width) / iw)
  const ratio = canvas.width / (el.scrollWidth * scale) // canvas px per measured px (≈1)
  let y = 0, page = 0
  while (y < canvas.height - 2) {
    let end = Math.min(y + perPage, canvas.height)
    if (end < canvas.height) {
      const ok = cuts.map((c) => c * ratio).filter((c) => c > y + perPage * 0.5 && c <= end)
      if (ok.length) end = Math.round(ok[ok.length - 1])
    }
    const c = document.createElement('canvas')
    c.width = canvas.width
    c.height = end - y
    c.getContext('2d').drawImage(canvas, 0, y, c.width, c.height, 0, 0, c.width, c.height)
    if (page++) pdf.addPage()
    pdf.addImage(c.toDataURL('image/jpeg', 0.93), 'JPEG', m, m, iw, (c.height * iw) / c.width)
    y = end
  }
  pdf.save(fileName)
}
