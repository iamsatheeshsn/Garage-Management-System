import type { FormEvent } from 'react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useTenantAuth } from '../auth/AuthContext'
import { Button, Field, Input } from '../components/ui'

type PasswordPolicy = {
  min_length: number
  require_uppercase: boolean
  require_number: boolean
  require_special: boolean
}

type FieldErrors = Record<string, string>

export function ChangePasswordPage() {
  const { api, slug, user } = useTenantAuth()
  const base = `/${slug}`

  const [policy, setPolicy] = useState<PasswordPolicy | null>(null)
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [logoutOther, setLogoutOther] = useState(true)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api
      .get<{ policy: PasswordPolicy }>('/customer/auth/password-policy')
      .then((res) => setPolicy(res.policy))
      .catch(() =>
        setPolicy({
          min_length: 8,
          require_uppercase: true,
          require_number: true,
          require_special: false,
        }),
      )
  }, [api])

  function validateLocal(): FieldErrors {
    const errs: FieldErrors = {}
    if (!currentPassword.trim()) errs.current_password = 'Current password is required.'
    if (!password.trim()) errs.password = 'New password is required.'
    if (!passwordConfirmation.trim()) errs.password_confirmation = 'Please confirm your new password.'
    if (password && passwordConfirmation && password !== passwordConfirmation) {
      errs.password_confirmation = 'Passwords do not match.'
    }
    if (policy && password) {
      if (password.length < policy.min_length) {
        errs.password = `Must be at least ${policy.min_length} characters.`
      } else if (policy.require_uppercase && !/[A-Z]/.test(password)) {
        errs.password = 'Must include an uppercase letter.'
      } else if (policy.require_number && !/[0-9]/.test(password)) {
        errs.password = 'Must include a number.'
      } else if (policy.require_special && !/[^A-Za-z0-9]/.test(password)) {
        errs.password = 'Must include a special character.'
      }
    }
    return errs
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validateLocal()
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await api.put<{ message: string }>('/customer/auth/password', {
        current_password: currentPassword,
        password,
        password_confirmation: passwordConfirmation,
        logout_other_devices: logoutOther,
      })
      setSuccess(res.message || 'Password updated successfully.')
      setCurrentPassword('')
      setPassword('')
      setPasswordConfirmation('')
      setFieldErrors({})
    } catch (err) {
      if (err instanceof ApiError) {
        const next: FieldErrors = {}
        if (err.fields) {
          for (const [key, messages] of Object.entries(err.fields)) {
            if (messages?.[0]) next[key] = messages[0]
          }
        }
        setFieldErrors(next)
        setError(err.message)
      } else {
        setError('Failed to update password.')
      }
    } finally {
      setBusy(false)
    }
  }

  const hints: string[] = []
  if (policy) {
    hints.push(`At least ${policy.min_length} characters`)
    if (policy.require_uppercase) hints.push('one uppercase letter')
    if (policy.require_number) hints.push('one number')
    if (policy.require_special) hints.push('one special character')
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Change password</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-muted">
            Update the password for {user?.email || 'your account'}. Choose something strong you do not reuse elsewhere.
          </p>
        </div>
        <Link
          to={base}
          className="inline-flex items-center justify-center rounded-xl border border-line bg-white/85 px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-white"
        >
          Back to home
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <form
          onSubmit={onSubmit}
          noValidate
          className="rounded-2xl border border-line/80 bg-panel/80 p-5 shadow-[0_1px_2px_rgba(18,26,31,0.04)] backdrop-blur-md md:p-6"
        >
          {error ? (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-sm text-danger">
              {error}
            </div>
          ) : null}
          {success ? (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-sm text-ok">
              {success}
            </div>
          ) : null}

          {hints.length > 0 ? (
            <p className="mb-5 rounded-xl border border-line bg-surface/55 px-3.5 py-2.5 text-xs text-ink-muted">
              Password policy: {hints.join(' · ')}.
            </p>
          ) : null}

          <div className="space-y-4">
            <div>
              <Field label="Current password">
                <Input
                  type="password"
                  autoComplete="current-password"
                  disabled={busy}
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value)
                    setFieldErrors((f) => ({ ...f, current_password: '' }))
                  }}
                  aria-invalid={Boolean(fieldErrors.current_password)}
                />
              </Field>
              {fieldErrors.current_password ? (
                <p className="mt-1.5 text-xs text-danger">{fieldErrors.current_password}</p>
              ) : null}
            </div>

            <div>
              <Field label="New password">
                <Input
                  type="password"
                  autoComplete="new-password"
                  disabled={busy}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setFieldErrors((f) => ({ ...f, password: '' }))
                  }}
                  aria-invalid={Boolean(fieldErrors.password)}
                />
              </Field>
              {fieldErrors.password ? <p className="mt-1.5 text-xs text-danger">{fieldErrors.password}</p> : null}
            </div>

            <div>
              <Field label="Confirm new password">
                <Input
                  type="password"
                  autoComplete="new-password"
                  disabled={busy}
                  value={passwordConfirmation}
                  onChange={(e) => {
                    setPasswordConfirmation(e.target.value)
                    setFieldErrors((f) => ({ ...f, password_confirmation: '' }))
                  }}
                  aria-invalid={Boolean(fieldErrors.password_confirmation)}
                />
              </Field>
              {fieldErrors.password_confirmation ? (
                <p className="mt-1.5 text-xs text-danger">{fieldErrors.password_confirmation}</p>
              ) : null}
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white/60 px-3.5 py-3 hover:bg-white/90">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
                checked={logoutOther}
                disabled={busy}
                onChange={(e) => setLogoutOther(e.target.checked)}
              />
              <span>
                <span className="block text-sm font-semibold text-ink">Sign out other devices</span>
                <span className="block text-xs text-ink-muted">
                  Revoke all portal sessions except this one after the password change.
                </span>
              </span>
            </label>
          </div>

          <div className="mt-6 flex flex-wrap gap-3 border-t border-line/70 pt-5">
            <Button type="submit" disabled={busy} className="min-w-[10rem]">
              {busy ? 'Updating…' : 'Update password'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setCurrentPassword('')
                setPassword('')
                setPasswordConfirmation('')
                setFieldErrors({})
                setError(null)
                setSuccess(null)
              }}
            >
              Clear
            </Button>
          </div>
        </form>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
            <h2 className="font-display text-lg font-semibold text-ink">Account</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-3 border-b border-line/60 pb-3">
                <dt className="text-ink-muted">Name</dt>
                <dd className="text-right font-semibold text-ink">
                  {user?.customer?.display_name || user?.name || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Email</dt>
                <dd className="text-right font-semibold text-ink">{user?.email || '—'}</dd>
              </div>
            </dl>
          </div>
          <div className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
            <h2 className="font-display text-lg font-semibold text-ink">Security tips</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink-muted">
              <li>Use a unique password for this garage portal.</li>
              <li>Never share your login with workshop staff or friends.</li>
              <li>Change your password if you used a shared device.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
