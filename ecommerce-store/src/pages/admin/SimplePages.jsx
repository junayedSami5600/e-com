import { useState } from 'react'
import { Link } from 'react-router-dom'
import CrudPage from './CrudPage'
import { FormModal, Thumb } from '../../components/ui'
import { useStore, OUT_METHODS, uid, customerDue, supplierDue, collectCustomerDue, paySupplierDue } from '../../lib/store'
import { money, fmtDate, dayKey } from '../../lib/format'
import { THEME_BG } from '../../lib/theme'


// quick on/off tick shown inside tables (saved immediately)
export function Tick({ collection, row, field = 'active', def = true }) {
  const { update } = useStore()
  const on = def ? row[field] !== false : !!row[field]
  return (
    <label className="tickwrap" title={on ? 'On — click to turn off' : 'Off — click to turn on'}>
      <input type="checkbox" className="tick" checked={on}
        onChange={(e) => update((d) => { const x = d[collection].find((y) => y.id === row.id); if (x) x[field] = e.target.checked })} />
      <span>{on ? 'On' : 'Close'}</span>
    </label>
  )
}

const yes = (v) => (v !== false ? <span className="pill">Active</span> : <span className="pill red">Off</span>)

export function Categories() {
  return (
    <CrudPage
      title="Categories / Categories" collection="categories" addLabel="+ Add Category"
      defaults={{ active: true, icon: '📦', image: '' }}
      columns={[
        { label: 'Icon', render: (r) => (r.image ? <Thumb src={r.image} size={36} /> : <span style={{ fontSize: 24 }}>{r.icon}</span>) },
        { label: 'Name', key: 'name' },
        { label: 'Products', render: (r, db) => db.products.filter((p) => p.categoryId === r.id).length },
        { label: 'On/Off', render: (r) => <Tick collection="categories" row={r} /> },
      ]}
      fields={[
        { name: 'name', label: 'Category name', required: true, wide: true },
        { name: 'icon', label: 'Emoji icon', hint: 'e.g. 🍳 🛏️ 💡 (shown without an image)' },
        { name: 'active', type: 'checkbox', label: '', checkLabel: 'Show in the online shop' },
        { name: 'image', label: 'Category image (optional)', type: 'image', maxW: 500 },
      ]}
      onDelete={(d, r) => d.products.forEach((p) => { if (p.categoryId === r.id) p.categoryId = '' })}
    />
  )
}

const nameOnly = [{ name: 'name', label: 'Name', required: true, wide: true }]
export const Brands = () => (
  <CrudPage title="Brands / Brand" collection="brands" addLabel="+ Add Brand" columns={[{ label: 'Name', key: 'name' }, { label: 'Products', render: (r, db) => db.products.filter((p) => p.brandId === r.id).length }]} fields={nameOnly} />
)
export const Units = () => (
  <CrudPage title="Units / Unit" collection="units" addLabel="+ Add Unit" columns={[{ label: 'Name', key: 'name' }]} fields={nameOnly} />
)
export const ExpenseCategories = () => (
  <CrudPage title="Expense Category" collection="expenseCats" addLabel="+ Add Category" columns={[{ label: 'Name', key: 'name' }]} fields={nameOnly} />
)

export function Expenses() {
  const { db } = useStore()
  const total = db.expenses.reduce((s, e) => s + e.amount, 0)
  return (
    <CrudPage
      title="Expense / Expense" collection="expenses" addLabel="+ Add Expense" reverse
      sortFn={(a, b) => new Date(a.date) - new Date(b.date)}
      defaults={{ date: dayKey(new Date()), method: 'Cash' }}
      intro={<>Total expenses: <b>{money(total)}</b></>}
      searchKeys={['category', 'details']}
      columns={[
        { label: 'Date', render: (r) => fmtDate(r.date) },
        { label: 'Category', key: 'category' },
        { label: 'Details', key: 'details' },
        { label: 'Method', key: 'method' },
        { label: 'Amount', render: (r) => money(r.amount) },
      ]}
      fields={[
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'category', label: 'Expense type', type: 'select', options: (d) => d.expenseCats.map((c) => ({ value: c.name, label: c.name })), required: true },
        { name: 'details', label: 'Description', wide: true },
        { name: 'amount', label: 'Quantity', type: 'number', required: true },
        { name: 'method', label: 'Payment method', type: 'select', allowEmpty: false, options: OUT_METHODS.map((x) => ({ value: x, label: x })) },
      ]}
    />
  )
}

