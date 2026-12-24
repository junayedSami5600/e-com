// Pure business logic — runs both in the browser (admin panel) and on the server (orders, public data).
// No React, no DOM access in here.
import { nowISO } from './format.js'

export const uid = () =>
  (globalThis.crypto && globalThis.crypto.randomUUID && globalThis.crypto.randomUUID()) ||
  Math.random().toString(36).slice(2) + Date.now().toString(36)

export const COLLECTIONS = [
  'products', 'categories', 'brands', 'units', 'banners', 'coupons',
  'sales', 'purchases', 'returns', 'damages', 'expenses', 'expenseCats',
  'customers', 'suppliers', 'orders', 'payments',
]

export const defaultPaymentMethods = () => [
  { id: 'cod', label: 'Cash on delivery', enabled: true, number: '', note: 'Pay when you receive the product', needsTrx: false },
  { id: 'bKash', label: 'bKash', enabled: true, number: '', note: 'Send Money then enter the TrxID', needsTrx: true },
  { id: 'Nagad', label: 'Nagad', enabled: true, number: '', note: 'Send Money then enter the TrxID', needsTrx: true },
]
export const defaultDeliveryZones = () => [
  { id: 'z-local', name: 'City and nearby', charge: 40, active: true },
  { id: 'z-district', name: 'Other district areas', charge: 80, active: true },
  { id: 'z-country', name: 'Nationwide (courier)', charge: 130, active: true },
]

export const defaultSettings = {
  shopName: 'My Store',
  currency: '৳',
  brandColor: '#0f766e',
  accentColor: '#f97316',
  tagline: '',
  address: '',
  phone: '',
  whatsapp: '',
  email: '',
  facebook: '',
  announcement: '',
  freeDeliveryOver: 2000,
  lowStock: 5,
  openingFund: 0, // starting capital of the business (admin only, never sent to customers)
  openingFundDate: '',
  openingFundBy: '', // who put the money in
  openingFundNote: '', // why / description
  receiptWidth: '76',
  receiptFooter: '',
  receiptLogo: true,
  autoPrint: false, receiptQR: true,
  barcodeSize: '38x25', barcodeW: 50, barcodeH: 30, barcodePaper: 'roll', barcodeOffX: 0, barcodeOffY: 0,
  barcodeShowShop: true, barcodeShowName: true, barcodeShowPrice: true, barcodeShowCode: true,
  scanBeep: true, adminTheme: 'lagoon',
  aboutText: '',
  deliveryZones: defaultDeliveryZones(),
  paymentMethods: defaultPaymentMethods(),
}

// Settings that visitors are allowed to see (whitelist — nothing secret can leak by accident)
export const PUBLIC_SETTINGS = [
  'shopName', 'currency', 'brandColor', 'accentColor', 'tagline', 'address', 'phone', 'whatsapp', 'email', 'facebook', 'announcement',
  'freeDeliveryOver', 'lowStock', 'aboutText',
]

export function seed() {
  const cats = [], products = [], banners = []
  return {
    settings: { ...defaultSettings, deliveryZones: defaultDeliveryZones(), paymentMethods: defaultPaymentMethods() },
    products, categories: cats, banners,
    brands: [],
    units: ['pcs', 'set', 'box', 'kg', 'liter', 'pair', 'dozen'].map((n) => ({ id: 'u-' + n, name: n })),
    coupons: [],
    expenseCats: ['Shop rent', 'Electricity bill', 'Staff salary', 'Transport', 'Marketing', 'Other'].map((n, i) => ({ id: 'ec' + i, name: n })),
    sales: [], purchases: [], returns: [], damages: [], expenses: [], customers: [], suppliers: [], orders: [], payments: [],
  }
}

