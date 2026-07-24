import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, type FieldErrors } from '../lib/form'
import { statusLabel } from '../lib/format'

type GarageSettingsResponse = {
  profile: {
    uuid: string
    slug: string
    legal_name: string
    trade_name?: string | null
    timezone: string
    currency_code: string
    locale: string
    tax_id?: string | null
    status: string
  }
  plan: { code: string; name: string }
  usage: {
    branches: { used: number; max: number | null; warning?: boolean }
    users: { used: number; max: number | null; warning?: boolean }
    storage_mb: { max: number | null }
  }
  settings: Record<string, boolean | number | string>
  features: Record<string, boolean>
}

const TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
]
const CURRENCIES = ['INR', 'USD', 'AED', 'EUR', 'GBP', 'SGD', 'AUD']
const LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ar', label: 'Arabic' },
]

const FEATURE_LABELS: Record<string, string> = {
  'inventory.transfers': 'Inventory transfers',
  'billing.cashier_sessions': 'Cashier sessions',
  'notifications.sms': 'SMS notifications',
}

type HubLink = {
  to: string
  title: string
  desc: string
  perms?: string[]
}

const HUB_LINKS: HubLink[] = [
  {
    to: '/settings/garage',
    title: 'Garage profile',
    desc: 'Legal name, trade name, tax ID, and invoice identity.',
    perms: ['tenants.settings'],
  },
  {
    to: '/settings/branches',
    title: 'Branch management',
    desc: 'Locations, codes, contact details, and primary branch.',
    perms: ['branches.manage'],
  },
  {
    to: '/settings/hours',
    title: 'Working hours',
    desc: 'Weekly schedule and holiday closures for booking.',
    perms: ['tenants.settings'],
  },
  {
    to: '/settings/bays',
    title: 'Service bays',
    desc: 'Workshop bays used on the floor and workflow board.',
    perms: ['tenants.settings'],
  },
  {
    to: '/roles',
    title: 'Roles & permissions',
    desc: 'RBAC roles that control what staff can see and do.',
    perms: ['roles.manage', 'users.manage'],
  },
  {
    to: '/team',
    title: 'Team',
    desc: 'Staff accounts, branch access, and role assignments.',
    perms: ['users.manage'],
  },
  {
    to: '/audit',
    title: 'Audit logs',
    desc: 'Sign-ins, permission changes, and security events.',
    perms: ['audit.view'],
  },
]

