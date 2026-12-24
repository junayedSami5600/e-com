import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore, normalizeBackup } from '../../lib/store'
import { downloadBackup } from '../../lib/backup'
import { fmtDate, money } from '../../lib/format'
import { Input, Modal } from '../../components/ui'
import { SIZES } from '../../lib/scan'

const FIELDS = [
  ['Store branding', [
    { name: 'shopName', label: 'Store name' },
    { name: 'currency', label: 'Currency symbol', hint: '৳, $, €, AED ...' },
    { name: 'brandColor', label: 'Theme colour', hint: 'Hex code, e.g. #0f766e' },
    { name: 'accentColor', label: 'Button colour', hint: 'Hex code, e.g. #f97316' },
  ]],
  ['Shop details', [
    { name: 'shopName', label: 'Shop name', required: true },
    { name: 'tagline', label: 'Tagline' },
    { name: 'address', label: 'Address', wide: true },
    { name: 'phone', label: 'Phone number', hint: 'Shown in the shop header and footer' },
    { name: 'whatsapp', label: 'WhatsApp number (with country code, e.g. 8801XXXXXXXXX)', hint: 'enables the WhatsApp button' },
    { name: 'email', label: 'Email' },
    { name: 'facebook', label: 'Facebook page link' },
    { name: 'aboutText', label: 'About us (footer)', type: 'textarea', wide: true },
  ]],
  ['Online shop', [
    { name: 'announcement', label: 'Top announcement bar (hidden if empty)', wide: true },
  ]],
  ['Receipt / POS printer', [
    { name: 'receiptWidth', label: 'Thermal paper size', type: 'select', allowEmpty: false, options: [{ value: '76', label: '3 inch (76 mm) — standard POS printer' }, { value: '80', label: '80 mm (large roll)' }, { value: '58', label: '58 mm (small roll)' }] },
    { name: 'receiptLogo', label: 'Logo', type: 'checkbox', checkLabel: 'Print the logo on receipts' },
    { name: 'receiptQR', label: 'QR Code', type: 'checkbox', checkLabel: 'Print a bill summary QR code on receipts' },
    { name: 'autoPrint', label: 'Auto print', type: 'checkbox', checkLabel: 'Open the receipt print dialog after each sale' },
    { name: 'receiptFooter', label: 'Receipt footer text (if empty: "Thank you! Visit again")', wide: true },
  ]],
  ['Admin panel theme', [
    { name: 'adminTheme', label: 'Colour theme', type: 'select', allowEmpty: false, options: [{ value: 'lagoon', label: '🌊 Lagoon — Dark teal + coral (new)' }, { value: 'plum', label: '🍇 Plum — Purple + gold' }, { value: 'amber', label: '🍯 Amber — Coffee + honey' }, { value: 'indigo', label: '🌌 Indigo — Previous blue' }] },
  ]],
  ['Barcode stickers and scanner', [
    { name: 'barcodeSize', label: 'Sticker size', type: 'select', allowEmpty: false, options: Object.entries(SIZES).map(([value, z]) => ({ value, label: z.label })) },
    { name: 'barcodePaper', label: 'Print type', type: 'select', allowEmpty: false, options: [{ value: 'roll', label: 'Label printer (roll — one sticker per page)' }, { value: 'a4', label: 'A4 Sheet (many at once)' }] },
    { name: 'barcodeW', label: 'Custom size — width (mm)', type: 'number', step: '1', hint: 'Only "custom size" applies when selected (1 inch = 25.4 mm)' },
    { name: 'barcodeH', label: 'Custom size — height (mm)', type: 'number', step: '1' },
    { name: 'barcodeOffX', label: 'Print offset — right(+)/left(−) mm', type: 'number', step: '0.5', hint: 'If the sticker is off centre, adjust here, e.g. -2 or 3' },
    { name: 'barcodeOffY', label: 'Print offset — down(+)/up(−) mm', type: 'number', step: '0.5' },
    { name: 'barcodeShowShop', label: 'Shop name', type: 'checkbox', checkLabel: 'Print the shop name (large stickers)' },
    { name: 'barcodeShowName', label: 'Product name', type: 'checkbox', checkLabel: 'Print the product name' },
    { name: 'barcodeShowPrice', label: 'Price', type: 'checkbox', checkLabel: 'Print the sale price' },
    { name: 'barcodeShowCode', label: 'Code number', type: 'checkbox', checkLabel: 'Print the number under the barcode' },
    { name: 'scanBeep', label: 'Scan sound', type: 'checkbox', checkLabel: 'POS-beeps when scanning' },
  ]],
  ['Inventory', [{ name: 'lowStock', label: 'Low stock threshold (warn when ≤ this)', type: 'number', step: '1' }]],
]