export function withDefaults(d) {
  const s = seed()
  const st = { ...defaultSettings, ...(d.settings || {}) }
  // legacy fields from the browser-only version
  const legacy = { bkash: st.bkash, nagad: st.nagad }
  ;['adminUser', 'adminPass', 'bkash', 'nagad', 'deliveryCharge'].forEach((k) => delete st[k])
  if (!Array.isArray(st.deliveryZones) || !st.deliveryZones.length) st.deliveryZones = defaultDeliveryZones()
  if (!Array.isArray(st.paymentMethods) || !st.paymentMethods.length) {
    st.paymentMethods = defaultPaymentMethods()
    if (legacy.bkash) st.paymentMethods.find((m) => m.id === 'bKash').number = legacy.bkash
    if (legacy.nagad) st.paymentMethods.find((m) => m.id === 'Nagad').number = legacy.nagad
  }
  const out = { settings: st }
  COLLECTIONS.forEach((k) => (out[k] = Array.isArray(d[k]) ? d[k] : []))
  if (!out.units.length) out.units = s.units
  if (!out.expenseCats.length) out.expenseCats = s.expenseCats
  return out
}

// Converts the old single-file inventory backup (v2) into the new format
export function normalizeBackup(d) {
  if (!d || typeof d !== 'object' || !d.products || !d.sales) throw new Error('invalid')
  const out = withDefaults(d)
  const isOld = d.products[0] && (typeof d.products[0].category === 'string' || !('categoryId' in d.products[0]))
  if (isOld) {
    const catMap = new Map(out.categories.map((c) => [c.name, c.id]))
    out.products = d.products.map((p) => {
      let cid = ''
      if (p.category) {
        if (!catMap.has(p.category)) {
          const c = { id: uid(), name: p.category, icon: '📦', image: '', active: true }
          out.categories.push(c)
          catMap.set(p.category, c.id)
        }
        cid = catMap.get(p.category)
      }
      return {
        id: p.id || uid(), code: p.code || '', barcode: '', name: p.name, categoryId: cid, brandId: '',
        unit: p.unit || 'pcs', cost: +p.cost || 0, price: +p.price || 0, oldPrice: 0, stock: +p.stock || 0,
        description: '', images: [], featured: false, active: true, createdAt: nowISO(),
      }
    })
    out.sales = d.sales.map((s) => ({
      id: s.id || uid(), invoice: s.invoice, date: s.date, customerId: null, customer: s.customer || '',
      method: s.method === 'Mobile Banking' ? 'bKash' : s.method || 'Cash',
      items: s.items || [], subtotal: s.total, discount: 0, delivery: 0, total: s.total,
      paid: (s.total || 0) - (s.due || 0), due: s.due || 0, source: 'pos', note: '',
    }))
    out.customers = (d.customers || []).map((c) => ({ id: c.id || uid(), name: c.name, phone: c.phone || '', address: c.address || '', openingDue: +c.due || 0 }))
    out.suppliers = (d.suppliers || []).map((c) => ({ id: c.id || uid(), name: c.name, phone: c.phone || '', address: c.address || '', openingDue: +c.due || 0 }))
    out.purchases = (d.purchases || []).map((p) => ({
      id: p.id || uid(), date: p.date, supplierId: '', supplier: p.supplier || '', items: [], itemsCount: p.items || 0,
      total: p.total, paid: p.paid, due: p.due, method: 'Cash', note: '',
    }))
    out.expenses = (d.expenses || []).map((e) => ({ id: e.id || uid(), date: e.date, category: e.category, details: e.details, amount: e.amount, method: 'Cash' }))
  }
  return out
}

// What visitors may see: no costs, no sales / customers / suppliers / orders, no secrets.
export function buildPublicData(db) {
  const settings = {}
  PUBLIC_SETTINGS.forEach((k) => (settings[k] = db.settings[k]))
  settings.deliveryZones = (db.settings.deliveryZones || []).filter((z) => z.active !== false)
  settings.paymentMethods = (db.settings.paymentMethods || []).filter((m) => m.enabled)
  return {
    products: db.products.filter((p) => p.active !== false).map(({ cost, barcode, demo, ...p }) => p),
    categories: db.categories.filter((c) => c.active !== false).map(({ demo, ...c }) => c),
    brands: db.brands,
    banners: db.banners.filter((b) => b.active !== false).map(({ demo, ...b }) => b),
    settings,
  }
}

/* ======================= helpers ======================= */

export const nextNo = (list, field, prefix, pad = 5, start = 0) => {
  let max = start
  list.forEach((x) => {
    const m = String(x[field] || '').match(/(\d+)$/)
    if (m) max = Math.max(max, +m[1])
  })
  return prefix + String(max + 1).padStart(pad, '0')
}

