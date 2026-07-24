import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  Panel,
  SuccessBanner,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, type FieldErrors } from '../../lib/form'
import { when } from '../../lib/format'

type Payload = {
  settings: Record<string, string | number | boolean>
  grouped: Record<string, string | number | boolean>
  summary: {
    total_keys: number
    customized: number
    session_timeout_minutes: number
    max_login_attempts: number
    require_mfa_platform: boolean
    ip_allowlist_enabled: boolean
    password_min_length: number
  }
  related: { label: string; to: string; live: boolean }[]
  generated_at?: string
}

type FormState = {
  session_timeout_minutes: string
  idle_logout_minutes: string
  max_login_attempts: string
  lockout_minutes: string
  password_min_length: string
  require_uppercase: boolean
  require_number: boolean
  require_special: boolean
  require_mfa_platform: boolean
  force_https: boolean
  allow_remember_me: boolean
  audit_retention_days: string
  ip_allowlist_enabled: boolean
  ip_allowlist: string
}

function fromGrouped(g: Record<string, string | number | boolean>): FormState {
  return {
    session_timeout_minutes: String(g.session_timeout_minutes ?? 120),
    idle_logout_minutes: String(g.idle_logout_minutes ?? 60),
    max_login_attempts: String(g.max_login_attempts ?? 5),
    lockout_minutes: String(g.lockout_minutes ?? 15),
    password_min_length: String(g.password_min_length ?? 8),
    require_uppercase: Boolean(g.require_uppercase),
    require_number: Boolean(g.require_number),
    require_special: Boolean(g.require_special),
    require_mfa_platform: Boolean(g.require_mfa_platform),
    force_https: Boolean(g.force_https),
    allow_remember_me: Boolean(g.allow_remember_me),
    audit_retention_days: String(g.audit_retention_days ?? 365),
    ip_allowlist_enabled: Boolean(g.ip_allowlist_enabled),
    ip_allowlist: String(g.ip_allowlist ?? ''),
  }
}