function PartyPage({ kind }) {
  const { db, update, notify } = useStore()
  const [pay, setPay] = useState(null)
  const isCust = kind === 'customers'
  const dueOf = (r) => (isCust ? customerDue(db, r) : supplierDue(db, r))
  return (
    <>
      <CrudPage
        title={isCust ? 'Customers / Customer' : 'Suppliers / Supplier'} collection={kind} addLabel={isCust ? '+ Add Customer' : '+ Add Supplier'}
        defaults={{ openingDue: 0, phone: '', address: '' }} searchKeys={['name', 'phone']}
        columns={[
          { label: 'Name', key: 'name' }, { label: 'Phone', render: (r) => r.phone || '-' }, { label: 'Address', render: (r) => r.address || '-' },
          ...(isCust ? [{ label: 'Orders', render: (r, d) => d.sales.filter((s) => s.customerId === r.id).length }] : []),
          { label: isCust ? 'Due' : 'Purchase Due', render: (r) => <span style={{ color: dueOf(r) > 0 ? '#e74b5c' : undefined }}>{money(dueOf(r))}</span> },
        ]}
        fields={[
          { name: 'name', label: 'Name', required: true, wide: true },
          { name: 'phone', label: 'Phone' },
          { name: 'openingDue', label: 'Opening due', type: 'number' },
          { name: 'address', label: 'Address', wide: true },
        ]}
        extraActions={(r) => <>{!isCust && <><Link className="mini" to={`/admin/supplier-ledger?id=${r.id}`}>📒 Accounts</Link>{' '}</>}{dueOf(r) > 0 && <><button className="mini" onClick={() => setPay(r)}>{isCust ? 'Receive' : 'Pay'}</button>{' '}</>}</>}
      />
      {pay && (
        <FormModal
          title={(isCust ? 'Due collection — ' : 'Payment — ') + pay.name}
          initial={{ amount: dueOf(pay), method: 'Cash' }}
          fields={[
            { name: 'amount', label: `Amount (due ${dueOf(pay)})`, type: 'number', required: true },
            { name: 'method', label: 'Method', type: 'select', allowEmpty: false, options: (isCust ? ['Cash', 'bKash', 'Nagad', 'Bank'] : OUT_METHODS).map((x) => ({ value: x, label: x })) },
          ]}
          onClose={() => setPay(null)}
          onSave={(v) => {
            if (v.amount <= 0 || v.amount > dueOf(pay) + 0.001) return notify('Invalid amount', 'error')
            update((d) => (isCust ? collectCustomerDue(d, pay.id, v.amount, v.method) : paySupplierDue(d, pay.id, v.amount, v.method)))
            notify('saved ✓')
            setPay(null)
          }}
        />
      )}
    </>
  )
}
export const Customers = () => <PartyPage kind="customers" />
export const Suppliers = () => <PartyPage kind="suppliers" />

const THEMES = [['navy', 'Dark blue'], ['copper', 'Copper/orange'], ['teal', 'Teal'], ['gold', 'Gold']]

export function Banners() {
  return (
    <CrudPage
      title="Banners / Banner" collection="banners" addLabel="+ Add Banner"
      defaults={{ position: 'hero', theme: 'navy', order: 1, active: true, link: '/shop', image: '', buttonText: 'Buy now' }}
      sortFn={(a, b) => (a.position === b.position ? (a.order || 0) - (b.order || 0) : a.position === 'hero' ? -1 : 1)}
      intro={<>
        <b>Hero slider</b> = Large banner at the top of the home page (image size about <b>1600×600</b>). <b>Promo strip</b> = Small banner below the categories (about <b>800×400</b>).
        Without an image, a text banner in the chosen colour is shown. Leave the title empty if the image has its own text.
      </>}
      columns={[
        { label: 'Preview', render: (r) => <div style={{ width: 90, height: 40, borderRadius: 6, background: r.image ? `url(${r.image}) center/cover` : THEME_BG[r.theme] }} /> },
        { label: 'Title', render: (r) => r.title || <i style={{ color: '#999' }}>(image only)</i> },
        { label: 'Position', render: (r) => (r.position === 'hero' ? 'Hero slider' : 'Promo strip') },
        { label: 'Order', key: 'order' },
        { label: 'On/Off', render: (r) => <Tick collection="banners" row={r} /> },
      ]}
      fields={[
        { name: 'position', label: 'Placement', type: 'select', allowEmpty: false, options: [{ value: 'hero', label: 'Hero slider (large)' }, { value: 'promo', label: 'Promo strip (small)' }] },
        { name: 'order', label: 'Order (1 shows first)', type: 'number', step: '1' },
        { name: 'title', label: 'Title', wide: true },
        { name: 'subtitle', label: 'Subtitle', wide: true },
        { name: 'buttonText', label: 'Button text' },
        { name: 'link', label: 'Link target', type: 'select', allowEmpty: false, options: (d) => [{ value: '/shop', label: 'All products' }, ...d.categories.map((c) => ({ value: '/shop?cat=' + c.id, label: 'Categories: ' + c.name }))] },
        { name: 'theme', label: 'Colour theme (without an image)', type: 'select', allowEmpty: false, options: THEMES.map(([value, label]) => ({ value, label })) },
        { name: 'active', type: 'checkbox', label: '', checkLabel: 'Enabled' },
        { name: 'image', label: 'Banner image', type: 'image', maxW: 1600 },
      ]}
    />
  )
}