export const saleProfit = (s) => (s.items || []).reduce((a, i) => a + (i.price - (i.cost || 0)) * i.qty, 0) - (s.discount || 0)
export const returnProfitImpact = (r) => -(r.amount || 0) + (r.restock ? (r.cost || 0) * r.qty : 0)
export const customerDue = (d, c) => (c.openingDue || 0) + d.sales.filter((s) => s.customerId === c.id).reduce((a, s) => a + (s.due || 0), 0)
export const supplierDue = (d, c) => (c.openingDue || 0) + d.purchases.filter((s) => s.supplierId === c.id).reduce((a, s) => a + (s.due || 0), 0)

export function recordSale(d, { items, customerId, customerName = '', method = 'Cash', discount = 0, delivery = 0, paid, source = 'pos', skipStock = false, note = '' }) {
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)
  const total = Math.max(0, subtotal - discount + delivery)
  const pd = method === 'Due' ? 0 : paid == null || paid === '' ? total : Math.min(Math.max(+paid, 0), total)
  const due = +(total - pd).toFixed(2)
  if (!skipStock) items.forEach((i) => { const p = d.products.find((x) => x.id === i.id); if (p) p.stock -= i.qty })
  let cid = customerId || null
  let cname = customerName
  if (cid) cname = (d.customers.find((c) => c.id === cid) || {}).name || cname
  else if (cname) {
    let c = d.customers.find((x) => x.name.toLowerCase() === cname.toLowerCase())
    if (!c) { c = { id: uid(), name: cname, phone: '', address: '', openingDue: 0, createdAt: nowISO() }; d.customers.push(c) }
    cid = c.id
  }
  const sale = {
    id: uid(), invoice: nextNo(d.sales, 'invoice', 'SG-'), date: nowISO(), customerId: cid, customer: cname, method,
    items: items.map((i) => ({ id: i.id, name: i.name, price: i.price, cost: i.cost || 0, qty: i.qty })),
    subtotal, discount, delivery, total, paid: pd, paid0: pd, due, source, note,
  }
  d.sales.push(sale)
  return sale
}

export function deleteSale(d, id) {
  const s = d.sales.find((x) => x.id === id)
  if (!s) return
  if (!(s.source === 'online' && s.orderId)) s.items.forEach((i) => { const p = d.products.find((x) => x.id === i.id); if (p) p.stock += i.qty })
  d.sales = d.sales.filter((x) => x.id !== id)
}

// Edit an invoice: undo the old one (stock back) and record the new version in the same place
// (same id, invoice number, date and source). Later due-collections on it are kept.
export function updateSale(d, id, data) {
  const idx = d.sales.findIndex((x) => x.id === id)
  if (idx < 0) return { ok: false }
  const old = d.sales[idx]
  const stockless = old.source === 'online' && !!old.orderId // online stock was already taken when the order was placed
  if (!stockless) old.items.forEach((i) => { const p = d.products.find((x) => x.id === i.id); if (p) p.stock += i.qty })
  d.sales.splice(idx, 1)
  const neu = recordSale(d, { ...data, delivery: old.delivery || 0, source: old.source, skipStock: stockless })
  d.sales.pop()
  const extra = +((old.paid || 0) - (old.paid0 ?? old.paid ?? 0)).toFixed(2) // collected later via "Receive"
  if (extra > 0) { const t = Math.min(extra, neu.due); neu.paid = +(neu.paid + t).toFixed(2); neu.due = +(neu.due - t).toFixed(2) }
  Object.assign(neu, { id: old.id, invoice: old.invoice, date: old.date, orderId: old.orderId })
  if (!neu.orderId) delete neu.orderId
  d.sales.splice(idx, 0, neu)
  return { ok: true }
}

