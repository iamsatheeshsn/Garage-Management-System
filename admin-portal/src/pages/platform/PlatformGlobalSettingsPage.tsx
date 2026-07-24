import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  Select,
  SuccessBanner,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import {
  collectErrors,
  email,
  hasErrors,
  mapApiFieldErrors,
  required,
  type FieldErrors,
} from '../../lib/form'
import { when } from '../../lib/format'

type SettingsFlat = Record<string, string | number | boolean>

type Payload = {
  settings: SettingsFlat
  grouped: {
    platform: Record<string, string | number | boolean>
    defaults: Record<string, string | number | boolean>
    operations: Record<string, string | number | boolean>
    notifications: Record<string, string | number | boolean>
  }
  defaults: SettingsFlat
  options: {
    timezones: string[]
    currencies: string[]
    locales: { code: string; label: string }[]
  }
  summary: {
    total_keys: number
    customized: number
    maintenance_mode: boolean
    allow_new_tenants: boolean
    default_trial_days: number
    product_name: string
  }
  related: { label: string; to: string; live: boolean }[]
  generated_at?: string
}

type FormState = {
  'platform.product_name': string
  'platform.legal_name': string
  'platform.tagline': string
  'platform.support_email': string
  'platform.support_phone': string
  'platform.website_url': string
  'defaults.timezone': string
  'defaults.currency_code': string
  'defaults.locale': string
  'operations.maintenance_mode': boolean
  'operations.maintenance_message': string
  'operations.allow_new_tenants': boolean
  'operations.default_trial_days': string
  'operations.require_email_verification': boolean
  'notifications.alert_email': string
  'notifications.notify_on_new_tenant': boolean
  'notifications.notify_on_payment_failed': boolean
  'notifications.notify_on_trial_expiring': boolean
}

const emptyForm = (): FormState => ({
  'platform.product_name': '',
  'platform.legal_name': '',
  'platform.tagline': '',
  'platform.support_email': '',
  'platform.support_phone': '',
  'platform.website_url': '',
  'defaults.timezone': 'Asia/Kolkata',
  'defaults.currency_code': 'INR',
  'defaults.locale': 'en',
  'operations.maintenance_mode': false,
  'operations.maintenance_message': '',
  'operations.allow_new_tenants': true,
  'operations.default_trial_days': '14',
  'operations.require_email_verification': false,
  'notifications.alert_email': '',
  'notifications.notify_on_new_tenant': true,
  'notifications.notify_on_payment_failed': true,
  'notifications.notify_on_trial_expiring': true,
})

function fromSettings(s: SettingsFlat): FormState {
  return {
    'platform.product_name': String(s['platform.product_name'] ?? ''),
    'platform.legal_name': String(s['platform.legal_name'] ?? ''),
    'platform.tagline': String(s['platform.tagline'] ?? ''),
    'platform.support_email': String(s['platform.support_email'] ?? ''),
    'platform.support_phone': String(s['platform.support_phone'] ?? ''),
    'platform.website_url': String(s['platform.website_url'] ?? ''),
    'defaults.timezone': String(s['defaults.timezone'] ?? 'Asia/Kolkata'),
    'defaults.currency_code': String(s['defaults.currency_code'] ?? 'INR'),
    'defaults.locale': String(s['defaults.locale'] ?? 'en'),
    'operations.maintenance_mode': Boolean(s['operations.maintenance_mode']),
    'operations.maintenance_message': String(s['operations.maintenance_message'] ?? ''),
    'operations.allow_new_tenants': Boolean(s['operations.allow_new_tenants']),
    'operations.default_trial_days': String(s['operations.default_trial_days'] ?? 14),
    'operations.require_email_verification': Boolean(s['operations.require_email_verification']),
    'notifications.alert_email': String(s['notifications.alert_email'] ?? ''),
    'notifications.notify_on_new_tenant': Boolean(s['notifications.notify_on_new_tenant']),
    'notifications.notify_on_payment_failed': Boolean(s['notifications.notify_on_payment_failed']),
    'notifications.notify_on_trial_expiring': Boolean(s['notifications.notify_on_trial_expiring']),
  }
}

