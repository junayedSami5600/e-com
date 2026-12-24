import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../../lib/store'
import { buildJournal, profitLoss, balanceSheet, trialBalance, totals, nat, acct, natural, within } from '../../lib/ledger'
import { money, fmtDateTime, dayKey } from '../../lib/format'
import { exportXLSX } from '../../lib/export'
import { usePeriod, PeriodBar, ExportBar, ReportHead } from './reportKit'

const TABS = [['overview', '📊 Summary'], ['pnl', '📈 Income and expense (P&L)'], ['bs', '⚖ Balance sheet'], ['tb', '🧮 Trial balance'], ['journal', '📒 Journal'], ['ledger', '📑 Ledger']]
const green = '#15803d', red = '#c0392b'
const R = { textAlign: 'right' }

function Rows({ rows }) {
  // rows: [label, amount, {bold, indent, color, top}]
  return rows.map(([l, v, o = {}], i) => (
    <tr key={i} style={o.top ? { borderTop: '2px solid #10133e' } : undefined}>
      <td style={{ paddingLeft: 12 + (o.indent || 0) * 18, fontWeight: o.bold ? 700 : 400 }}>{l}</td>
      <td style={{ ...R, fontWeight: o.bold ? 700 : 400, color: o.color }}>{v === '' || v == null ? '' : money(v)}</td>
    </tr>
  ))
}