function payFifo(list, amount, ownerKey, ownerId) {
  let left = amount
  list.filter((x) => x[ownerKey] === ownerId && x.due > 0).sort((a, b) => new Date(a.date) - new Date(b.date)).forEach((x) => {
    const t = Math.min(left, x.due)
    x.due = +(x.due - t).toFixed(2)
    x.paid = +((x.paid || 0) + t).toFixed(2)
    left -= t
  })
  return left
}
export function collectCustomerDue(d, customerId, amount, method = 'Cash') {
  const c = d.customers.find((x) => x.id === customerId)
  if (!c) return
  const left = payFifo(d.sales, amount, 'customerId', customerId)
  if (left > 0) { const t = Math.min(left, c.openingDue || 0); c.openingDue = +((c.openingDue || 0) - t).toFixed(2) }
  d.payments.push({ id: uid(), date: nowISO(), type: 'in', party: c.name, partyId: c.id, amount, method, note: 'Due collection' })
}
export function collectSaleDue(d, saleId, amount, method = 'Cash') {
  const s = d.sales.find((x) => x.id === saleId)
  if (!s) return
  const t = Math.min(amount, s.due)
  s.due = +(s.due - t).toFixed(2)
  s.paid = +((s.paid || 0) + t).toFixed(2)
  d.payments.push({ id: uid(), date: nowISO(), type: 'in', party: s.customer || 'Walk-in', amount: t, method, note: 'Invoice ' + s.invoice })
}
export function paySupplierDue(d, supplierId, amount, method = 'Cash') {
  const c = d.suppliers.find((x) => x.id === supplierId)
  if (!c) return
  const left = payFifo(d.purchases, amount, 'supplierId', supplierId)
  if (left > 0) { const t = Math.min(left, c.openingDue || 0); c.openingDue = +((c.openingDue || 0) - t).toFixed(2) }
  d.payments.push({ id: uid(), date: nowISO(), type: 'out', party: c.name, partyId: c.id, amount, method, note: 'Supplier payment' })
}

export function recordPurchase(d, { supplierId, supplierName, items, paid, method = 'Cash', note = '' }) {
  const total = items.reduce((s, i) => s + i.cost * i.qty, 0)
  const pd = Math.min(Math.max(+paid || 0, 0), total)
  const sid = supplierId || ''
  let sname = supplierName || ''
  if (sid) sname = (d.suppliers.find((x) => x.id === sid) || {}).name || sname
  items.forEach((i) => {
    const p = d.products.find((x) => x.id === i.id)
    if (p) { p.stock += i.qty; if (i.cost > 0) p.cost = i.cost }
  })
  d.purchases.push({
    id: uid(), date: nowISO(), supplierId: sid, supplier: sname, items: items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, cost: i.cost })),
    itemsCount: items.reduce((s, i) => s + i.qty, 0), total, paid: pd, paid0: pd, due: +(total - pd).toFixed(2), method, note,
  })
}

/* ---------- percent helper, supplier ledger, cash book ---------- */
// discount as a percentage of the subtotal (e.g. 5 or 7.5), 0 when there is none
export const discPct = (subtotal, discount) => (subtotal > 0 && discount > 0 ? Math.round((discount / subtotal) * 1000) / 10 : 0)

// payments made to a supplier (new ones carry partyId; old ones are matched by name)
export const supplierPayments = (d, sup) =>
  d.payments.filter((p) => p.type === 'out' && (p.partyId ? p.partyId === sup.id : p.note === 'Supplier payment' && p.party === sup.name))

// Full statement of one supplier: purchases (what we owe) against payments (what we paid).
// opening = the old due the supplier had before the first purchase recorded here.
export function supplierLedger(d, sup) {
  const purchases = d.purchases.filter((p) => p.supplierId === sup.id)
  const pays = supplierPayments(d, sup)
  const due = supplierDue(d, sup)
  const owed = purchases.reduce((s, p) => s + p.total, 0)
  const paidNow = purchases.reduce((s, p) => s + (p.paid0 ?? p.paid ?? 0), 0)
  const paidLater = pays.reduce((s, p) => s + p.amount, 0)
  const opening = +(due - (owed - paidNow - paidLater)).toFixed(2)
  const events = [
    ...purchases.map((p) => ({ date: p.date, kind: 'purchase', text: `Purchase — ${p.itemsCount || 0} pcs`, debit: p.total, credit: p.paid0 ?? p.paid ?? 0, method: p.method || 'Cash' })),
    ...pays.map((p) => ({ date: p.date, kind: 'payment', text: 'Due payment', debit: 0, credit: p.amount, method: p.method })),
  ].sort((a, b) => new Date(a.date) - new Date(b.date))
  let bal = opening
  events.forEach((e) => { bal = +(bal + e.debit - e.credit).toFixed(2); e.balance = bal })
  return { opening, owed, paid: paidNow + paidLater, due, events }
}