export function PlatformGlobalSettingsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<Payload['summary'] | null>(null)
  const [options, setOptions] = useState<Payload['options'] | null>(null)
  const [related, setRelated] = useState<Payload['related']>([])
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const applyPayload = useCallback((data: Payload) => {
    setSummary(data.summary)
    setOptions(data.options)
    setRelated(data.related || [])
    setForm(fromSettings(data.settings))
    setGeneratedAt(data.generated_at || null)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiRef.current.get<Payload>('/platform/settings')
      applyPayload(data)
      setError(null)
      setFieldErrors({})
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load global settings')
    } finally {
      setLoading(false)
    }
  }, [applyPayload])

  useEffect(() => {
    void load()
  }, [load])

  const subtitle = useMemo(
    () =>
      'SaaS platform configuration — product identity, garage defaults, maintenance controls, and ops notifications for the whole fleet.',
    [],
  )

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setFieldErrors((errs) => ({ ...errs, [key]: '' }))
  }

  function validate() {
    return collectErrors({
      'platform.product_name': [required(form['platform.product_name'], 'Product name')],
      'platform.legal_name': [required(form['platform.legal_name'], 'Legal name')],
      'platform.support_email': form['platform.support_email']
        ? [email(form['platform.support_email'])]
        : [],
      'notifications.alert_email': form['notifications.alert_email']
        ? [email(form['notifications.alert_email'])]
        : [],
      'operations.default_trial_days': [
        Number.isFinite(Number(form['operations.default_trial_days'])) &&
        Number(form['operations.default_trial_days']) >= 0
          ? ''
          : 'Trial days must be a number ≥ 0',
      ].filter(Boolean) as string[],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return

    setBusy(true)
    try {
      const data = await api.put<Payload>('/platform/settings', {
        platform: {
          product_name: form['platform.product_name'].trim(),
          legal_name: form['platform.legal_name'].trim(),
          tagline: form['platform.tagline'].trim(),
          support_email: form['platform.support_email'].trim() || null,
          support_phone: form['platform.support_phone'].trim(),
          website_url: form['platform.website_url'].trim(),
        },
        defaults: {
          timezone: form['defaults.timezone'],
          currency_code: form['defaults.currency_code'],
          locale: form['defaults.locale'],
        },
        operations: {
          maintenance_mode: form['operations.maintenance_mode'],
          maintenance_message: form['operations.maintenance_message'].trim(),
          allow_new_tenants: form['operations.allow_new_tenants'],
          default_trial_days: Number(form['operations.default_trial_days']) || 0,
          require_email_verification: form['operations.require_email_verification'],
        },
        notifications: {
          alert_email: form['notifications.alert_email'].trim() || null,
          notify_on_new_tenant: form['notifications.notify_on_new_tenant'],
          notify_on_payment_failed: form['notifications.notify_on_payment_failed'],
          notify_on_trial_expiring: form['notifications.notify_on_trial_expiring'],
        },
      })
      applyPayload(data)
      setFieldErrors({})
      setSuccess('Global settings saved.')
      setError(null)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else {
        setError('Save failed')
      }
    } finally {
      setBusy(false)
    }
  }

  async function onReset() {
    setBusy(true)
    setConfirmReset(false)
    try {
      const data = await api.post<Payload>('/platform/settings/reset')
      applyPayload(data)
      setSuccess('Settings restored to platform defaults.')
      setError(null)
      setFieldErrors({})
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
              <Badge tone="neutral">Platform-wide</Badge>
              {summary?.maintenance_mode ? <Badge tone="danger">Maintenance on</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Global Settings
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/settings/rbac"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              RBAC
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
        <Kpi label="Product" value={summary?.product_name || '—'} hint="Public platform name" tone="brand" />
        <Kpi
          label="Customized"
          value={`${summary?.customized ?? 0}/${summary?.total_keys ?? 0}`}
          hint="Keys changed from defaults"
        />
        <Kpi
          label="New garages"
          value={summary?.allow_new_tenants ? 'Open' : 'Closed'}
          hint={summary?.allow_new_tenants ? 'Provisioning allowed' : 'Sign-ups paused'}
          tone={summary?.allow_new_tenants ? 'ok' : 'warn'}
        />
        <Kpi
          label="Default trial"
          value={`${summary?.default_trial_days ?? 0}d`}
          hint="Days for new tenants"
          tone="warn"
        />
      </section>

      {related.length > 0 ? (
        <Panel>
          <h2 className="font-display text-lg font-semibold">Related settings</h2>
          <p className="mt-0.5 text-sm text-ink-muted">Jump to other platform configuration areas</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {related.map((item) =>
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
                <div
                  key={item.to}
                  className="rounded-xl border border-dashed border-line bg-surface/30 px-4 py-3 opacity-70"
                >
                  <p className="font-semibold text-ink">{item.label}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">Coming soon</p>
                </div>
              ),
            )}
          </div>
        </Panel>
      ) : null}

      <form onSubmit={onSave} className="space-y-4" noValidate>
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <h2 className="font-display text-lg font-semibold">Platform identity</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Branding and support contact shown across admin surfaces and tenant communications.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Field label="Product name" required error={fieldErrors['platform.product_name']}>
                <Input
                  disabled={busy || loading}
                  invalid={Boolean(fieldErrors['platform.product_name'])}
                  value={form['platform.product_name']}
                  onChange={(e) => setField('platform.product_name', e.target.value)}
                />
              </Field>
              <Field label="Legal name" required error={fieldErrors['platform.legal_name']}>
                <Input
                  disabled={busy || loading}
                  invalid={Boolean(fieldErrors['platform.legal_name'])}
                  value={form['platform.legal_name']}
                  onChange={(e) => setField('platform.legal_name', e.target.value)}
                />
              </Field>
              <Field label="Tagline">
                <Input
                  disabled={busy || loading}
                  value={form['platform.tagline']}
                  onChange={(e) => setField('platform.tagline', e.target.value)}
                />
              </Field>
              <Field label="Support email" error={fieldErrors['platform.support_email']}>
                <Input
                  type="email"
                  disabled={busy || loading}
                  invalid={Boolean(fieldErrors['platform.support_email'])}
                  value={form['platform.support_email']}
                  onChange={(e) => setField('platform.support_email', e.target.value)}
                />
              </Field>
              <Field label="Support phone">
                <Input
                  disabled={busy || loading}
                  value={form['platform.support_phone']}
                  onChange={(e) => setField('platform.support_phone', e.target.value)}
                />
              </Field>
              <Field label="Website URL">
                <Input
                  disabled={busy || loading}
                  placeholder="https://"
                  value={form['platform.website_url']}
                  onChange={(e) => setField('platform.website_url', e.target.value)}
                />
              </Field>
            </div>
          </Panel>

          <Panel>
            <h2 className="font-display text-lg font-semibold">Garage defaults</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Applied when provisioning new tenants. Existing garages keep their own profile settings.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Field label="Default timezone">
                <Select
                  disabled={busy || loading}
                  value={form['defaults.timezone']}
                  onChange={(e) => setField('defaults.timezone', e.target.value)}
                >
                  {(options?.timezones || []).map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Default currency">
                <Select
                  disabled={busy || loading}
                  value={form['defaults.currency_code']}
                  onChange={(e) => setField('defaults.currency_code', e.target.value)}
                >
                  {(options?.currencies || []).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Default locale">
                <Select
                  disabled={busy || loading}
                  value={form['defaults.locale']}
                  onChange={(e) => setField('defaults.locale', e.target.value)}
                >
                  {(options?.locales || []).map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.code})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <h2 className="font-display text-lg font-semibold">Operations</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Fleet-wide controls for maintenance windows, onboarding, and trial length.
            </p>
            <div className="mt-5 space-y-4">
              <ToggleRow
                label="Maintenance mode"
                hint="Show a maintenance banner / block non-critical access when enabled"
                checked={form['operations.maintenance_mode']}
                disabled={busy || loading}
                onChange={(v) => setField('operations.maintenance_mode', v)}
                danger
              />
              <Field label="Maintenance message">
                <Input
                  disabled={busy || loading || !form['operations.maintenance_mode']}
                  value={form['operations.maintenance_message']}
                  onChange={(e) => setField('operations.maintenance_message', e.target.value)}
                />
              </Field>
              <ToggleRow
                label="Allow new garages"
                hint="When off, new tenant provisioning is paused"
                checked={form['operations.allow_new_tenants']}
                disabled={busy || loading}
                onChange={(v) => setField('operations.allow_new_tenants', v)}
              />
              <ToggleRow
                label="Require email verification"
                hint="Ask new platform / staff users to verify email before full access"
                checked={form['operations.require_email_verification']}
                disabled={busy || loading}
                onChange={(v) => setField('operations.require_email_verification', v)}
              />
              <Field label="Default trial days" error={fieldErrors['operations.default_trial_days']}>
                <Input
                  type="number"
                  min={0}
                  max={365}
                  disabled={busy || loading}
                  invalid={Boolean(fieldErrors['operations.default_trial_days'])}
                  value={form['operations.default_trial_days']}
                  onChange={(e) => setField('operations.default_trial_days', e.target.value)}
                />
              </Field>
            </div>
          </Panel>

          <Panel>
            <h2 className="font-display text-lg font-semibold">Ops notifications</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Where platform alerts go for provisioning, billing failures, and trial expiry.
            </p>
            <div className="mt-5 space-y-4">
              <Field label="Alert email" error={fieldErrors['notifications.alert_email']}>
                <Input
                  type="email"
                  disabled={busy || loading}
                  invalid={Boolean(fieldErrors['notifications.alert_email'])}
                  value={form['notifications.alert_email']}
                  onChange={(e) => setField('notifications.alert_email', e.target.value)}
                />
              </Field>
              <ToggleRow
                label="New garage provisioned"
                hint="Email ops when a tenant is created"
                checked={form['notifications.notify_on_new_tenant']}
                disabled={busy || loading}
                onChange={(v) => setField('notifications.notify_on_new_tenant', v)}
              />
              <ToggleRow
                label="Payment failed"
                hint="Alert when a subscription payment fails"
                checked={form['notifications.notify_on_payment_failed']}
                disabled={busy || loading}
                onChange={(v) => setField('notifications.notify_on_payment_failed', v)}
              />
              <ToggleRow
                label="Trial expiring"
                hint="Notify before trial accounts expire"
                checked={form['notifications.notify_on_trial_expiring']}
                disabled={busy || loading}
                onChange={(v) => setField('notifications.notify_on_trial_expiring', v)}
              />
            </div>
          </Panel>
        </div>

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Save changes</h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                Updates apply platform-wide. Reset restores factory defaults and is audited.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={busy || loading}
                onClick={() => setConfirmReset(true)}
              >
                Reset to defaults
              </Button>
              <Button type="submit" disabled={busy || loading}>
                {busy ? 'Saving…' : 'Save settings'}
              </Button>
            </div>
          </div>
        </Panel>
      </form>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => void onReset()}
        title="Reset global settings?"
        message="This restores every platform setting to its factory default. The change is recorded in the audit trail."
        confirmLabel="Reset settings"
      />
    </div>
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
  tone?: 'ok' | 'warn' | 'danger' | 'brand'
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
      <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-ink truncate" title={value}>
        {value}
      </p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