export default function Books() {
  const { db } = useStore()
  const p = usePeriod('This Month')
  const [tab, setTab] = useState('overview')
  const [acc, setAcc] = useState('m:Cash')
  const [q, setQ] = useState('')
  const ref = useRef(null)
  const E = useMemo(() => buildJournal(db), [db])
  const asOf = p.bounds ? new Date(Math.min(p.bounds[1].getTime() - 1, Date.now())) : new Date()
  const asOfText = asOf.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  const dr = E.reduce((s, e) => s + e.lines.reduce((a, l) => a + l.dr, 0), 0)
  const cr = E.reduce((s, e) => s + e.lines.reduce((a, l) => a + l.cr, 0), 0)
  const ok = Math.abs(dr - cr) < 0.01

  const pl = profitLoss(E, p.bounds)
  const bs = balanceSheet(E, asOf)
  const tb = trialBalance(E, asOf)
  const sub = `${db.settings.shopName} — ${p.label}: ${p.periodText}`
  const file = `books-${tab}-${dayKey(new Date())}`

  // ---- sheets used for Excel ----
  const plRows = [
    ['Sales income', pl.sales, { indent: 1 }], ['Delivery charge income', pl.deliv, { indent: 1 }], ['Sales discount (less)', -pl.disc, { indent: 1 }], ['Sales returns (less)', -pl.ret, { indent: 1 }],
    ['Net sales income', pl.revenue, { bold: true, top: true }],
    ['Cost of goods sold — COGS (less)', -pl.cogs, { indent: 1 }],
    ['Gross profit (Gross Profit)', pl.gross, { bold: true, top: true, color: pl.gross < 0 ? red : green }],
    ...pl.exps.map(([n, v]) => [`${n} (expense)`, -v, { indent: 1 }]),
    ...(pl.dmg ? [['Damaged goods (expense)', -pl.dmg, { indent: 1 }]] : []), ...(pl.othexp ? [['Other expense', -pl.othexp, { indent: 1 }]] : []),
    ['Total expenses (less)', -pl.opex, { bold: true, top: true }],
    ...(pl.othinc ? [['Other income (add)', pl.othinc, { indent: 1 }]] : []),
    ['Net profit / (loss)', pl.net, { bold: true, top: true, color: pl.net < 0 ? red : green }],
  ]
  const bsRows = [
    ['Assets (Assets)', '', { bold: true }], ...bs.assets.map(([n, v]) => [n, v, { indent: 1 }]), ['Total assets', bs.tAssets, { bold: true, top: true }],
    ['Liabilities (Liabilities)', '', { bold: true }], ...(bs.liabilities.length ? bs.liabilities.map(([n, v]) => [n, v, { indent: 1 }]) : [['No liabilities', '', { indent: 1 }]]), ['Total liabilities', bs.tLiab, { bold: true, top: true }],
    ['Equity (Equity)', '', { bold: true }], ...bs.equity.map(([n, v]) => [n, v, { indent: 1 }]), ['Total equity', bs.tEquity, { bold: true, top: true }],
    ['Total liabilities + equity', bs.tLiab + bs.tEquity, { bold: true, top: true }],
  ]
  const jFiltered = E.filter((e) => within(e.date, p.bounds)).filter((e) => !q.trim() || (e.memo + e.ref + e.lines.map((l) => acct(l.a).name).join(' ')).toLowerCase().includes(q.toLowerCase()))
  const accIds = [...new Set(E.flatMap((e) => e.lines.map((l) => l.a)))].sort((a, b) => acct(a).type.localeCompare(acct(b).type) || acct(a).name.localeCompare(acct(b).name))
  const before = E.filter((e) => p.bounds && new Date(e.date) < p.bounds[0]).flatMap((e) => e.lines.filter((l) => l.a === acc))
  const open = before.reduce((s, l) => s + natural(acc, l.dr, l.cr), 0)
  let run = open
  const lrows = E.filter((e) => within(e.date, p.bounds)).flatMap((e) => e.lines.filter((l) => l.a === acc).map((l) => ({ e, l }))).map(({ e, l }) => { run += natural(acc, l.dr, l.cr); return { e, l, bal: run } })

  const excel = () => {
    const S = (name, title, cols, rows, totalsRow) => ({ name, title, sub, cols, rows, totals: totalsRow })
    const plSheet = S('Income and expense', 'Income statement (P&L)', ['Description', 'taka'], plRows.map((r) => [r[0], r[1]]))
    const bsSheet = S('Balance sheet', `Balance sheet — ${asOfText} until`, ['Description', 'taka'], bsRows.map((r) => [r[0], r[1]]))
    const tbSheet = S('Trial balance', `Trial balance — ${asOfText} until`, ['Category', 'Debit', 'Credit'], tb.map((r) => [r.name, r.dr || '', r.cr || '']), ['Total', tb.reduce((s, r) => s + r.dr, 0), tb.reduce((s, r) => s + r.cr, 0)])
    const jSheet = S('Journal', 'Journal (all entries)', ['Date', 'Reference', 'Description', 'Category', 'Debit', 'Credit'], jFiltered.flatMap((e) => e.lines.map((l, i) => [i ? '' : fmtDateTime(e.date), i ? '' : e.ref, i ? '' : e.memo, acct(l.a).name, l.dr || '', l.cr || ''])))
    const lSheet = S('Ledger', `Ledger — ${acct(acc).name}`, ['Date', 'Description', 'Debit', 'Credit', 'Balance'], [['', 'Opening balance', '', '', open], ...lrows.map((x) => [fmtDateTime(x.e.date), x.e.memo, x.l.dr || '', x.l.cr || '', x.bal])])
    const map = { pnl: [plSheet], bs: [bsSheet], tb: [tbSheet], journal: [jSheet], ledger: [lSheet], overview: [plSheet, bsSheet, tbSheet] }
    return exportXLSX(file + '.xlsx', map[tab])
  }

  const m = totals(E, { to: new Date(asOf.getTime() + 1) })
  const moneyAccs = Object.keys(m).filter((i) => acct(i).money)
  const moneyTotal = moneyAccs.reduce((s, i) => s + nat(m, i), 0)

  return (
    <>
      <div className="pagehead no-print">
        <h2>Accounts / Accounts book</h2>
        <ExportBar onExcel={excel} targetRef={ref} fileBase={file} />
      </div>
      <div className="range no-print" style={{ justifyContent: 'flex-start', flexWrap: 'wrap', marginBottom: 6 }}>
        {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'selected' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <PeriodBar p={p} />
      <div className="report-print" ref={ref}>
        <ReportHead title={TABS.find((t) => t[0] === tab)[1].replace(/^\S+\s/, '')} sub={['bs', 'tb', 'overview'].includes(tab) ? `${asOfText} until` : `${p.label} — ${p.periodText}`} />

        {tab === 'overview' && (
          <>
            <div className="metrics">
              <div className="metric"><div className="label">Cash + bank + capital fund</div><div className="value" style={{ color: moneyTotal < 0 ? red : green }}>{money(moneyTotal)}</div><div className="accent" /></div>
              <div className="metric"><div className="label">Receivable from customers</div><div className="value">{money(nat(m, 'recv'))}</div><div className="accent" /></div>
              <div className="metric"><div className="label">Payable to suppliers</div><div className="value" style={{ color: nat(m, 'pay') > 0 ? red : undefined }}>{money(nat(m, 'pay'))}</div><div className="accent" /></div>
              <div className="metric"><div className="label">Stock value (at cost)</div><div className="value">{money(nat(m, 'inv') + nat(m, 'transit'))}</div><div className="accent" /></div>
            </div>
            <div className="metrics" style={{ marginTop: 10 }}>
              <div className="metric"><div className="label">Total assets</div><div className="value">{money(bs.tAssets)}</div><div className="accent" /></div>
              <div className="metric"><div className="label">Owner’s total capital (with profit)</div><div className="value">{money(bs.tEquity)}</div><div className="accent" /></div>
              <div className="metric"><div className="label">Net profit — {p.label}</div><div className="value" style={{ color: pl.net < 0 ? red : green }}>{money(pl.net)}</div><div className="accent" /></div>
              <div className="metric"><div className="label">Gross profit (Gross) — {p.label}</div><div className="value">{money(pl.gross)}</div><div className="accent" /></div>
            </div>
            <div className="rp-grid" style={{ marginTop: 12 }}>
              <table className="rp-table"><thead><tr><th colSpan="2">Where the money is now</th></tr></thead><tbody>
                {moneyAccs.map((i) => <tr key={i}><td>{acct(i).name}</td><td style={R}>{money(nat(m, i))}</td></tr>)}
                {!moneyAccs.length && <tr><td colSpan="2" className="muted">No transactions</td></tr>}
              </tbody><tfoot><tr><td><b>Total</b></td><td style={R}><b>{money(moneyTotal)}</b></td></tr></tfoot></table>
              <table className="rp-table"><thead><tr><th colSpan="2">Assets − liabilities = equity</th></tr></thead><tbody>
                <tr><td>Total assets</td><td style={R}>{money(bs.tAssets)}</td></tr><tr><td>− Total liabilities</td><td style={R}>{money(bs.tLiab)}</td></tr>
              </tbody><tfoot><tr><td><b>= Owner’s share</b></td><td style={R}><b>{money(bs.tAssets - bs.tLiab)}</b></td></tr></tfoot></table>
            </div>
            <div className="no-print" style={{ marginTop: 12, padding: '8px 12px', borderRadius: 10, background: ok ? '#eaf8f0' : '#fff0f1', color: ok ? green : red, fontWeight: 600, fontSize: 13 }}>
              {ok ? `✓ Accounts balance — ${E.length}entries, total debit = total credit = ${money(dr)}` : `⚠ Debit ${money(dr)} and credit ${money(cr)} do not match`}
            </div>
            <div className="hint no-print" style={{ marginTop: 8 }}>This book is built automatically from every sale, purchase, expense, payment, return and damage. Edits and deletions are reflected immediately.</div>
          </>
        )}

        {tab === 'pnl' && <table className="rp-table full"><thead><tr><th>Description</th><th style={R}>taka</th></tr></thead><tbody><Rows rows={plRows} /></tbody></table>}
        {tab === 'bs' && (
          <>
            <table className="rp-table full"><thead><tr><th>Description</th><th style={R}>taka</th></tr></thead><tbody><Rows rows={bsRows} /></tbody></table>
            <div style={{ marginTop: 8, fontWeight: 700, color: Math.abs(bs.tAssets - bs.tLiab - bs.tEquity) < 0.01 ? green : red }}>{Math.abs(bs.tAssets - bs.tLiab - bs.tEquity) < 0.01 ? '✓ Assets = liabilities + equity' : '⚠ do not match'}</div>
          </>
        )}
        {tab === 'tb' && (
          <table className="rp-table full">
            <thead><tr><th>Category</th><th>Type</th><th style={R}>Debit</th><th style={R}>Credit</th></tr></thead>
            <tbody>{tb.map((r) => <tr key={r.id}><td>{r.name}</td><td>{{ asset: 'Assets', liability: 'Liabilities', equity: 'Equity', income: 'Income', expense: 'Spending' }[r.type]}</td><td style={R}>{r.dr ? money(r.dr) : ''}</td><td style={R}>{r.cr ? money(r.cr) : ''}</td></tr>)}</tbody>
            <tfoot><tr><td colSpan="2"><b>Total</b></td><td style={R}><b>{money(tb.reduce((s, r) => s + r.dr, 0))}</b></td><td style={R}><b>{money(tb.reduce((s, r) => s + r.cr, 0))}</b></td></tr></tfoot>
          </table>
        )}
        {tab === 'journal' && (
          <>
            <div className="toolbar no-print" style={{ padding: '0 0 8px' }}><input placeholder="Search (description / category / invoice)…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <table className="rp-table full">
              <thead><tr><th>Date</th><th>Description</th><th>Category</th><th style={R}>Debit</th><th style={R}>Credit</th></tr></thead>
              <tbody>
                {jFiltered.slice(-400).reverse().map((e, i) => e.lines.map((l, k) => (
                  <tr key={i + '-' + k} style={k === 0 ? { borderTop: '1px solid #cfd5e6' } : undefined}>
                    <td>{k === 0 ? fmtDateTime(e.date) : ''}</td><td>{k === 0 ? <><b>{e.ref}</b> · {e.memo}</> : ''}</td>
                    <td style={{ paddingLeft: l.cr ? 28 : 8 }}>{acct(l.a).name}</td><td style={R}>{l.dr ? money(l.dr) : ''}</td><td style={R}>{l.cr ? money(l.cr) : ''}</td>
                  </tr>
                )))}
                {!jFiltered.length && <tr><td colSpan="5" className="muted">No entries in this period</td></tr>}
              </tbody>
            </table>
            {jFiltered.length > 400 && <div className="hint">Showing the latest 400; Excel has all of them.</div>}
          </>
        )}
        {tab === 'ledger' && (
          <>
            <div className="toolbar no-print" style={{ padding: '0 0 8px' }}>
              <select className="cell" value={acc} onChange={(e) => setAcc(e.target.value)}>{accIds.map((i) => <option key={i} value={i}>{acct(i).name}</option>)}</select>
            </div>
            <h3 className="rp-h">{acct(acc).name}</h3>
            <table className="rp-table full">
              <thead><tr><th>Date</th><th>Description</th><th style={R}>Debit</th><th style={R}>Credit</th><th style={R}>Balance</th></tr></thead>
              <tbody>
                <tr><td></td><td><b>Opening balance</b></td><td></td><td></td><td style={R}><b>{money(open)}</b></td></tr>
                {lrows.map((x, i) => <tr key={i}><td>{fmtDateTime(x.e.date)}</td><td>{x.e.memo}</td><td style={R}>{x.l.dr ? money(x.l.dr) : ''}</td><td style={R}>{x.l.cr ? money(x.l.cr) : ''}</td><td style={R}>{money(x.bal)}</td></tr>)}
                {!lrows.length && <tr><td colSpan="5" className="muted">No transactions in this period</td></tr>}
              </tbody>
              <tfoot><tr><td colSpan="4"><b>Closing balance</b></td><td style={R}><b>{money(run)}</b></td></tr></tfoot>
            </table>
          </>
        )}
        <div className="rp-sign"><span>Prepared by</span><span>Approved by (owner)</span></div>
      </div>
    </>
  )
}