// ways of paying out; 'Capital' = paid from the starting capital / fund
export const OUT_METHODS = ['Cash', 'bKash', 'Nagad', 'Bank']

// Business fund: starting capital, then every purchase/expense takes money out and every sale brings it back
export function fundSummary(d) {
  const all = cashEntries(d)
  const sumOf = (f) => all.filter(f).reduce((s, x) => s + x.amount, 0)
  const cashIn = sumOf((x) => x.type === 'in'), cashOut = sumOf((x) => x.type === 'out')
  return {
    // capital left = starting capital minus everything paid with the "Capital" method
    opening: +(d.settings.openingFund || 0), capitalLeft: sumOf((x) => x.method === 'Capital' && x.type === 'in') - sumOf((x) => x.method === 'Capital' && x.type === 'out'), capitalUsed: sumOf((x) => x.method === 'Capital' && x.type === 'out'), cashIn, cashOut, balance: cashIn - cashOut,
    bought: sumOf((x) => x.cat === 'Purchase'), sold: sumOf((x) => x.cat === 'Sale'), spent: sumOf((x) => x.cat === 'Expense'),
  }
}

// Every cash movement of the shop as one list (in = money received, out = money paid)
export function cashEntries(d) {
  const e = []
  if ((d.settings.openingFund || 0) > 0) e.push({ date: d.settings.openingFundDate || '2000-01-01T00:00:00.000Z', method: 'Capital', type: 'in', amount: +d.settings.openingFund, text: '💰 Opening fund / capital' + (d.settings.openingFundBy ? ' — ' + d.settings.openingFundBy : '') + (d.settings.openingFundNote ? ' (' + d.settings.openingFundNote + ')' : ''), cat: 'Capital (fund)', src: 'fund', id: 'fund' })
  d.sales.forEach((s) => { const a = s.paid0 ?? s.paid; if (a > 0) e.push({ date: s.date, method: s.method === 'Due' ? 'Cash' : s.method, type: 'in', amount: a, text: `Sale ${s.invoice}${s.customer ? ' — ' + s.customer : ''}`, cat: 'Sale', src: 'sale', id: s.id }) })
  d.payments.forEach((p) => e.push(p.manual
    ? { date: p.date, method: p.method, type: p.type, amount: p.amount, text: p.party + (p.note ? ' (' + p.note + ')' : ''), cat: p.cat || (p.type === 'in' ? 'Other income' : 'Other expense'), src: 'payment', id: p.id, manual: true }
    : { date: p.date, method: p.method, type: p.type, amount: p.amount, text: `${p.type === 'in' ? 'Due collection' : 'Payment'} — ${p.party}${p.note && p.note !== 'Due collection' && p.note !== 'Supplier payment' ? ' (' + p.note + ')' : ''}`, cat: p.type === 'in' ? 'Due collection' : p.note === 'Supplier payment' ? 'Supplier payment' : 'Other payment', src: 'payment', id: p.id }))
  d.purchases.forEach((p) => { const a = p.paid0 ?? p.paid; if (a > 0) e.push({ date: p.date, method: p.method || 'Cash', type: 'out', amount: a, text: `Purchase — ${p.supplier || '-'}`, cat: 'Purchase', src: 'purchase', id: p.id }) })
  d.expenses.forEach((x) => e.push({ date: x.date, method: x.method || 'Cash', type: 'out', amount: x.amount, text: `Expense — ${x.category}${x.details ? ' (' + x.details + ')' : ''}`, cat: 'Expense', src: 'expense', id: x.id }))
  d.returns.forEach((r) => e.push({ date: r.date, method: 'Cash', type: 'out', amount: r.amount, text: 'Return / refund', cat: 'Return', src: 'return', id: r.id }))
  return e.filter((x) => x.amount > 0).sort((a, b) => new Date(a.date) - new Date(b.date))
}