export function Promotions() {
  return (
    <CrudPage
      title="Promotions / Coupon" collection="coupons" addLabel="+ Add Coupon"
      defaults={{ type: 'percent', value: 10, minOrder: 0, maxDiscount: 0, active: true, expires: '' }}
      intro="Customers get a discount with a coupon code at checkout. An “old price” on a product shows its own discount badge."
      columns={[
        { label: 'Code', render: (r) => <b>{r.code}</b> },
        { label: 'Discount', render: (r) => (r.type === 'percent' ? r.value + '%' : money(r.value)) },
        { label: 'Min order', render: (r) => money(r.minOrder) },
        { label: 'Expires', render: (r) => (r.expires ? fmtDate(r.expires) : '—') },
        { label: 'On/Off', render: (r) => <Tick collection="coupons" row={r} /> },
      ]}
      beforeSave={(v) => ({ ...v, code: String(v.code).trim().toUpperCase().replace(/\s+/g, '') })}
      fields={[
        { name: 'code', label: 'Coupon code', required: true },
        { name: 'type', label: 'Type', type: 'select', allowEmpty: false, options: [{ value: 'percent', label: 'Percent (%)' }, { value: 'fixed', label: 'Fixed amount' }] },
        { name: 'value', label: 'Discount value', type: 'number', required: true },
        { name: 'minOrder', label: 'Minimum order', type: 'number' },
        { name: 'maxDiscount', label: 'Maximum discount (for %; 0 = no limit)', type: 'number' },
        { name: 'expires', label: 'Expiry (optional)', type: 'date' },
        { name: 'active', type: 'checkbox', label: '', checkLabel: 'Enabled' },
      ]}
    />
  )
}

/* ================= delivery charge (admin decides, customers see it at checkout) ================= */
function ZoneRow({ z, onChange, onDelete, canDelete }) {
  const [name, setName] = useState(z.name)
  const [charge, setCharge] = useState(String(z.charge))
  return (
    <tr>
      <td><input className="cell wide" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== z.name && onChange({ name: name.trim() })} /></td>
      <td><input className="cell" type="number" min="0" value={charge} onChange={(e) => setCharge(e.target.value)} onBlur={() => +charge !== z.charge && onChange({ charge: Math.max(0, +charge || 0) })} /></td>
      <td><label className="tickwrap"><input type="checkbox" className="tick" checked={z.active !== false} onChange={(e) => onChange({ active: e.target.checked })} /><span>{z.active !== false ? 'On' : 'Close'}</span></label></td>
      <td>{canDelete && <button className="mini del" onClick={onDelete}>Delete</button>}</td>
    </tr>
  )
}

