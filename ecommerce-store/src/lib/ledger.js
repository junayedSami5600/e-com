// Double-entry books. The journal is *derived* from the shop's records (sales, purchases, expenses, payments,
// returns, damages, orders) every time, so it can never drift from the real data: every entry has equal debit
// and credit, receivables / payables / stock always equal the real figures, and the balance sheet always balances.
import { customerDue, supplierDue } from './logic.js'

const r2 = (n) => Math.round((+n || 0) * 100) / 100
const toISO = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x)) ? new Date(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)).toISOString() : new Date(x).toISOString())

export const MANUAL_KINDS = {
  owner_in: { label: 'Owner deposit / capital added', type: 'in' },
  income: { label: 'Other income', type: 'in' },
  owner_out: { label: 'Owner withdrawal', type: 'out' },
  expense: { label: 'Other expense', type: 'out' },
}
// old manual entries had no kind: guess it from the words used
export const kindOf = (p) => p.kind || (/Deposit|Capital|capital/i.test(p.party + ' ' + (p.cat || '')) ? (p.type === 'in' ? 'owner_in' : 'owner_out') : /Withdrawal|drawing/i.test(p.party + ' ' + (p.cat || '')) ? 'owner_out' : p.type === 'in' ? 'income' : 'expense')

const FIXED = {
  recv: ['Receivable from customers (due)', 'asset'], inv: ['Stock / inventory', 'asset'], transit: ['Goods in transit (online orders)', 'asset'],
  pay: ['Payable to suppliers (due)', 'liability'],
  cap: ['Owner’s capital', 'equity'], drw: ['Owner withdrawal', 'equity'], adj: ['Opening due and stock adjustment', 'equity'],
  sales: ['Sales income', 'income'], deliv: ['Delivery charge income', 'income'], othinc: ['Other income', 'income'],
  disc: ['Sales discount', 'expense'], salesret: ['Sales returns', 'expense'], cogs: ['Cost of goods sold (COGS)', 'expense'], dmg: ['Damaged goods loss', 'expense'], othexp: ['Other expense', 'expense'],
}
export function acct(id) {
  if (FIXED[id]) return { id, name: FIXED[id][0], type: FIXED[id][1] }
  if (id.startsWith('m:')) { const m = id.slice(2); return { id, name: m === 'Capital' ? 'Capital fund' : m === 'Cash' ? 'Cash (Cash)' : m, type: 'asset', money: true } }
  if (id.startsWith('exp:')) return { id, name: 'Expense — ' + id.slice(4), type: 'expense', opex: true }
  return { id, name: id, type: 'asset' }
}
export const methodAcct = (m) => 'm:' + (m || 'Cash')
export const isDebitNormal = (t) => t === 'asset' || t === 'expense'
export const natural = (id, dr, cr) => (isDebitNormal(acct(id).type) ? dr - cr : cr - dr)