// Undo a purchase: take the stock back and settle supplier credit for any later due payments.
// Returns how many products had less stock than the purchase added (some were already sold).
export function revertPurchase(d, pur) {
  let short = 0
  ;(pur.items || []).forEach((i) => {
    const p = d.products.find((x) => x.id === i.id)
    if (!p) return
    if (p.stock < i.qty) short++
    p.stock = Math.max(0, p.stock - i.qty)
  })
  const extra = +((pur.paid || 0) - (pur.paid0 ?? pur.paid ?? 0)).toFixed(2)
  const sup = pur.supplierId && d.suppliers.find((x) => x.id === pur.supplierId)
  if (extra > 0 && sup) sup.openingDue = +((sup.openingDue || 0) - extra).toFixed(2)
  d.purchases = d.purchases.filter((x) => x.id !== pur.id)
  return short
}

export function deletePurchase(d, id) {
  const pur = d.purchases.find((x) => x.id === id)
  return pur ? revertPurchase(d, pur) : 0
}

// Edit = undo the old purchase, record the new one in the same place (same id and date).
export function updatePurchase(d, id, data) {
  const idx = d.purchases.findIndex((x) => x.id === id)
  if (idx < 0) return 0
  const old = d.purchases[idx]
  const short = revertPurchase(d, old)
  recordPurchase(d, data)
  const neu = d.purchases.pop()
  neu.id = old.id
  neu.date = old.date
  d.purchases.splice(Math.min(idx, d.purchases.length), 0, neu)
  return short
}

export function couponDiscount(d, code, subtotal) {
  const c = d.coupons.find((x) => x.active && x.code.toLowerCase() === String(code || '').trim().toLowerCase())
  if (!c) return { ok: false, msg: 'Invalid coupon code', discount: 0 }
  if (c.expires && new Date(c.expires) < new Date(new Date().toDateString())) return { ok: false, msg: 'Coupon has expired', discount: 0 }
  if (subtotal < (c.minOrder || 0)) return { ok: false, msg: `Minimum order for this coupon is ${c.minOrder}`, discount: 0 }
  let disc = c.type === 'percent' ? (subtotal * c.value) / 100 : c.value
  if (c.type === 'percent' && c.maxDiscount) disc = Math.min(disc, c.maxDiscount)
  return { ok: true, discount: Math.round(Math.min(disc, subtotal)), code: c.code, msg: 'Coupon applied' }
}

/* ---------- delivery & payment (configured by the admin) ---------- */
export const activeZones = (settings) => (settings.deliveryZones || []).filter((z) => z.active !== false)
export const activePayments = (settings) => (settings.paymentMethods || []).filter((m) => m.enabled)
export const payLabel = (settings, id) => (settings.paymentMethods || []).find((m) => m.id === id)?.label || id

// returns null when the zone does not exist / is switched off
export function deliveryFor(settings, subtotal, zoneId) {
  const z = activeZones(settings).find((x) => x.id === zoneId)
  if (!z) return null
  const free = +settings.freeDeliveryOver || 0
  return free > 0 && subtotal >= free ? 0 : Math.max(0, +z.charge || 0)
}

const cleanStr = (v, max) => String(v ?? '').trim().slice(0, max)

