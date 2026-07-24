import type { FormEvent } from 'react'
import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import { Button, ErrorBanner, Field, Input, Modal, SuccessBanner } from './ui'
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'

type PasswordPolicy = {
  min_length: number
  require_uppercase: boolean
  require_number: boolean
  require_special: boolean
}

type ChangePasswordModalProps = {
  open: boolean
  onClose: () => void
}

export function ChangePasswordModal({ open, onClose }: ChangePasswordModalProps) {
  const api = useApi()
  const { realm } = useAuth()
  const base = realm === 'platform' ? '/platform/auth' : '/staff/auth'

  const [policy, setPolicy] = useState<PasswordPolicy | null>(null)
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [logoutOther, setLogoutOther] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setCurrentPassword('')
    setPassword('')
    setPasswordConfirmation('')
    setLogoutOther(false)
    setFieldErrors({})
    setError(null)
    setSuccess(null)
    void api
      .get<{ policy: PasswordPolicy }>(`${base}/password-policy`)
      .then((res) => setPolicy(res.policy))
      .catch(() =>
        setPolicy({
          min_length: 8,
          require_uppercase: true,
          require_number: true,
          require_special: false,
        }),
      )
  }, [open, base])

  function validateLocal() {
    const errs = collectErrors({
      current_password: [required(currentPassword, 'Current password')],
      password: [required(password, 'New password')],
      password_confirmation: [required(passwordConfirmation, 'Confirm password')],
    })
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
    if (hasErrors(errs)) return

    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      await api.put<{ message: string }>(`${base}/password`, {
        current_password: currentPassword,
        password,
        password_confirmation: passwordConfirmation,
        logout_other_devices: logoutOther,
      })
      setSuccess('Password updated successfully.')
      setCurrentPassword('')
      setPassword('')
      setPasswordConfirmation('')
      setFieldErrors({})
      window.setTimeout(() => onClose(), 900)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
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
    <Modal open={open} onClose={onClose} title="Change password">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <ErrorBanner message={error} />
        <SuccessBanner message={success} />
        <p className="text-sm text-ink-muted">
          Update the password for your signed-in account. Use a strong password you do not reuse elsewhere.
        </p>
        {hints.length > 0 ? (
          <p className="rounded-xl border border-line bg-surface/60 px-3 py-2 text-xs text-ink-muted">
            Policy: {hints.join(' · ')}.
          </p>
        ) : null}

        <Field label="Current password" required error={fieldErrors.current_password}>
          <Input
            type="password"
            autoComplete="current-password"
            disabled={busy}
            invalid={Boolean(fieldErrors.current_password)}
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value)
              setFieldErrors((f) => ({ ...f, current_password: '' }))
            }}
          />
        </Field>
        <Field label="New password" required error={fieldErrors.password}>
          <Input
            type="password"
            autoComplete="new-password"
            disabled={busy}
            invalid={Boolean(fieldErrors.password)}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setFieldErrors((f) => ({ ...f, password: '' }))
            }}
          />
        </Field>
        <Field label="Confirm new password" required error={fieldErrors.password_confirmation}>
          <Input
            type="password"
            autoComplete="new-password"
            disabled={busy}
            invalid={Boolean(fieldErrors.password_confirmation)}
            value={passwordConfirmation}
            onChange={(e) => {
              setPasswordConfirmation(e.target.value)
              setFieldErrors((f) => ({ ...f, password_confirmation: '' }))
            }}
          />
        </Field>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-2.5 hover:bg-surface/60">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-brand"
            checked={logoutOther}
            disabled={busy}
            onChange={(e) => setLogoutOther(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-semibold text-ink">Sign out other devices</span>
            <span className="block text-xs text-ink-muted">Revoke all sessions except this one</span>
          </span>
        </label>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Updating…' : 'Update password'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
