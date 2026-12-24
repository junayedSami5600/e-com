import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../lib/store'

// One login page for everybody: customers go to their account, the shop owner (admin email + password) goes to the admin panel.
export default function Login() {
  const { auth, login, register, notify } = useStore()
  const nav = useNavigate()
  const loc = useLocation()
  const [sp] = useSearchParams()
  const next = sp.get('next') || ''
  const [mode, setMode] = useState(loc.pathname === '/register' ? 'register' : 'login')
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', password2: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  if (auth.role === 'admin') return <Navigate to="/admin" replace />
  if (auth.role === 'user') return <Navigate to={next.startsWith('/') && !next.startsWith('/admin') ? next : '/account'} replace />

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (mode === 'register' && f.password !== f.password2) return setErr('Passwords do not match')
    setBusy(true)
    const r = mode === 'login' ? await login(f.email, f.password) : await register({ name: f.name, email: f.email, phone: f.phone, password: f.password })
    setBusy(false)
    if (!r.ok) return setErr(r.msg || 'Something went wrong')
    if (r.role === 'admin') nav('/admin', { replace: true })
    else {
      notify(mode === 'login' ? `Welcome, ${r.user.name}!` : 'Account created ✓')
      nav(next.startsWith('/') && !next.startsWith('/admin') ? next : '/account', { replace: true })
    }
  }

  return (
    <div className="wrap authwrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-tabs">
          <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => { setMode('login'); setErr('') }}>Log in</button>
          <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => { setMode('register'); setErr('') }}>New account</button>
        </div>
        <h2>{mode === 'login' ? 'Sign in to your account' : 'Create a new account'}</h2>
        {next === '/checkout' && <div className="auth-note">Log in to order — your cart items are saved.</div>}
        {mode === 'register' && <label>Your name<input value={f.name} onChange={set('name')} autoComplete="name" /></label>}
        <label>Email<input type="email" value={f.email} onChange={set('email')} autoComplete="email" inputMode="email" autoFocus /></label>
        {mode === 'register' && <label>Mobile number<input value={f.phone} onChange={set('phone')} placeholder="01XXXXXXXXX" inputMode="tel" autoComplete="tel" /></label>}
        <label>Password<input type="password" value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        {mode === 'register' && <label>Repeat password<input type="password" value={f.password2} onChange={set('password2')} autoComplete="new-password" /></label>}
        {err && <div className="auth-err">{err}</div>}
        <button className="btn-sf big" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
        <small className="muted" style={{ textAlign: 'center' }}>Forgot your password? Call us and we will give you a new one.</small>
        <Link to="/" className="auth-back">← Back to store</Link>
      </form>
    </div>
  )
}