export function buildJournal(d) {
  const E = []
  const add = (date, ref, memo, lines, src) => {
    const ls = lines.map((l) => ({ a: l.a, dr: r2(l.dr), cr: r2(l.cr) })).filter((l) => l.dr || l.cr)
    if (ls.length) E.push({ date: toISO(date), ref, memo, lines: ls, src })
  }
  const costOf = (items) => r2(items.reduce((s, i) => s + (+i.qty || 0) * (+i.cost || 0), 0))

  if (+d.settings.openingFund > 0) add(d.settings.openingFundDate || '2000-01-01', 'Capital', 'Opening capital' + (d.settings.openingFundBy ? ' — ' + d.settings.openingFundBy : '') + (d.settings.openingFundNote ? ' (' + d.settings.openingFundNote + ')' : ''), [{ a: 'm:Capital', dr: d.settings.openingFund }, { a: 'cap', cr: d.settings.openingFund }], { kind: 'fund' })

  d.purchases.forEach((p) => {
    const paid = p.paid0 ?? p.paid ?? 0
    add(p.date, 'Purchase', `Purchase — ${p.supplier || '-'}`, [{ a: 'inv', dr: p.total }, { a: methodAcct(p.method), cr: paid }, { a: 'pay', cr: p.total - paid }], { kind: 'purchase', id: p.id })
  })
  d.sales.forEach((s) => {
    const paid = s.method === 'Due' ? 0 : s.paid0 ?? s.paid ?? 0
    const disc = (s.subtotal || 0) + (s.delivery || 0) - s.total
    add(s.date, s.invoice, `Sale — ${s.customer || 'Walk-in'}`, [
      { a: methodAcct(s.method), dr: paid }, { a: 'recv', dr: s.total - paid }, { a: 'disc', dr: disc },
      { a: 'sales', cr: s.subtotal }, { a: 'deliv', cr: s.delivery || 0 },
    ], { kind: 'sale', id: s.id })
    const c = costOf(s.items)
    add(s.date, s.invoice, 'Cost of goods sold', [{ a: 'cogs', dr: c }, { a: 'inv', cr: c }], { kind: 'sale', id: s.id })
  })
  d.payments.forEach((p) => {
    const m = methodAcct(p.method)
    if (p.manual) {
      const k = kindOf(p)
      const other = { owner_in: 'cap', income: 'othinc', owner_out: 'drw', expense: 'othexp' }[k]
      const memo = p.party + (p.note ? ` (${p.note})` : '')
      if (MANUAL_KINDS[k].type === 'in') add(p.date, MANUAL_KINDS[k].label, memo, [{ a: m, dr: p.amount }, { a: other, cr: p.amount }], { kind: 'payment', id: p.id })
      else add(p.date, MANUAL_KINDS[k].label, memo, [{ a: other, dr: p.amount }, { a: m, cr: p.amount }], { kind: 'payment', id: p.id })
    } else if (p.type === 'in') add(p.date, 'Due collection', `Due collection — ${p.party}`, [{ a: m, dr: p.amount }, { a: 'recv', cr: p.amount }], { kind: 'payment', id: p.id })
    else add(p.date, 'Payment', `Due payment — ${p.party}`, [{ a: 'pay', dr: p.amount }, { a: m, cr: p.amount }], { kind: 'payment', id: p.id })
  })
  d.expenses.forEach((x) => add(x.date, 'Expense', `${x.category}${x.details ? ' — ' + x.details : ''}`, [{ a: 'exp:' + x.category, dr: x.amount }, { a: methodAcct(x.method), cr: x.amount }], { kind: 'expense', id: x.id }))
  d.returns.forEach((x) => {
    add(x.date, 'Return', `Return / refund — ${x.name}`, [{ a: 'salesret', dr: x.amount }, { a: 'm:Cash', cr: x.amount }], { kind: 'return', id: x.id })
    if (x.restock) { const c = r2(x.qty * (x.cost || 0)); add(x.date, 'Return', `Returned to stock — ${x.name}`, [{ a: 'inv', dr: c }, { a: 'cogs', cr: c }], { kind: 'return', id: x.id }) }
  })
  d.damages.forEach((x) => { const c = r2(x.qty * (x.cost || 0)); add(x.date, 'Damage', `Damage — ${x.name}`, [{ a: 'dmg', dr: c }, { a: 'inv', cr: c }], { kind: 'damage', id: x.id }) })
  d.orders.filter((o) => o.stockDeducted && !o.saleId).forEach((o) => {
    const c = r2(o.items.reduce((s, i) => s + i.qty * ((d.products.find((p) => p.id === i.id) || {}).cost || 0), 0))
    add(o.createdAt, o.no, 'Online order — confirmed, awaiting delivery', [{ a: 'transit', dr: c }, { a: 'inv', cr: c }], { kind: 'order', id: o.id })
  })

  // Make receivables / payables / stock equal the real figures. The gap (old balances brought in, stock typed by
  // hand, cost changes) goes to one clearly named equity account instead of silently breaking the books.
  const bal = (id) => E.reduce((s, e) => s + e.lines.filter((l) => l.a === id).reduce((a, l) => a + l.dr - l.cr, 0), 0)
  const first = E.length ? E.reduce((m, e) => (e.date < m ? e.date : m), E[0].date) : new Date().toISOString()
  const at = new Date(new Date(first).getTime() - 1000).toISOString()
  const fix = (id, actual, memo, debitNormal) => {
    const diff = r2(actual - (debitNormal ? bal(id) : -bal(id)))
    if (Math.abs(diff) < 0.005) return
    E.push({ date: at, ref: 'Adjustment', memo, lines: debitNormal ? (diff > 0 ? [{ a: id, dr: diff, cr: 0 }, { a: 'adj', dr: 0, cr: diff }] : [{ a: 'adj', dr: -diff, cr: 0 }, { a: id, dr: 0, cr: -diff }]) : (diff > 0 ? [{ a: 'adj', dr: diff, cr: 0 }, { a: id, dr: 0, cr: diff }] : [{ a: id, dr: -diff, cr: 0 }, { a: 'adj', dr: 0, cr: -diff }]), src: { kind: 'adjust' } })
  }
  fix('recv', r2(d.customers.reduce((s, c) => s + customerDue(d, c), 0)), 'Customer opening due adjustment', true)
  fix('pay', r2(d.suppliers.reduce((s, c) => s + supplierDue(d, c), 0)), 'Supplier opening due adjustment', false)
  fix('inv', r2(d.products.reduce((s, p) => s + p.stock * (p.cost || 0), 0)), 'Stock adjustment (opening stock / manual edit / cost change)', true)
  return E.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

export const within = (iso, b) => !b || (new Date(iso) >= b[0] && new Date(iso) < b[1])

// sums of debit and credit per account, optionally for a window
export function totals(E, { from, to } = {}) {
  const m = {}
  E.forEach((e) => {
    const t = new Date(e.date)
    if ((from && t < from) || (to && t >= to)) return
    e.lines.forEach((l) => { const r = (m[l.a] = m[l.a] || { dr: 0, cr: 0 }); r.dr += l.dr; r.cr += l.cr })
  })
  return m
}
export const nat = (m, id) => { const r = m[id] || { dr: 0, cr: 0 }; return r2(natural(id, r.dr, r.cr)) }

export function profitLoss(E, bounds) {
  const m = totals(E, { from: bounds?.[0], to: bounds?.[1] })
  const expIds = Object.keys(m).filter((k) => k.startsWith('exp:'))
  const sales = nat(m, 'sales'), deliv = nat(m, 'deliv'), disc = nat(m, 'disc'), ret = nat(m, 'salesret')
  const revenue = r2(sales + deliv - disc - ret), cogs = nat(m, 'cogs'), gross = r2(revenue - cogs)
  const exps = expIds.map((id) => [acct(id).name.replace('Expense — ', ''), nat(m, id)]).filter((x) => x[1])
  const dmg = nat(m, 'dmg'), othexp = nat(m, 'othexp'), othinc = nat(m, 'othinc')
  const opex = r2(exps.reduce((s, x) => s + x[1], 0) + dmg + othexp)
  return { sales, deliv, disc, ret, revenue, cogs, gross, exps, dmg, othexp, othinc, opex, net: r2(gross - opex + othinc) }
}

export function balanceSheet(E, asOf) {
  const m = totals(E, { to: asOf ? new Date(asOf.getTime() + 1) : undefined })
  const ids = Object.keys(m)
  const money = ids.filter((i) => acct(i).money).sort().map((i) => [acct(i).name, nat(m, i), i])
  const assets = [...money, ['Receivable from customers', nat(m, 'recv'), 'recv'], ['Stock / inventory', nat(m, 'inv'), 'inv'], ['Goods in transit', nat(m, 'transit'), 'transit']].filter((x) => x[1] || money.includes(x))
  const profit = ids.filter((i) => ['income', 'expense'].includes(acct(i).type)).reduce((s, i) => s + (acct(i).type === 'income' ? 1 : -1) * nat(m, i), 0)
  const liabilities = [['Payable to suppliers', nat(m, 'pay'), 'pay']].filter((x) => x[1])
  const equity = [['Owner’s capital', nat(m, 'cap'), 'cap'], ['− Owner withdrawal', -nat(m, 'drw'), 'drw'], ['Opening due and stock adjustment', nat(m, 'adj'), 'adj'], ['Net profit (all time)', r2(profit), '']].filter((x) => x[1])
  const sum = (a) => r2(a.reduce((s, x) => s + x[1], 0))
  return { assets, liabilities, equity, tAssets: sum(assets), tLiab: sum(liabilities), tEquity: sum(equity) }
}

export function trialBalance(E, asOf) {
  const m = totals(E, { to: asOf ? new Date(asOf.getTime() + 1) : undefined })
  const rows = Object.keys(m).map((id) => {
    const b = r2(m[id].dr - m[id].cr)
    return { id, name: acct(id).name, type: acct(id).type, dr: b > 0 ? b : 0, cr: b < 0 ? -b : 0 }
  }).filter((r) => r.dr || r.cr)
  const order = { asset: 0, liability: 1, equity: 2, income: 3, expense: 4 }
  return rows.sort((a, b) => order[a.type] - order[b.type] || a.name.localeCompare(b.name))
}