export function DeliveryZones() {
  const { db, update, notify } = useStore()
  const zones = db.settings.deliveryZones
  const [free, setFree] = useState(String(db.settings.freeDeliveryOver || 0))
  const patch = (id, v) => update((d) => { d.settings.deliveryZones = d.settings.deliveryZones.map((z) => (z.id === id ? { ...z, ...v } : z)) })
  const add = () => update((d) => { d.settings.deliveryZones.push({ id: 'z-' + uid(), name: 'New area', charge: 60, active: true }) })
  const del = (z) => {
    if (zones.length <= 1) return notify('Keep at least one delivery area', 'error')
    if (confirm(`"${z.name}" Delete?`)) update((d) => { d.settings.deliveryZones = d.settings.deliveryZones.filter((x) => x.id !== z.id) })
  }
  return (
    <>
      <div className="pagehead"><h2>Delivery Charge / Delivery charge</h2><button className="btn" onClick={add}>+ New area</button></div>
      <div className="notice box">
        Customers choose from these areas and charges at checkout. Changes save when you click outside the field.
        Turn an area off to pause delivery there. To change one order’s charge, open it in Online Orders.
      </div>
      <div className="tablecard">
        <table>
          <thead><tr><th>Area name</th><th>Charge</th><th>On/Off</th><th></th></tr></thead>
          <tbody>
            {zones.map((z) => <ZoneRow key={z.id + z.name + z.charge} z={z} onChange={(v) => patch(z.id, v)} onDelete={() => del(z)} canDelete={zones.length > 1} />)}
          </tbody>
        </table>
      </div>
      <div className="tablecard setcard" style={{ marginTop: 12 }}>
        <h3>free delivery</h3>
        <div className="toolbar" style={{ padding: 0 }}>
          <span style={{ fontSize: 12 }}>Free delivery for orders of at least:</span>
          <input className="cell" type="number" min="0" value={free} onChange={(e) => setFree(e.target.value)}
            onBlur={() => update((d) => { d.settings.freeDeliveryOver = Math.max(0, +free || 0) })} />
          <span className="hint">0 turns off free delivery</span>
        </div>
      </div>
    </>
  )
}

/* ================= payment methods (admin switches on/off, customers see only the active ones) ================= */
function PayRow({ m, onChange, onDelete }) {
  const [label, setLabel] = useState(m.label)
  const [number, setNumber] = useState(m.number || '')
  const [note, setNote] = useState(m.note || '')
  const isCod = m.id === 'cod'
  return (
    <tr>
      <td><label className="tickwrap"><input type="checkbox" className="tick" checked={!!m.enabled} onChange={(e) => onChange({ enabled: e.target.checked })} /><span>{m.enabled ? 'On' : 'Close'}</span></label></td>
      <td><input className="cell wide" value={label} onChange={(e) => setLabel(e.target.value)} onBlur={() => label.trim() && label !== m.label && onChange({ label: label.trim() })} /></td>
      <td>{isCod ? <span className="muted">—</span> : <input className="cell" placeholder="01XXXXXXXXX" value={number} onChange={(e) => setNumber(e.target.value)} onBlur={() => number !== (m.number || '') && onChange({ number: number.trim() })} />}</td>
      <td><input className="cell wide" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (m.note || '') && onChange({ note })} /></td>
      <td>{isCod ? <span className="muted">—</span> : <label className="tickwrap"><input type="checkbox" className="tick" checked={!!m.needsTrx} onChange={(e) => onChange({ needsTrx: e.target.checked })} /><span>required</span></label>}</td>
      <td>{!isCod && <button className="mini del" onClick={onDelete}>Delete</button>}</td>
    </tr>
  )
}

export function PaymentMethods() {
  const { db, update } = useStore()
  const list = db.settings.paymentMethods
  const patch = (id, v) => update((d) => { d.settings.paymentMethods = d.settings.paymentMethods.map((m) => (m.id === id ? { ...m, ...v } : m)) })
  const add = () => update((d) => { d.settings.paymentMethods.push({ id: 'pm-' + uid(), label: 'Rocket', enabled: false, number: '', note: 'Send Money then enter the TrxID', needsTrx: true }) })
  const del = (m) => { if (confirm(`"${m.label}" Delete?`)) update((d) => { d.settings.paymentMethods = d.settings.paymentMethods.filter((x) => x.id !== m.id) }) }
  const anyOn = list.some((m) => m.enabled)
  return (
    <>
      <div className="pagehead"><h2>Payment Methods / Payment method</h2><button className="btn" onClick={add}>+ New method</button></div>
      <div className="notice box">
        Customers see only the ticked methods. For bKash/Nagad enter your number; with “TrxID required” they must give the transaction ID.
        {!anyOn && <b style={{ color: '#bd3445' }}> ⚠ No method is enabled — customers cannot order.</b>}
      </div>
      <div className="tablecard">
        <table>
          <thead><tr><th>On/Off</th><th>Name</th><th>Your number</th><th>Instructions for the customer</th><th>TrxID</th><th></th></tr></thead>
          <tbody>{list.map((m) => <PayRow key={m.id + m.label + m.number + m.note + m.enabled} m={m} onChange={(v) => patch(m.id, v)} onDelete={() => del(m)} />)}</tbody>
        </table>
      </div>
    </>
  )
}