export function placeOrder(d, { customer, userId, items, couponCode, zoneId, payMethod, trxId, note }) {
  const lines = []
  const seen = new Set()
  for (const it of items || []) {
    const qty = Math.floor(+it.qty)
    if (!(qty > 0) || qty > 999 || seen.has(it.id)) return { ok: false, msg: 'There is a problem with your cart, please try again' }
    seen.add(it.id)
    const p = d.products.find((x) => x.id === it.id && x.active !== false)
    if (!p) return { ok: false, msg: 'A product is no longer available, please update your cart' }
    if (p.stock < qty) return { ok: false, msg: `"${p.name}" has only ${p.stock}in stock` }
    lines.push({ id: p.id, name: p.name, price: p.price, cost: p.cost || 0, qty })
  }
  if (!lines.length) return { ok: false, msg: 'Cart is empty' }
  const pm = activePayments(d.settings).find((m) => m.id === payMethod)
  if (!pm) return { ok: false, msg: 'This payment method is not available now' }
  const trx = cleanStr(trxId, 40)
  if (pm.needsTrx && trx.length < 6) return { ok: false, msg: 'Enter the payment TrxID' }
  const subtotal = lines.reduce((s, i) => s + i.price * i.qty, 0)
  let discount = 0, coupon = ''
  if (couponCode) {
    const r = couponDiscount(d, couponCode, subtotal)
    if (r.ok) { discount = r.discount; coupon = r.code }
  }
  const delivery = deliveryFor(d.settings, subtotal - discount, zoneId)
  if (delivery === null) return { ok: false, msg: 'Select a delivery area' }
  const zone = activeZones(d.settings).find((z) => z.id === zoneId)
  const total = subtotal - discount + delivery
  const cust = { name: cleanStr(customer.name, 80), phone: cleanStr(customer.phone, 20), address: cleanStr(customer.address, 300) }
  let c = cust.phone && d.customers.find((x) => x.phone === cust.phone)
  if (!c) { c = { id: uid(), name: cust.name, phone: cust.phone, address: cust.address, openingDue: 0, createdAt: nowISO() }; d.customers.push(c) }
  const order = {
    id: uid(), no: nextNo(d.orders, 'no', 'SO-', 4, 1000), createdAt: nowISO(), status: 'pending', customerId: c.id, userId: userId || null,
    customer: cust, items: lines, subtotal, discount, coupon, zoneId, zoneName: zone.name, delivery, total,
    payMethod, payLabel: pm.label, trxId: trx, note: cleanStr(note, 300),
    stockDeducted: false, saleId: null, history: [{ status: 'pending', at: nowISO() }],
  }
  d.orders.push(order)
  return { ok: true, order }
}

export const ORDER_FLOW = ['pending', 'confirmed', 'shipped', 'delivered']
export function setOrderStatus(d, id, status) {
  const o = d.orders.find((x) => x.id === id)
  if (!o) return { ok: false, msg: 'Order not found' }
  if (o.status === status) return { ok: true }
  if (['delivered', 'cancelled'].includes(o.status)) return { ok: false, msg: 'This order’s status can no longer be changed' }
  const needStock = ['confirmed', 'shipped', 'delivered'].includes(status)
  if (needStock && !o.stockDeducted) {
    for (const it of o.items) {
      const p = d.products.find((x) => x.id === it.id)
      if (p && p.stock < it.qty) return { ok: false, msg: `"${it.name}" is low on stock (available ${p.stock})` }
    }
    o.items.forEach((it) => { const p = d.products.find((x) => x.id === it.id); if (p) p.stock -= it.qty })
    o.stockDeducted = true
  }
  if (status === 'cancelled' && o.stockDeducted) {
    o.items.forEach((it) => { const p = d.products.find((x) => x.id === it.id); if (p) p.stock += it.qty })
    o.stockDeducted = false
  }
  if (status === 'delivered' && !o.saleId) {
    const s = recordSale(d, {
      items: o.items, customerId: o.customerId, customerName: o.customer.name, method: o.payMethod === 'cod' ? 'Cash' : (o.payLabel || o.payMethod),
      discount: o.discount, delivery: o.delivery, paid: o.total, source: 'online', skipStock: true, note: 'Online order ' + o.no,
    })
    s.orderId = o.id
    o.saleId = s.id
  }
  o.status = status
  o.history.push({ status, at: nowISO() })
  return { ok: true }
}

// Admin changes the delivery charge of one order (before it is shipped)
export function setOrderDelivery(d, id, delivery) {
  const o = d.orders.find((x) => x.id === id)
  if (!o) return { ok: false, msg: 'Order not found' }
  if (!['pending', 'confirmed'].includes(o.status)) return { ok: false, msg: 'The delivery charge for this order can no longer be changed' }
  const v = Math.max(0, +delivery || 0)
  o.delivery = v
  o.total = Math.max(0, o.subtotal - (o.discount || 0) + v)
  return { ok: true }
}

// Customer cancels their own order — only while it is still pending (stock is not reserved yet)
export function customerCancel(d, no, userId) {
  const o = d.orders.find((x) => x.no === no && x.userId === userId)
  if (!o) return { ok: false, msg: 'Order not found' }
  if (o.status !== 'pending') return { ok: false, msg: 'Order is already confirmed, call us to cancel' }
  return setOrderStatus(d, o.id, 'cancelled')
}

