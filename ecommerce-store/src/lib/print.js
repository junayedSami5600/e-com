// Thermal (POS) printing: only #print-root is printed, the rest of the page is hidden by CSS.
export function printThermal() {
  const style = document.createElement('style')
  style.id = 'thermal-page'
  style.textContent = '@page{margin:0}'
  document.head.appendChild(style)
  document.body.classList.add('print-thermal')
  const done = () => {
    document.body.classList.remove('print-thermal')
    style.remove()
    window.removeEventListener('afterprint', done)
  }
  window.addEventListener('afterprint', done)
  window.print()
}

// Barcode stickers: `roll` = one label per page on a label printer (page = label size), `a4` = grid on a sheet.
export function printLabels({ w, h, mode }) {
  const style = document.createElement('style')
  style.id = 'label-page'
  style.textContent = mode === 'a4' ? '@page{size:A4;margin:8mm}' : `@page{size:${w}mm ${h}mm;margin:0}`
  document.head.appendChild(style)
  document.body.classList.add('print-thermal', mode === 'a4' ? 'print-labels-a4' : 'print-labels-roll')
  const done = () => {
    document.body.classList.remove('print-thermal', 'print-labels-a4', 'print-labels-roll')
    style.remove()
    window.removeEventListener('afterprint', done)
  }
  window.addEventListener('afterprint', done)
  window.print()
}