export function PlatformSecuritySettingsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<Payload['summary'] | null>(null)
  const [related, setRelated] = useState<Payload['related']>([])
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(fromGrouped({}))
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const apply = useCallback((data: Payload) => {
    setSummary(data.summary)
    setRelated(data.related || [])
    setForm(fromGrouped(data.grouped || {}))
    setGeneratedAt(data.generated_at || null)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      apply(await apiRef.current.get<Payload>('/platform/settings/security'))
      setError(null)
      setFieldErrors({})
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load security settings')
    } finally {
      setLoading(false)
    }
  }, [apply])

  useEffect(() => {
    void load()
  }, [load])

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setFieldErrors((e) => ({ ...e, [key]: '' }))
  }

  function validate() {
    const n = (v: string) => Number(v)
    return collectErrors({
      session_timeout_minutes:
        n(form.session_timeout_minutes) >= 15 ? [] : ['Must be at least 15 minutes'],
      idle_logout_minutes: n(form.idle_logout_minutes) >= 5 ? [] : ['Must be at least 5 minutes'],
      max_login_attempts: n(form.max_login_attempts) >= 3 ? [] : ['Must be at least 3'],
      password_min_length: n(form.password_min_length) >= 6 ? [] : ['Must be at least 6'],
      audit_retention_days: n(form.audit_retention_days) >= 30 ? [] : ['Must be at least 30 days'],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const data = await api.put<Payload>('/platform/settings/security', {
        security: {
          session_timeout_minutes: Number(form.session_timeout_minutes),
          idle_logout_minutes: Number(form.idle_logout_minutes),
          max_login_attempts: Number(form.max_login_attempts),
          lockout_minutes: Number(form.lockout_minutes),
          password_min_length: Number(form.password_min_length),
          require_uppercase: form.require_uppercase,
          require_number: form.require_number,
          require_special: form.require_special,
          require_mfa_platform: form.require_mfa_platform,
          force_https: form.force_https,
          allow_remember_me: form.allow_remember_me,
          audit_retention_days: Number(form.audit_retention_days),
          ip_allowlist_enabled: form.ip_allowlist_enabled,
          ip_allowlist: form.ip_allowlist.trim(),
        },
      })
      apply(data)
      setSuccess('Security settings saved.')
      setError(null)
      setFieldErrors({})
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function onReset() {
    setBusy(true)
    setConfirmReset(false)
    try {
      apply(await api.post<Payload>('/platform/settings/security/reset'))
      setSuccess('Security settings restored to defaults.')
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Reset failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Settings</p>
              <Badge tone="neutral">Access & hardening</Badge>
              {summary?.require_mfa_platform ? <Badge tone="brand">MFA required</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Security
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Platform authentication hardening — session lifetime, lockouts, password policy, MFA, and IP
              allowlisting for Super Admin access.
            </p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/audit/logins"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Login history
            </Link>
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Session" value={`${summary?.session_timeout_minutes ?? '—'}m`} hint="Absolute timeout" tone="brand" />
        <Kpi label="Lockout after" value={String(summary?.max_login_attempts ?? '—')} hint="Failed login attempts" />
        <Kpi
          label="Password min"
          value={`${summary?.password_min_length ?? '—'} chars`}
          hint="Minimum length"
          tone="ok"
        />
        <Kpi
          label="IP allowlist"
          value={summary?.ip_allowlist_enabled ? 'On' : 'Off'}
          hint={summary?.require_mfa_platform ? 'MFA required for platform' : 'MFA optional'}
          tone={summary?.ip_allowlist_enabled ? 'warn' : 'neutral'}
        />
      </section>

      <RelatedLinks items={related} />

      <form onSubmit={onSave} className="space-y-4" noValidate>
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <h2 className="font-display text-lg font-semibold">Sessions & lockouts</h2>
            <p className="mt-1 text-sm text-ink-muted">How long platform sessions last and when accounts lock.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Field label="Session timeout (minutes)" error={fieldErrors.session_timeout_minutes}>
                <Input
                  type="number"
                  min={15}
                  disabled={busy || loading}
                  value={form.session_timeout_minutes}
                  onChange={(e) => setField('session_timeout_minutes', e.target.value)}
                />
              </Field>
              <Field label="Idle logout (minutes)" error={fieldErrors.idle_logout_minutes}>
                <Input
                  type="number"
                  min={5}
                  disabled={busy || loading}
                  value={form.idle_logout_minutes}
                  onChange={(e) => setField('idle_logout_minutes', e.target.value)}
                />
              </Field>
              <Field label="Max login attempts" error={fieldErrors.max_login_attempts}>
                <Input
                  type="number"
                  min={3}
                  disabled={busy || loading}
                  value={form.max_login_attempts}
                  onChange={(e) => setField('max_login_attempts', e.target.value)}
                />
              </Field>
              <Field label="Lockout duration (minutes)">
                <Input
                  type="number"
                  min={1}
                  disabled={busy || loading}
                  value={form.lockout_minutes}
                  onChange={(e) => setField('lockout_minutes', e.target.value)}
                />
              </Field>
              <Field label="Audit retention (days)" error={fieldErrors.audit_retention_days}>
                <Input
                  type="number"
                  min={30}
                  disabled={busy || loading}
                  value={form.audit_retention_days}
                  onChange={(e) => setField('audit_retention_days', e.target.value)}
                />
              </Field>
            </div>
            <div className="mt-4 space-y-3">
              <ToggleRow
                label="Allow remember me"
                hint="Persist platform sessions across browser restarts"
                checked={form.allow_remember_me}
                disabled={busy || loading}
                onChange={(v) => setField('allow_remember_me', v)}
              />
              <ToggleRow
                label="Force HTTPS"
                hint="Redirect insecure platform admin requests to HTTPS"
                checked={form.force_https}
                disabled={busy || loading}
                onChange={(v) => setField('force_https', v)}
              />
            </div>
          </Panel>

          <Panel>
            <h2 className="font-display text-lg font-semibold">Password & MFA</h2>
            <p className="mt-1 text-sm text-ink-muted">Rules applied when platform users set or change passwords.</p>
            <div className="mt-5">
              <Field label="Minimum password length" error={fieldErrors.password_min_length}>
                <Input
                  type="number"
                  min={6}
                  disabled={busy || loading}
                  value={form.password_min_length}
                  onChange={(e) => setField('password_min_length', e.target.value)}
                />
              </Field>
            </div>
            <div className="mt-4 space-y-3">
              <ToggleRow
                label="Require uppercase letter"
                hint="At least one A–Z character"
                checked={form.require_uppercase}
                disabled={busy || loading}
                onChange={(v) => setField('require_uppercase', v)}
              />
              <ToggleRow
                label="Require number"
                hint="At least one digit"
                checked={form.require_number}
                disabled={busy || loading}
                onChange={(v) => setField('require_number', v)}
              />
              <ToggleRow
                label="Require special character"
                hint="Symbol such as ! @ # $"
                checked={form.require_special}
                disabled={busy || loading}
                onChange={(v) => setField('require_special', v)}
              />
              <ToggleRow
                label="Require MFA for platform users"
                hint="Enforce multi-factor authentication for Super Admin accounts"
                checked={form.require_mfa_platform}
                disabled={busy || loading}
                onChange={(v) => setField('require_mfa_platform', v)}
              />
            </div>
          </Panel>
        </div>

        <Panel>
          <h2 className="font-display text-lg font-semibold">IP allowlist</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Optionally restrict platform console access to trusted addresses (one IP or CIDR per line).
          </p>
          <div className="mt-5 space-y-4">
            <ToggleRow
              label="Enable IP allowlist"
              hint="When on, only listed addresses can reach the platform admin API"
              checked={form.ip_allowlist_enabled}
              disabled={busy || loading}
              onChange={(v) => setField('ip_allowlist_enabled', v)}
              danger
            />
            <Field label="Allowed IPs">
              <textarea
                disabled={busy || loading || !form.ip_allowlist_enabled}
                className="min-h-[120px] w-full rounded-xl border border-line bg-white px-3 py-2 font-mono text-sm text-ink outline-none focus:border-brand"
                placeholder={'127.0.0.1\n203.0.113.0/24'}
                value={form.ip_allowlist}
                onChange={(e) => setField('ip_allowlist', e.target.value)}
              />
            </Field>
          </div>
        </Panel>

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Save changes</h2>
              <p className="mt-0.5 text-sm text-ink-muted">Updates are audited in the platform activity log.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" disabled={busy || loading} onClick={() => setConfirmReset(true)}>
                Reset to defaults
              </Button>
              <Button type="submit" disabled={busy || loading}>
                {busy ? 'Saving…' : 'Save security'}
              </Button>
            </div>
          </div>
        </Panel>
      </form>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => void onReset()}
        title="Reset security settings?"
        message="This restores password, session, MFA, and allowlist settings to factory defaults."
        confirmLabel="Reset settings"
      />
    </div>
  )
}

function RelatedLinks({ items }: { items: { label: string; to: string; live: boolean }[] }) {
  if (!items.length) return null
  return (
    <Panel>
      <h2 className="font-display text-lg font-semibold">Related settings</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) =>
          item.live ? (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-xl border border-line bg-surface/50 px-4 py-3 transition hover:border-brand/40 hover:bg-white"
            >
              <p className="font-semibold text-ink">{item.label}</p>
              <p className="mt-0.5 text-xs text-ink-muted">Open</p>
            </Link>
          ) : (
            <div key={item.to} className="rounded-xl border border-dashed border-line px-4 py-3 opacity-70">
              <p className="font-semibold">{item.label}</p>
              <p className="mt-0.5 text-xs text-ink-muted">Coming soon</p>
            </div>
          ),
        )}
      </div>
    </Panel>
  )
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
  danger,
}: {
  label: string
  hint: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
  danger?: boolean
}) {
  return (
    <label
      className={`flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line px-4 py-3 ${
        disabled ? 'opacity-60' : 'hover:bg-surface/60'
      }`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span className="mt-0.5 block text-xs text-ink-muted">{hint}</span>
      </span>
      <input
        type="checkbox"
        className={`mt-1 h-4 w-4 rounded border-line ${danger ? 'accent-rose-600' : 'accent-brand'}`}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string
  value: string
  hint: string
  tone?: 'ok' | 'warn' | 'danger' | 'brand' | 'neutral'
}) {
  const bar =
    tone === 'ok'
      ? 'border-l-emerald-500'
      : tone === 'warn'
        ? 'border-l-amber-500'
        : tone === 'danger'
          ? 'border-l-rose-500'
          : tone === 'brand'
            ? 'border-l-brand'
            : 'border-l-line'
  return (
    <div
      className={`rounded-2xl border border-line border-l-4 ${bar} bg-panel px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
