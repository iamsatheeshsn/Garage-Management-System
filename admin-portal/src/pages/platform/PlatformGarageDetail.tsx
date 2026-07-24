import type { FormEvent } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { ApiError } from '../../api/client'
import type { Plan } from '../../api/types'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  PaginationBar,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  Table,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../../lib/form'
import { statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE, paginateLocal } from '../../lib/pagination'

type TenantDetail = {
  uuid: string
  slug: string
  legal_name: string
  trade_name?: string | null
  status: string
  timezone?: string
  currency_code?: string
  locale?: string
  tax_id?: string | null
  plan?: { code: string; name: string } | null
  trial_ends_at?: string | null
  usage?: { branches: number; staff_users: number }
  branches?: { uuid: string; code: string; name: string; status: string; city?: string | null }[]
}

const TIMEZONES = ['UTC', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'America/New_York']
const CURRENCIES = ['INR', 'USD', 'AED', 'EUR', 'GBP']
const STATUSES = ['trial', 'active', 'past_due', 'suspended', 'cancelled', 'archived'] as const

export function PlatformGarageDetail({
  tenantUuid,
  plans = [],
  onBack,
  onDeleted,
}: {
  tenantUuid: string
  plans?: Plan[]
  onBack?: () => void
  onDeleted?: () => void
}) {
  const api = useApi()
  const { reloadTenants, setSelectedTenantUuid, selectedTenantUuid } = usePlatformTenant()
  const { success, setSuccess } = useSuccessMessage()
  const [detail, setDetail] = useState<TenantDetail | null>(null)
  const [localPlans, setLocalPlans] = useState<Plan[]>(plans)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(false)
  const [branchPage, setBranchPage] = useState(1)
  const [form, setForm] = useState({
    legal_name: '',
    trade_name: '',
    timezone: 'UTC',
    currency_code: 'INR',
    locale: 'en',
    tax_id: '',
    plan_code: '',
    status: 'trial',
  })

  const branches = detail?.branches ?? []
  const { rows: branchPageRows, meta: branchMeta } = useMemo(
    () => paginateLocal(branches, branchPage, DEFAULT_PAGE_SIZE),
    [branches, branchPage],
  )

  useEffect(() => {
    setBranchPage(1)
  }, [tenantUuid])

  async function load() {
    try {
      const d = await api.get<TenantDetail>(`/platform/tenants/${tenantUuid}`)
      setDetail(d)
      setForm({
        legal_name: d.legal_name || '',
        trade_name: d.trade_name || '',
        timezone: d.timezone || 'UTC',
        currency_code: d.currency_code || 'INR',
        locale: d.locale || 'en',
        tax_id: d.tax_id || '',
        plan_code: d.plan?.code || '',
        status: d.status || 'trial',
      })
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load garage profile')
    }
  }

  useEffect(() => {
    void load()
  }, [tenantUuid])

  useEffect(() => {
    if (plans.length) {
      setLocalPlans(plans)
      return
    }
    api
      .get<{ plans?: Plan[] } | Plan[]>('/platform/plans')
      .then((p) => setLocalPlans(Array.isArray(p) ? p : Array.isArray(p?.plans) ? p.plans : []))
      .catch(() => {})
  }, [plans])

  async function onSave(e: FormEvent) {
    e.preventDefault()
    const errs = collectErrors({
      legal_name: [required(form.legal_name, 'Legal name')],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    setError(null)
    try {
      const d = await api.put<TenantDetail>(`/platform/tenants/${tenantUuid}`, {
        legal_name: form.legal_name,
        trade_name: form.trade_name || null,
        timezone: form.timezone,
        currency_code: form.currency_code,
        locale: form.locale,
        tax_id: form.tax_id || null,
        plan_code: form.plan_code || undefined,
        status: form.status,
      })
      setDetail(d)
      setSuccess('Garage updated successfully.')
      await reloadTenants()
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    setBusy(true)
    setError(null)
    try {
      await api.del(`/platform/tenants/${tenantUuid}`)
      if (selectedTenantUuid === tenantUuid) setSelectedTenantUuid(null)
      setPendingDelete(false)
      setSuccess('Garage deleted successfully.')
      await reloadTenants()
      onDeleted?.()
      if (!onDeleted) onBack?.()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete garage')
    } finally {
      setBusy(false)
    }
  }

  function goBack() {
    if (onBack) onBack()
    else setSelectedTenantUuid(null)
  }

  if (!detail && !error) {
    return <p className="text-sm text-ink-muted">Loading garage…</p>
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Edit garage</p>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              {detail?.legal_name || 'Garage'}
            </h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Update identity, plan, and status for{' '}
              <span className="font-mono text-ink">{detail?.slug}</span>
              {detail?.trial_ends_at ? ` · Trial ends ${when(detail.trial_ends_at)}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {detail ? <Badge tone={statusTone(detail.status)}>{statusLabel(detail.status)}</Badge> : null}
            <Button type="button" variant="ghost" onClick={goBack}>
              Back to list
            </Button>
            <Button type="button" variant="danger" onClick={() => setPendingDelete(true)}>
              Delete
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-3">
        <Panel>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Plan</p>
          <p className="mt-2 font-display text-xl font-bold">{detail?.plan?.name || '—'}</p>
        </Panel>
        <Panel>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Branches</p>
          <p className="mt-2 font-display text-xl font-bold tabular-nums">{detail?.usage?.branches ?? '—'}</p>
        </Panel>
        <Panel>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Staff users</p>
          <p className="mt-2 font-display text-xl font-bold tabular-nums">{detail?.usage?.staff_users ?? '—'}</p>
        </Panel>
      </section>

      <form onSubmit={onSave} className="grid gap-4 lg:grid-cols-2" noValidate>
        <Panel>
          <h2 className="font-display text-lg font-semibold">Identity & commercial</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Legal name" required error={fieldErrors.legal_name}>
              <Input
                invalid={Boolean(fieldErrors.legal_name)}
                value={form.legal_name}
                onChange={(e) => {
                  setForm({ ...form, legal_name: e.target.value })
                  setFieldErrors((f) => ({ ...f, legal_name: '' }))
                }}
              />
            </Field>
            <Field label="Trade name">
              <Input value={form.trade_name} onChange={(e) => setForm({ ...form, trade_name: e.target.value })} />
            </Field>
            <Field label="Plan">
              <Select value={form.plan_code} onChange={(e) => setForm({ ...form, plan_code: e.target.value })}>
                {localPlans.map((p) => (
                  <option key={p.uuid} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tax ID">
              <Input value={form.tax_id} onChange={(e) => setForm({ ...form, tax_id: e.target.value })} />
            </Field>
            <Field label="Locale">
              <Input value={form.locale} onChange={(e) => setForm({ ...form, locale: e.target.value })} />
            </Field>
            <Field label="Timezone">
              <Select value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Currency">
              <Select value={form.currency_code} onChange={(e) => setForm({ ...form, currency_code: e.target.value })}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={goBack}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </Panel>

        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-lg font-semibold">Branches</h2>
            <p className="text-sm text-ink-muted">Locations under this garage</p>
          </div>
          {branches.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-muted">No branches.</p>
          ) : (
            <>
              <Table headers={['Code', 'Name', 'City', 'Status']}>
                {branchPageRows.map((b) => (
                  <tr key={b.uuid} className="border-b border-line/70 last:border-0">
                    <td className="px-3 py-2.5 font-semibold">{b.code}</td>
                    <td className="px-3 py-2.5">{b.name}</td>
                    <td className="px-3 py-2.5 text-ink-muted">{b.city || '—'}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge>
                    </td>
                  </tr>
                ))}
              </Table>
              <PaginationBar
                page={branchMeta.current_page}
                lastPage={branchMeta.last_page}
                total={branchMeta.total}
                perPage={branchMeta.per_page || DEFAULT_PAGE_SIZE}
                onPageChange={setBranchPage}
              />
            </>
          )}
        </Panel>
      </form>

      <ConfirmDialog
        open={pendingDelete}
        title="Delete garage?"
        message={`Delete “${detail?.legal_name || ''}” (${detail?.slug || ''})? The garage will be removed from the platform directory.`}
        confirmLabel="Delete garage"
        busy={busy}
        onClose={() => setPendingDelete(false)}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
