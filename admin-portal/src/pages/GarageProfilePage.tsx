import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { BranchRef } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  Input,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  Table,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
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

type BranchRow = BranchRef & { city?: string | null; phone?: string | null }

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

export function GarageProfilePage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canWrite = hasPermission('tenants.settings')
  const canBranches = hasPermission('branches.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [data, setData] = useState<GarageSettingsResponse | null>(null)
  const [branches, setBranches] = useState<BranchRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({
    legal_name: '',
    trade_name: '',
    timezone: 'Asia/Kolkata',
    currency_code: 'INR',
    locale: 'en',
    tax_id: '',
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
    setForm({
      legal_name: settings.profile.legal_name || '',
      trade_name: settings.profile.trade_name || '',
      timezone: settings.profile.timezone || 'Asia/Kolkata',
      currency_code: settings.profile.currency_code || 'INR',
      locale: settings.profile.locale || 'en',
      tax_id: settings.profile.tax_id || '',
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
      const [settings, branchRes] = await Promise.all([
        apiRef.current.get<GarageSettingsResponse>('/staff/settings'),
        apiRef.current.getPage<BranchRow[]>('/staff/branches', { page: 1, per_page: 100 }),
      ])
      applySettings(settings)
      setBranches(Array.isArray(branchRes.data) ? branchRes.data : [])
      setError(null)
      setFieldErrors({})
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load garage profile')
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
      legal_name: [required(form.legal_name, 'Legal name')],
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
        legal_name: form.legal_name.trim(),
        trade_name: form.trade_name.trim() || null,
        timezone: form.timezone,
        currency_code: form.currency_code,
        locale: form.locale,
        tax_id: form.tax_id.trim() || null,
        settings: {
          'qc.mandatory': ops['qc.mandatory'],
          'inventory.allow_negative_stock': ops['inventory.allow_negative_stock'],
          'appointments.auto_confirm': ops['appointments.auto_confirm'],
          'tax.inclusive': ops['tax.inclusive'],
          'estimates.reapproval_threshold_percent': Number(ops['estimates.reapproval_threshold_percent']) || 0,
        },
      })
      applySettings(next)
      setFieldErrors({})
      setSuccess('Garage profile saved.')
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

  const usageBars = useMemo(() => {
    if (!data) return []
    return [
      {
        label: 'Branches',
        used: data.usage.branches.used,
        max: data.usage.branches.max,
        warn: Boolean(data.usage.branches.warning),
        hint: 'Locations on this plan',
      },
      {
        label: 'Staff users',
        used: data.usage.users.used,
        max: data.usage.users.max,
        warn: Boolean(data.usage.users.warning),
        hint: 'Active seats used',
      },
    ]
  }, [data])

  const activeBranches = branches.filter((b) => (b.status || 'active') === 'active').length
  const subtitle =
    'Garage identity and workshop defaults — legal details, locale, plan capacity, operating rules, and branch locations for this tenant.'

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Business</p>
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
              Garage Profile
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canBranches ? (
              <Link
                to="/settings/branches"
                className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                Manage branches
              </Link>
            ) : null}
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load()}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {usageBars.map((u) => {
          const max = u.max ?? 0
          const pct = max > 0 ? Math.min(100, Math.round((u.used / max) * 100)) : 0
          return (
            <div
              key={u.label}
              className={`rounded-2xl border border-line border-l-4 ${
                u.warn ? 'border-l-amber-500' : 'border-l-brand'
              } bg-panel px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]`}
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{u.label}</p>
              <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink">
                {loading && !data ? '—' : u.used}
                <span className="text-base font-semibold text-ink-muted"> / {u.max ?? '∞'}</span>
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface">
                <div
                  className={`h-full rounded-full ${u.warn ? 'bg-amber-500' : 'bg-brand'}`}
                  style={{ width: `${max > 0 ? pct : 8}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">{u.hint}</p>
            </div>
          )
        })}
        <div className="rounded-2xl border border-line border-l-4 border-l-line bg-panel px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Storage cap</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink">
            {loading && !data ? '—' : data?.usage.storage_mb.max ?? '—'}
            <span className="text-base font-semibold text-ink-muted"> MB</span>
          </p>
          <p className="mt-1.5 text-xs text-ink-muted">Plan file storage entitlement</p>
        </div>
        <div className="rounded-2xl border border-line border-l-4 border-l-emerald-500 bg-panel px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Active branches</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink">
            {loading ? '—' : activeBranches}
          </p>
          <p className="mt-1.5 text-xs text-ink-muted">
            {branches.length} listed · {data?.plan.name || 'Current plan'}
          </p>
        </div>
      </section>

      <form onSubmit={onSave} className="space-y-4" noValidate>
        <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
          <Panel>
            <h2 className="font-display text-lg font-semibold">Identity</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Legal and trading details shown on invoices, estimates, and the customer portal.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Field label="Legal name" required error={fieldErrors.legal_name}>
                <Input
                  disabled={!canWrite || busy || loading}
                  invalid={Boolean(fieldErrors.legal_name)}
                  value={form.legal_name}
                  onChange={(e) => {
                    setForm({ ...form, legal_name: e.target.value })
                    setFieldErrors((f) => ({ ...f, legal_name: '' }))
                  }}
                />
              </Field>
              <Field label="Trade name" error={fieldErrors.trade_name}>
                <Input
                  disabled={!canWrite || busy || loading}
                  invalid={Boolean(fieldErrors.trade_name)}
                  value={form.trade_name}
                  onChange={(e) => setForm({ ...form, trade_name: e.target.value })}
                />
              </Field>
              <Field label="Tax ID / GSTIN" error={fieldErrors.tax_id}>
                <Input
                  disabled={!canWrite || busy || loading}
                  invalid={Boolean(fieldErrors.tax_id)}
                  value={form.tax_id}
                  onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                />
              </Field>
              <Field label="Locale">
                <Select
                  disabled={!canWrite || busy || loading}
                  value={form.locale}
                  onChange={(e) => setForm({ ...form, locale: e.target.value })}
                >
                  {LOCALES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.code})
                    </option>
                  ))}
                  {!LOCALES.some((l) => l.code === form.locale) && form.locale ? (
                    <option value={form.locale}>{form.locale}</option>
                  ) : null}
                </Select>
              </Field>
              <Field label="Timezone">
                <Select
                  disabled={!canWrite || busy || loading}
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                  {!TIMEZONES.includes(form.timezone) && form.timezone ? (
                    <option value={form.timezone}>{form.timezone}</option>
                  ) : null}
                </Select>
              </Field>
              <Field label="Currency">
                <Select
                  disabled={!canWrite || busy || loading}
                  value={form.currency_code}
                  onChange={(e) => setForm({ ...form, currency_code: e.target.value })}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  {!CURRENCIES.includes(form.currency_code) && form.currency_code ? (
                    <option value={form.currency_code}>{form.currency_code}</option>
                  ) : null}
                </Select>
              </Field>
            </div>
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
              <h2 className="font-display text-lg font-semibold">Save changes</h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                {canWrite
                  ? 'Updates apply garage-wide for identity and operating rules.'
                  : 'You need tenants.settings permission to edit this profile.'}
              </p>
            </div>
            {canWrite ? (
              <Button type="submit" disabled={busy || loading}>
                {busy ? 'Saving…' : 'Save garage profile'}
              </Button>
            ) : null}
          </div>
        </Panel>
      </form>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Branches</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${branches.length} location${branches.length === 1 ? '' : 's'} under this garage`}
            </p>
          </div>
          {canBranches ? (
            <Link to="/settings/branches" className="text-sm font-semibold text-brand hover:underline">
              Manage branches
            </Link>
          ) : null}
        </div>
        {branches.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No branches yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              {canBranches ? 'Add your first location from Branch Management.' : 'Ask an owner to provision a branch.'}
            </p>
            {canBranches ? (
              <Link
                to="/settings/branches"
                className="mt-4 inline-flex text-sm font-semibold text-brand hover:underline"
              >
                Open branch management
              </Link>
            ) : null}
          </div>
        ) : (
          <Table headers={['Code', 'Name', 'City', 'Phone', 'Status']}>
            {branches.map((b) => (
              <tr key={b.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                <td className="px-3 py-3 font-mono text-xs font-semibold">{b.code}</td>
                <td className="px-3 py-3 text-sm font-semibold">{b.name}</td>
                <td className="px-3 py-3 text-sm text-ink-muted">{b.city || '—'}</td>
                <td className="px-3 py-3 text-sm text-ink-muted">{b.phone || '—'}</td>
                <td className="px-3 py-3">
                  <Badge tone={statusTone(b.status || 'active')}>{statusLabel(b.status || 'active')}</Badge>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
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