export function Settings() {
  const { db, update, notify } = useStore()
  const [v, setV] = useState({ ...db.settings })
  const save = (e) => {
    e.preventDefault()
    if (!v.shopName.trim()) return notify('Enter the shop name', 'error')
    const out = { ...v, lowStock: +v.lowStock || 0, barcodeW: +v.barcodeW || 50, barcodeH: +v.barcodeH || 30, barcodeOffX: +v.barcodeOffX || 0, barcodeOffY: +v.barcodeOffY || 0 }
    update((d) => { d.settings = { ...d.settings, ...out } })
    notify('Settings saved ✓')
  }
  return (
    <>
      <div className="pagehead"><h2>Settings</h2></div>
      <div className="notice box">🖨 <b>POS printer:</b> Set paper size 80 mm/58 mm in the printer driver and Margins = None in the print dialog. To print without a dialog, run Chrome <code>--kiosk-printing</code> with this flag.</div>
      <div className="notice box">To set delivery charges and areas go to <Link to="/admin/delivery">Delivery Charge</Link> page, and to turn bKash/Nagad/cash on delivery on or off <Link to="/admin/payments">Payment Methods</Link> go to its page.</div>
      <form onSubmit={save}>
        {FIELDS.map(([title, fields]) => (
          <div className="tablecard setcard" key={title}>
            <h3>{title}</h3>
            <div className="formgrid">
              {fields.map((f) => (
                <label key={f.name} className={f.wide ? 'wide' : ''}>
                  <span className="flabel">{f.label}</span>
                  <Input f={f} value={v[f.name]} onChange={(val) => setV((s) => ({ ...s, [f.name]: val }))} db={db} />
                  {f.hint && <span className="hint">{f.hint}</span>}
                </label>
              ))}
            </div>
          </div>
        ))}
        <button className="btn big" type="submit" style={{ maxWidth: 240 }}>Save</button>
      </form>
    </>
  )
}

export function Users() {
  const { api, notify, setSession, setMustChange } = useStore()
  const [email, setEmail] = useState('')
  const [cur, setCur] = useState('')
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [users, setUsers] = useState(null)
  const [tmp, setTmp] = useState(null)

  const load = async () => { const r = await api('api/admin/users'); if (r.ok) setUsers(r.users) }
  useEffect(() => {
    api('api/auth/me').then((r) => r.ok && setEmail(r.email || ''))
    load()
  }, [])

  const save = async (e) => {
    e.preventDefault()
    if (p1 && p1 !== p2) return notify('Passwords do not match', 'error')
    const r = await api('api/admin/credentials', { method: 'POST', body: { currentPassword: cur, email, newPassword: p1 } })
    if (!r.ok) return notify(r.msg, 'error')
    setSession(r.token)
    setMustChange(!!r.mustChange)
    setCur(''); setP1(''); setP2('')
    notify('Admin login updated ✓')
  }
  const block = async (u) => {
    const r = await api(`api/admin/users/${u.id}`, { method: 'PATCH', body: { blocked: !u.blocked } })
    if (r.ok) load()
  }
  const reset = async (u) => {
    if (!confirm(`${u.name} : create a new password? The old one will stop working.`)) return
    const r = await api(`api/admin/users/${u.id}/reset`, { method: 'POST' })
    if (r.ok) setTmp({ name: u.name, email: u.email, password: r.password })
    else notify(r.msg, 'error')
  }

  return (
    <>
      <div className="pagehead"><h2>User Management</h2></div>
      <div className="notice box">
        Login page (<code>/#/login</code>) is shared — customers sign in to their account with their email and password, while the admin email and password below open this admin panel.
      </div>
      <div className="tablecard setcard" style={{ maxWidth: 560 }}>
        <h3>Change admin login</h3>
        <form className="formgrid" onSubmit={save} autoComplete="off">
          <label className="wide"><span className="flabel">Admin email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="wide"><span className="flabel">Current password (to confirm)</span><input type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></label>
          <label><span className="flabel">New password (at least 8 characters)</span><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} autoComplete="new-password" /></label>
          <label><span className="flabel">Repeat</span><input type="password" value={p2} onChange={(e) => setP2(e.target.value)} autoComplete="new-password" /></label>
          <button className="btn wide" type="submit">Update</button>
        </form>
        <p className="hint" style={{ marginTop: 8 }}>Leave the new password empty to change only the email.</p>
      </div>

      <h3 style={{ margin: '18px 2px 8px' }}>Customer accounts {users ? `(${users.length})` : ''}</h3>
      <div className="tablecard">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Order</th><th>Total bought</th><th>State</th><th></th></tr></thead>
          <tbody>
            {(users || []).map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td><td>{u.email}</td><td>{u.phone}</td><td>{fmtDate(u.createdAt)}</td><td>{u.orders}</td><td>{money(u.spent)}</td>
                <td>{u.blocked ? <span className="pill red">Close</span> : <span className="pill">Active</span>}</td>
                <td><button className="mini" onClick={() => reset(u)}>Reset password</button> <button className={'mini ' + (u.blocked ? '' : 'del')} onClick={() => block(u)}>{u.blocked ? 'Enable' : 'Disable'}</button></td>
              </tr>
            ))}
            {users && !users.length && <tr><td colSpan="8" className="empty">No customer accounts yet</td></tr>}
            {!users && <tr><td colSpan="8" className="empty">Loading…</td></tr>}
          </tbody>
        </table>
      </div>
      {tmp && (
        <Modal title="New password created" onClose={() => setTmp(null)}>
          <p style={{ lineHeight: 1.8 }}>{tmp.name} ({tmp.email}) Share this password with them. It will not be shown again:</p>
          <div className="sumline" style={{ fontSize: 22, textAlign: 'center', letterSpacing: 2, userSelect: 'all' }}><b>{tmp.password}</b></div>
          <p className="hint">After logging in, customers can set their own password under “My account → Password”.</p>
          <div className="modalfoot"><button className="btn" onClick={() => setTmp(null)}>OK</button></div>
        </Modal>
      )}
    </>
  )
}