export function addReturn(d, { productId, qty, amount, reason, restock, invoice }) {
  const p = d.products.find((x) => x.id === productId)
  if (!p) return
  if (restock) p.stock += qty
  d.returns.push({ id: uid(), date: nowISO(), productId, name: p.name, qty, amount, cost: p.cost || 0, restock, reason, invoice })
}
export function addDamage(d, { productId, qty, reason }) {
  const p = d.products.find((x) => x.id === productId)
  if (!p) return
  p.stock -= qty
  d.damages.push({ id: uid(), date: nowISO(), productId, name: p.name, qty, cost: p.cost || 0, reason })
}

// Why "total purchase − total sales" is not the stock value: stock is valued at cost, sales are at selling price.
// This rebuilds the expected stock of every product from the records (purchases, sales, damages, returns,
// confirmed-but-undelivered online orders) and shows where the real stock differs.
export function stockReconcile(d) {
  const m = {}
  const row = (id, name) => (m[id] = m[id] || { id, name, bought: 0, sold: 0, held: 0, damaged: 0, returned: 0 })
  d.products.forEach((p) => row(p.id, p.name))
  d.purchases.forEach((pu) => pu.items.forEach((i) => { row(i.id, i.name).bought += i.qty }))
  d.sales.forEach((s) => s.items.forEach((i) => { row(i.id, i.name).sold += i.qty }))
  d.orders.filter((o) => o.stockDeducted && !o.saleId).forEach((o) => o.items.forEach((i) => { row(i.id, i.name).held += i.qty }))
  d.damages.forEach((x) => { row(x.productId, x.name).damaged += x.qty })
  d.returns.filter((x) => x.restock).forEach((x) => { row(x.productId, x.name).returned += x.qty })
  const rows = Object.values(m).map((r) => {
    const p = d.products.find((x) => x.id === r.id)
    const cost = p ? p.cost || 0 : 0
    const expected = r.bought - r.sold - r.held - r.damaged + r.returned
    const actual = p ? p.stock : 0
    return { ...r, deleted: !p, cost, expected, actual, diff: actual - expected }
  })
  const cogs = d.sales.reduce((s, x) => s + x.items.reduce((a, i) => a + i.qty * (i.cost || 0), 0), 0)
  const held = rows.reduce((s, r) => s + r.held * r.cost, 0)
  const damage = d.damages.reduce((s, x) => s + x.qty * (x.cost || 0), 0)
  const back = d.returns.filter((x) => x.restock).reduce((s, x) => s + x.qty * (x.cost || 0), 0)
  const bought = d.purchases.reduce((s, p) => s + p.total, 0)
  const actualValue = d.products.reduce((s, p) => s + p.stock * (p.cost || 0), 0)
  const expectedValue = bought - cogs - held - damage + back
  const qtyDiffValue = rows.reduce((s, r) => s + r.diff * r.cost, 0)
  return {
    rows: rows.filter((r) => r.diff !== 0).sort((a, b) => Math.abs(b.diff * b.cost) - Math.abs(a.diff * a.cost)),
    bought, cogs, held, damage, back, expectedValue, actualValue,
    diff: actualValue - expectedValue, qtyDiffValue, costDiff: actualValue - expectedValue - qtyDiffValue,
    salesAmount: d.sales.reduce((s, x) => s + x.total, 0),
  }
}

// Merge changes that arrived on the server while the admin was editing an older copy.
// `server` = newer copy, `incoming` = the admin's copy (returned, mutated). New orders / customers are kept.
export function mergeStale(server, incoming, baseAt) {
  const out = incoming
  server.orders.forEach((so) => {
    const mine = out.orders.find((o) => o.id === so.id)
    if (!mine) { out.orders.push(so); return }
    if ((so.history?.length || 0) > (mine.history?.length || 0)) out.orders[out.orders.indexOf(mine)] = so // e.g. customer cancelled
  })
  const cIds = new Set(out.customers.map((c) => c.id))
  server.customers.forEach((c) => { if (!cIds.has(c.id) && c.createdAt && c.createdAt > baseAt) out.customers.push(c) })
  return out
}
