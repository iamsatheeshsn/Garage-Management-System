import type { FormEvent } from 'react'
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { Button, ErrorBanner, Field, Input } from '../components/ui'
import { collectErrors, email, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'

export function LoginPage() {
  const { login, token, loading, realm } = useAuth()
  const navigate = useNavigate()
  const [emailValue, setEmailValue] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)

  if (!loading && token) {
    return <Navigate to={realm === 'platform' ? '/platform' : '/'} replace />
  }

  function validate() {
    return collectErrors({
      email: [required(emailValue, 'Email'), email(emailValue)],
      password: [required(password, 'Password')],
    })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    setError(null)
    try {
      const next = await login({ email: emailValue, password })
      navigate(next === 'platform' ? '/platform' : '/', { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else {
        setError('Sign-in failed. Check your email and password.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-photo-bg flex min-h-screen items-center justify-center p-4 sm:p-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-white/20 bg-panel/85 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.55)] backdrop-blur-xl md:grid-cols-[1.05fr_0.95fr]">
        <aside className="relative hidden overflow-hidden bg-navy/80 px-10 py-12 text-white md:flex md:flex-col md:justify-between">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(196,92,38,0.28),_transparent_55%)]" />
          <div className="relative">
            <p className="font-display text-sm font-semibold uppercase tracking-[0.18em] text-orange-200/90">GMS</p>
            <h1 className="mt-4 font-display text-4xl font-semibold leading-tight">
              Garage Management
              <span className="mt-1 block text-brand">Control Center</span>
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/75">
              One secure sign-in for Platform Owners and garage staff. Your garage is selected automatically from your
              account.
            </p>
          </div>
          <ul className="relative space-y-3 text-sm text-white/70">
            <li className="flex gap-2">
              <span className="text-brand">•</span> Platform Owner — manage all tenants &amp; plans
            </li>
            <li className="flex gap-2">
              <span className="text-brand">•</span> Tenant Owner — full garage access across branches
            </li>
            <li className="flex gap-2">
              <span className="text-brand">•</span> Staff — access limited to assigned branches
            </li>
          </ul>
        </aside>

        <div className="bg-panel/70 px-6 py-8 backdrop-blur-md sm:px-10 sm:py-12">
          <div className="mb-8 md:hidden">
            <p className="font-display text-xs font-semibold uppercase tracking-[0.16em] text-brand">GMS</p>
            <h1 className="mt-2 font-display text-2xl font-semibold">Sign in</h1>
          </div>
          <div className="mb-6 hidden md:block">
            <h2 className="font-display text-2xl font-semibold text-ink">Welcome back</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Sign in with your work email. Garage staff are scoped to their own data after login.
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-3" noValidate>
            <ErrorBanner message={error} />
            <Field label="Email" required error={fieldErrors.email}>
              <Input
                type="email"
                invalid={Boolean(fieldErrors.email)}
                value={emailValue}
                onChange={(e) => {
                  setEmailValue(e.target.value)
                  setFieldErrors((f) => ({ ...f, email: '' }))
                }}
                autoComplete="username"
                placeholder="you@company.com"
              />
            </Field>
            <Field label="Password" required error={fieldErrors.password}>
              <Input
                type="password"
                invalid={Boolean(fieldErrors.password)}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setFieldErrors((f) => ({ ...f, password: '' }))
                }}
                autoComplete="current-password"
                placeholder="••••••••"
              />
            </Field>
            <Button type="submit" className="mt-2 w-full py-2.5" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <div className="mt-8 rounded-2xl border border-line bg-white/60 p-4 text-xs text-ink-muted backdrop-blur-sm">
            <p className="font-semibold text-ink">Demo credentials</p>
            <p className="mt-2">
              Platform: <code className="text-ink">platform@gms.local</code> /{' '}
              <code className="text-ink">Password123</code>
            </p>
            <p className="mt-1">
              Garage owner: <code className="text-ink">owner@demo.local</code> /{' '}
              <code className="text-ink">Password123</code>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