export function Backup() {
  const { db, replaceAll, notify } = useStore()
  const [busy, setBusy] = useState(false)
  const size = (JSON.stringify(db).length / 1024).toFixed(0)
  const restore = (e) => {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    const r = new FileReader()
    r.onload = async () => {
      let data
      try { data = normalizeBackup(JSON.parse(r.result)) } catch { return notify('Could not read the backup file', 'error') }
      if (!confirm(`Restore this backup? All current data will be replaced.\n(products: ${data.products.length}, Sale: ${data.sales.length})`)) return
      setBusy(true)
      if (await replaceAll(data)) notify('Restore complete ✓')
      setBusy(false)
    }
    r.readAsText(f)
  }
  const removeDemo = async () => {
    if (!confirm('Delete demo products, categories, banners and coupons? (Your own data stays)')) return
    const next = structuredClone(db)
    ;['products', 'categories', 'banners', 'coupons'].forEach((k) => (next[k] = next[k].filter((x) => !x.demo)))
    if (await replaceAll(next)) notify('Demo data deleted')
  }
  const reset = async () => {
    if (!confirm('⚠ All data (products, sales, orders) will be erased! Did you take a backup?')) return
    if (prompt('Type RESET to confirm') !== 'RESET') return
    if (await replaceAll({ settings: db.settings, units: db.units, expenseCats: db.expenseCats })) notify('All data erased')
  }
  const demoCount = ['products', 'categories', 'banners', 'coupons'].reduce((s, k) => s + db[k].filter((x) => x.demo).length, 0)
  return (
    <>
      <div className="pagehead"><h2>Backup & Restore</h2></div>
      <div className="tablecard">
        <div className="toolbar" style={{ flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => downloadBackup(db)}>Download Backup (JSON)</button>
          <label className="btn secondary">{busy ? 'Please wait…' : 'Restore Backup'}<input type="file" accept="application/json,.json" hidden onChange={restore} disabled={busy} /></label>
        </div>
        <p className="notice">
          A backup includes products, sales, purchases, expenses, orders, customers, suppliers, banners and settings (about {size} KB). Old <b>swapner_ghor_bazar_inventory_v2</b> backup files can also be restored here.
        </p>
        <p className="notice">
          📌 Data is stored on your server in the <code>data/</code> folder, and the server copies it daily to <code>data/backups/</code> (last 14 days). Images are in <code>data/uploads/</code> so occasionally copy the whole <code>data</code> folder somewhere safe.
        </p>
      </div>
      <div className="tablecard setcard" style={{ marginTop: 14 }}>
        <h3>Data cleanup</h3>
        <div className="toolbar" style={{ flexWrap: 'wrap', padding: 0 }}>
          <button className="btn secondary" onClick={removeDemo} disabled={!demoCount}>Delete demo data ({demoCount})</button>
          <button className="btn danger" onClick={reset}>Reset all data</button>
        </div>
      </div>
    </>
  )
}

export function About() {
  return (
    <>
      <div className="pagehead"><h2>About</h2></div>
      <div className="tablecard setcard">
        <img src="logo.svg" alt="" style={{ height: 120 }} />
        <p className="notice" style={{ padding: 0 }}>E-commerce + Inventory & POS, version 4.0 (server edition)</p>
        <p className="notice" style={{ padding: 0 }}>Log in: <code>/#/login</code> (same page for customers and admin)</p>
      </div>
    </>
  )
}