export function SettingsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { tenant, hasPermission } = useAuth()
  const canWrite = hasPermission('tenants.settings')
  const { success, setSuccess } = useSuccessMessage()

  const [data, setData] = useState<GarageSettingsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [localeForm, setLocaleForm] = useState({
    timezone: 'Asia/Kolkata',
    currency_code: 'INR',
    locale: 'en',
  })
  const [ops, setOps] = useState({
    'qc.mandatory': true,
    'inventory.allow_negative_stock': false,
    'appointments.auto_confirm': false,
    'tax.inclusive': false,
    'estimates.reapproval_threshold_percent': '10',
  })

  const applySettings = useCallback((settings: GarageSettingsResponse) => {
    setData(settings)
    setLocaleForm({
      timezone: settings.profile.timezone || 'Asia/Kolkata',
      currency_code: settings.profile.currency_code || 'INR',
      locale: settings.profile.locale || 'en',
    })
    setOps({
      'qc.mandatory': Boolean(settings.settings['qc.mandatory']),
      'inventory.allow_negative_stock': Boolean(settings.settings['inventory.allow_negative_stock']),
      'appointments.auto_confirm': Boolean(settings.settings['appointments.auto_confirm']),
      'tax.inclusive': Boolean(settings.settings['tax.inclusive']),
      'estimates.reapproval_threshold_percent': String(
        settings.settings['estimates.reapproval_threshold_percent'] ?? 10,
      ),
    })
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const settings = await apiRef.current.get<GarageSettingsResponse>('/staff/settings')
      applySettings(settings)
      setError(null)
      setFieldErrors({})
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load settings')
    } finally {
      setLoading(false)
    }
  }, [applySettings])

  useEffect(() => {
    void load()
  }, [load])

  function validate() {
    const threshold = Number(ops['estimates.reapproval_threshold_percent'])
    return collectErrors({
      'estimates.reapproval_threshold_percent':
        Number.isFinite(threshold) && threshold >= 0 && threshold <= 100
          ? []
          : ['Enter a percentage between 0 and 100'],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canWrite) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const next = await api.put<GarageSettingsResponse>('/staff/settings', {
        timezone: localeForm.timezone,
        currency_code: localeForm.currency_code,
        locale: localeForm.locale,
        settings: {
          'qc.mandatory': ops['qc.mandatory'],
          'inventory.allow_negative_stock': ops['inventory.allow_negative_stock'],
          'appointments.auto_confirm': ops['appointments.auto_confirm'],
          'tax.inclusive': ops['tax.inclusive'],
          'estimates.reapproval_threshold_percent':
            Number(ops['estimates.reapproval_threshold_percent']) || 0,
        },
      })
      applySettings(next)
      setFieldErrors({})
      setSuccess('Settings saved.')
      setError(null)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Save failed')
    } finally {
      setBusy(false)
    }
  }

  const visibleLinks = HUB_LINKS.filter(
    (l) => !l.perms?.length || l.perms.some((p) => hasPermission(p)),
  )

  if (!canWrite && !data && !loading) {
    return (
      <div className="space-y-4">
        <Panel>
          <EmptyState
            title="Access denied"
            hint="You need tenants.settings permission to manage garage settings."
          />
        </Panel>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Configuration</p>
              {data ? (
                <>
                  <Badge tone={statusTone(data.profile.status)}>{statusLabel(data.profile.status)}</Badge>
                  <Badge tone="brand">{data.plan.name}</Badge>
                  <Badge tone="neutral">{data.profile.slug}</Badge>
                </>
              ) : tenant ? (
                <Badge tone="neutral">{tenant}</Badge>
              ) : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Settings
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Garage-wide preferences for locale, pricing rules, and workshop behaviour — plus shortcuts to branches,
              hours, bays, and access control.
            </p>
            {data ? (
              <p className="mt-2 text-xs text-ink-muted">
                {data.profile.legal_name}
                {data.profile.trade_name ? ` · ${data.profile.trade_name}` : ''} · {data.profile.currency_code} ·{' '}
                {data.profile.timezone}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/settings/garage"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Garage profile
            </Link>
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load()}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Plan"
          value={loading && !data ? '—' : data?.plan.name || '—'}
          hint={data ? `Code ${data.plan.code}` : 'Subscription tier'}
          tone="brand"
        />
        <Kpi
          label="Branches used"
          value={
            loading && !data
              ? '—'
              : `${data?.usage.branches.used ?? 0}${data?.usage.branches.max != null ? ` / ${data.usage.branches.max}` : ''}`
          }
          hint="Locations on this plan"
          tone={data?.usage.branches.warning ? 'warn' : 'ok'}
        />
        <Kpi
          label="Staff seats"
          value={
            loading && !data
              ? '—'
              : `${data?.usage.users.used ?? 0}${data?.usage.users.max != null ? ` / ${data.usage.users.max}` : ''}`
          }
          hint="Active users"
          tone={data?.usage.users.warning ? 'warn' : 'neutral'}
        />
        <Kpi
          label="Storage"
          value={loading && !data ? '—' : `${data?.usage.storage_mb.max ?? '—'} MB`}
          hint="Plan file entitlement"
          tone="neutral"
        />
      </section>

      <section>
        <div className="mb-3">
          <h2 className="font-display text-lg font-semibold text-ink">Settings directory</h2>
          <p className="text-sm text-ink-muted">Jump to detailed configuration screens.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visibleLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="group rounded-2xl border border-line bg-panel p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-brand/40 hover:bg-surface/40"
            >
              <p className="font-display text-base font-semibold text-ink group-hover:text-brand">{link.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">{link.desc}</p>
              <p className="mt-3 text-xs font-semibold text-brand">Open →</p>
            </Link>
          ))}
        </div>
      </section>

      <form onSubmit={onSave} className="space-y-4" noValidate>
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <h2 className="font-display text-lg font-semibold">Regional defaults</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Locale, timezone, and currency used across invoices, reports, and scheduling.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-1">
              <Field label="Locale">
                <Select
                  disabled={!canWrite || busy || loading}
                  value={localeForm.locale}
                  onChange={(e) => setLocaleForm({ ...localeForm, locale: e.target.value })}
                >
                  {LOCALES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.code})
                    </option>
                  ))}
                  {!LOCALES.some((l) => l.code === localeForm.locale) && localeForm.locale ? (
                    <option value={localeForm.locale}>{localeForm.locale}</option>
                  ) : null}
                </Select>
              </Field>
              <Field label="Timezone">
                <Select
                  disabled={!canWrite || busy || loading}
                  value={localeForm.timezone}
                  onChange={(e) => setLocaleForm({ ...localeForm, timezone: e.target.value })}
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                  {!TIMEZONES.includes(localeForm.timezone) && localeForm.timezone ? (
                    <option value={localeForm.timezone}>{localeForm.timezone}</option>
                  ) : null}
                </Select>
              </Field>
              <Field label="Currency">
                <Select
                  disabled={!canWrite || busy || loading}
                  value={localeForm.currency_code}
                  onChange={(e) => setLocaleForm({ ...localeForm, currency_code: e.target.value })}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  {!CURRENCIES.includes(localeForm.currency_code) && localeForm.currency_code ? (
                    <option value={localeForm.currency_code}>{localeForm.currency_code}</option>
                  ) : null}
                </Select>
              </Field>
            </div>
            <p className="mt-4 text-xs text-ink-muted">
              Legal name and tax ID are managed in{' '}
              <Link to="/settings/garage" className="font-medium text-brand hover:underline">
                Garage profile
              </Link>
              .
            </p>
          </Panel>

          <Panel>
            <h2 className="font-display text-lg font-semibold">Operating rules</h2>
            <p className="mt-1 text-sm text-ink-muted">Workshop defaults applied across all branches.</p>
            <div className="mt-5 space-y-3">
              {(
                [
                  ['qc.mandatory', 'Mandatory QC before delivery', 'Require quality check before marking ready'],
                  [
                    'inventory.allow_negative_stock',
                    'Allow negative stock',
                    'Issue parts even when on-hand quantity is zero',
                  ],
                  [
                    'appointments.auto_confirm',
                    'Auto-confirm appointments',
                    'New bookings skip the pending confirmation step',
                  ],
                  ['tax.inclusive', 'Tax-inclusive pricing', 'Catalog prices already include tax'],
                ] as const
              ).map(([key, label, hint]) => (
                <ToggleRow
                  key={key}
                  label={label}
                  hint={hint}
                  checked={Boolean(ops[key])}
                  disabled={!canWrite || busy || loading}
                  onChange={(v) => setOps({ ...ops, [key]: v })}
                />
              ))}
              <Field
                label="Estimate re-approval threshold (%)"
                hint="Re-approve when estimate changes by this percent or more"
                error={fieldErrors['estimates.reapproval_threshold_percent']}
              >
                <Input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canWrite || busy || loading}
                  invalid={Boolean(fieldErrors['estimates.reapproval_threshold_percent'])}
                  value={ops['estimates.reapproval_threshold_percent']}
                  onChange={(e) =>
                    setOps({ ...ops, 'estimates.reapproval_threshold_percent': e.target.value })
                  }
                />
              </Field>
            </div>

            {data?.features ? (
              <div className="mt-5 border-t border-line pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Plan features</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {Object.entries(data.features).map(([key, on]) => (
                    <Badge key={key} tone={on ? 'ok' : 'neutral'}>
                      {FEATURE_LABELS[key] || key.split('.').pop()} · {on ? 'On' : 'Off'}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </Panel>
        </div>

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Save preferences</h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                {canWrite
                  ? 'Updates apply garage-wide for regional defaults and operating rules.'
                  : 'You need tenants.settings permission to edit these preferences.'}
              </p>
            </div>
            {canWrite ? (
              <Button type="submit" disabled={busy || loading}>
                {busy ? 'Saving…' : 'Save settings'}
              </Button>
            ) : null}
          </div>
        </Panel>
      </form>
    </div>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: string
  hint: string
  tone?: 'neutral' | 'ok' | 'warn' | 'brand'
}) {
  const bar =
    tone === 'ok'
      ? 'border-l-emerald-500'
      : tone === 'warn'
        ? 'border-l-amber-500'
        : tone === 'brand'
          ? 'border-l-brand'
          : 'border-l-line'
  return (
    <div
      className={`rounded-2xl border border-line border-l-4 ${bar} bg-panel px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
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
        className="mt-1 h-4 w-4 rounded border-line accent-brand"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}
