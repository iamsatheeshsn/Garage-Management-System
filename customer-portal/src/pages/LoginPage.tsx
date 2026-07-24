import type { FormEvent } from 'react'
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useTenantAuth } from '../auth/AuthContext'
import { Button, ErrorBanner, Field, Input } from '../components/ui'

export function LoginPage() {
  const { slug, tenant, token, loading, tenantError, login } = useTenantAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('customer@demo.local')
  const [password, setPassword] = useState('password')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!loading && token) return <Navigate to={`/${slug}`} replace />

  if (loading) {
    return (
      <div className="login-photo-bg flex min-h-screen items-center justify-center text-white/80">
        Loading garage…
      </div>
    )
  }

  if (tenantError || !tenant) {
    return (
      <div className="login-photo-bg flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-white/20 bg-panel/85 p-8 text-center shadow-lg backdrop-blur-xl">
          <h1 className="font-display text-2xl font-semibold">Garage not found</h1>
          <p className="mt-2 text-sm text-ink-muted">
            {tenantError || 'Check the URL slug.'} Use a link like{' '}
            <code className="text-ink">/demo/login</code>.
          </p>
        </div>
      </div>
    )
  }

  const brand = tenant.trade_name || tenant.legal_name

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(email, password)
      navigate(`/${slug}`, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-photo-bg flex min-h-screen items-center justify-center p-4 sm:p-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-white/20 bg-panel/80 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.55)] backdrop-blur-xl md:grid-cols-[1.05fr_0.95fr]">
        <aside className="relative hidden overflow-hidden bg-forest/75 px-10 py-12 text-white md:flex md:flex-col md:justify-between">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(196,92,38,0.28),_transparent_55%)]" />
          <div className="relative">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/55">Customer portal</p>
            <h1 className="mt-6 max-w-md font-display text-4xl font-semibold leading-[1.05] tracking-tight md:text-5xl">
              {brand}
            </h1>
            <p className="mt-5 max-w-sm text-base leading-relaxed text-white/75">
              Book service, follow workshop progress, and keep invoices for your vehicles in one secure place.
            </p>
          </div>
          <div className="relative space-y-3 text-sm text-white/60">
            <p>Appointments · Live job status · Invoices</p>
            <p className="font-mono text-xs text-white/45">Garage · {slug}</p>
          </div>
        </aside>

        <div className="bg-panel/70 px-6 py-8 backdrop-blur-md sm:px-10 sm:py-12">
          <div className="mb-8 md:hidden">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">Customer portal</p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-ink">{brand}</h1>
            <p className="mt-2 text-sm text-ink-muted">Sign in to manage service for your vehicles.</p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <h2 className="font-display text-2xl font-semibold text-ink">Sign in</h2>
            <p className="text-sm text-ink-muted">Use the email linked to your customer account.</p>
            <ErrorBanner message={error} />
            <Field label="Email">
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </Field>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Signing in…' : 'Continue to portal'}
            </Button>
            <p className="text-center text-xs text-ink-muted">Demo: customer@demo.local / password</p>
          </form>
        </div>
      </div>
    </div>
  )
}
