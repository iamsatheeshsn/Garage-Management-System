import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Modal,
  PaginationBar,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  Table,
  Input,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import { money, statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE, paginateLocal } from '../../lib/pagination'

type SubscriptionRow = {
  uuid: string
  slug: string
  legal_name: string
  trade_name?: string | null
  status: string
  currency: string
  plan?: { code: string; name: string; monthly_price: number } | null
  monthly_price: number
  mrr_contribution: number
  trial_ends_at?: string | null
  suspended_at?: string | null
  started_at?: string | null
  is_paying: boolean
}

type PlanOption = {
  uuid: string
  code: string
  name: string
  monthly_price: number
  currency: string
}

type SubscriptionsPayload = {
  scope?: { mode: string; uuid?: string | null; slug?: string | null; legal_name?: string | null }
  summary: {
    subscriptions_total: number
    paying: number
    trial: number
    suspended: number
    past_due: number
    mrr: number
    pipeline_mrr: number
    by_status: Record<string, number>
  }
  plans: PlanOption[]
  subscriptions: SubscriptionRow[]
  generated_at: string
}

const STATUSES = ['active', 'trial', 'past_due', 'suspended', 'cancelled', 'archived'] as const

export function PlatformSubscriptionsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, setSelectedTenantUuid, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery
  const { success, setSuccess } = useSuccessMessage()

  const [data, setData] = useState<SubscriptionsPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [planFilter, setPlanFilter] = useState('')
  const [editing, setEditing] = useState<SubscriptionRow | null>(null)
  const [editPlan, setEditPlan] = useState('')
  const [editStatus, setEditStatus] = useState('')
  const [pendingActivate, setPendingActivate] = useState<SubscriptionRow | null>(null)
  const [pendingSuspend, setPendingSuspend] = useState<SubscriptionRow | null>(null)
  const [pendingExtend, setPendingExtend] = useState<SubscriptionRow | null>(null)
  const [page, setPage] = useState(1)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const query = {
        ...tenantQueryRef.current,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(planFilter ? { plan_code: planFilter } : {}),
      }
      const d = await apiRef.current.get<SubscriptionsPayload>('/platform/subscriptions', query)
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load subscriptions')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, planFilter])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  const rows = data?.subscriptions || []
  const summary = data?.summary
  const plans = data?.plans || []
  const scoped = Boolean(selectedTenant)
  const currency = selectedTenant?.currency_code || rows[0]?.currency || 'INR'

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter(
      (r) =>
        r.legal_name.toLowerCase().includes(needle) ||
        r.slug.toLowerCase().includes(needle) ||
        (r.plan?.name || '').toLowerCase().includes(needle) ||
        (r.plan?.code || '').toLowerCase().includes(needle),
    )
  }, [rows, q])

  const { rows: pageRows, meta } = useMemo(
    () => paginateLocal(filtered, page, DEFAULT_PAGE_SIZE),
    [filtered, page],
  )

  useEffect(() => {
    setPage(1)
  }, [q, statusFilter, planFilter, selectedTenantUuid])

  const subtitle = selectedTenant
    ? `Subscription for ${selectedTenant.legal_name} — plan, billing status, trial window, and MRR contribution.`
    : 'Manage garage subscriptions — plan assignments, billing status, trials, and recurring revenue contribution.'

  function openEdit(row: SubscriptionRow) {
    setEditing(row)
    setEditPlan(row.plan?.code || plans[0]?.code || '')
    setEditStatus(row.status)
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    setBusy(true)
    setError(null)
    try {
      await api.put(`/platform/subscriptions/${editing.uuid}`, {
        plan_code: editPlan,
        status: editStatus,
        clear_trial: editStatus === 'active',
      })
      setEditing(null)
      setSuccess('Subscription updated successfully.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmActivate() {
    if (!pendingActivate) return
    setBusy(true)
    try {
      await api.put(`/platform/subscriptions/${pendingActivate.uuid}`, {
        status: 'active',
        clear_trial: true,
      })
      setPendingActivate(null)
      setSuccess(`${pendingActivate.legal_name} activated.`)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Activation failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmExtend() {
    if (!pendingExtend) return
    setBusy(true)
    try {
      await api.post(`/platform/subscriptions/${pendingExtend.uuid}/extend-trial`, { days: 14 })
      setSuccess(`Trial extended +14 days for ${pendingExtend.legal_name}.`)
      setPendingExtend(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to extend trial')
    } finally {
      setBusy(false)
    }
  }

  async function confirmSuspend() {
    if (!pendingSuspend) return
    setBusy(true)
    try {
      await api.put(`/platform/subscriptions/${pendingSuspend.uuid}`, { status: 'suspended' })
      setSuccess(`${pendingSuspend.legal_name} suspended.`)
      setPendingSuspend(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Suspend failed')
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Tenant management</p>
              {scoped ? (
                <Badge tone="brand">{selectedTenant?.slug}</Badge>
              ) : (
                <Badge tone="neutral">All garages</Badge>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Active Subscriptions
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {data?.generated_at ? (
              <p className="mt-2 text-xs text-ink-muted">Updated {when(data.generated_at)}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/plans"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Plans
            </Link>
            <Link
              to="/platform/trials"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Trials
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Subscriptions" value={summary?.subscriptions_total ?? 0} />
        <StatCard label="Paying" value={summary?.paying ?? 0} tone="ok" />
        <StatCard label="On trial" value={summary?.trial ?? 0} tone="brand" />
        <StatCard label="Suspended" value={summary?.suspended ?? 0} tone="danger" />
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <Panel>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">MRR from paying</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">{money(summary?.mrr ?? 0, currency)}</p>
          <p className="mt-1 text-sm text-ink-muted">{summary?.paying ?? 0} active / past due subscriptions</p>
        </Panel>
        <Panel>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Trial pipeline</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">
            {money(summary?.pipeline_mrr ?? 0, currency)}
          </p>
          <p className="mt-1 text-sm text-ink-muted">{summary?.trial ?? 0} trials if converted at list price</p>
        </Panel>
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Subscription directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `Showing ${filtered.length} of ${rows.length}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-52"
            placeholder="Search garage or plan…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select className="w-full sm:w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </Select>
          <Select className="w-full sm:w-40" value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
            <option value="">All plans</option>
            {plans.map((p) => (
              <option key={p.uuid} value={p.code}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>

        {loading ? (
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-ink-muted">
            {rows.length === 0
              ? scoped
                ? 'No subscription for this garage.'
                : 'No subscriptions yet. Provision a garage to create one.'
              : 'No subscriptions match your filters.'}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table headers={['Garage', 'Plan', 'MRR', 'Status', 'Trial / started', 'Actions']}>
                {pageRows.map((r) => (
                  <tr
                    key={r.uuid}
                    className={`border-b border-line/70 last:border-0 hover:bg-surface/60 ${
                      selectedTenantUuid === r.uuid ? 'bg-orange-50/70' : ''
                    }`}
                  >
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        className="text-left font-semibold text-ink hover:text-brand hover:underline"
                        onClick={() => setSelectedTenantUuid(r.uuid)}
                      >
                        {r.legal_name}
                      </button>
                      <p className="font-mono text-[11px] text-ink-muted">{r.slug}</p>
                    </td>
                    <td className="px-3 py-3 text-sm">
                      <p className="font-semibold">{r.plan?.name || '—'}</p>
                      <p className="text-xs text-ink-muted">
                        {money(r.monthly_price, r.currency)}
                        /mo
                      </p>
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums">
                      {money(r.mrr_contribution, r.currency)}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge>
                    </td>
                    <td className="px-3 py-3 text-xs text-ink-muted">
                      {r.status === 'trial' ? (
                        <span>Ends {when(r.trial_ends_at)}</span>
                      ) : (
                        <span>Since {when(r.started_at)}</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => openEdit(r)}
                        >
                          Edit
                        </Button>
                        {r.status === 'trial' ? (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              className="!px-2.5 !py-1.5 !text-xs"
                              disabled={busy}
                              onClick={() => setPendingActivate(r)}
                            >
                              Activate
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              className="!px-2.5 !py-1.5 !text-xs"
                              disabled={busy}
                              onClick={() => setPendingExtend(r)}
                            >
                              +14 days
                            </Button>
                          </>
                        ) : null}
                        {r.status === 'active' || r.status === 'past_due' ? (
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            disabled={busy}
                            onClick={() => setPendingSuspend(r)}
                          >
                            Suspend
                          </Button>
                        ) : null}
                        {r.status === 'suspended' ? (
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            disabled={busy}
                            onClick={() => setPendingActivate(r)}
                          >
                            Reactivate
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
            <PaginationBar
              page={meta.current_page}
              lastPage={meta.last_page}
              total={meta.total}
              perPage={meta.per_page || DEFAULT_PAGE_SIZE}
              onPageChange={setPage}
            />
          </>
        )}
      </Panel>

      <Modal open={Boolean(editing)} title="Edit subscription" onClose={() => setEditing(null)}>
        <form className="grid gap-3" onSubmit={saveEdit}>
          <p className="text-sm text-ink-muted">
            {editing?.legal_name} <span className="font-mono text-xs">({editing?.slug})</span>
          </p>
          <Field label="Plan">
            <Select value={editPlan} onChange={(e) => setEditPlan(e.target.value)}>
              {plans.map((p) => (
                <option key={p.uuid} value={p.code}>
                  {p.name} · {money(p.monthly_price, p.currency)}/mo
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingActivate)}
        title={pendingActivate?.status === 'suspended' ? 'Reactivate subscription?' : 'Activate subscription?'}
        message={
          pendingActivate?.status === 'suspended'
            ? `Restore access for “${pendingActivate?.legal_name || ''}” and set status to active.`
            : `Convert “${pendingActivate?.legal_name || ''}” to an active paying subscription.`
        }
        confirmLabel={pendingActivate?.status === 'suspended' ? 'Reactivate' : 'Activate'}
        busy={busy}
        onClose={() => setPendingActivate(null)}
        onConfirm={confirmActivate}
      />

      <ConfirmDialog
        open={Boolean(pendingExtend)}
        title="Extend trial?"
        message={`Add 14 days to the trial for “${pendingExtend?.legal_name || ''}”.`}
        confirmLabel="Extend +14 days"
        busy={busy}
        onClose={() => setPendingExtend(null)}
        onConfirm={confirmExtend}
      />

      <ConfirmDialog
        open={Boolean(pendingSuspend)}
        title="Suspend subscription?"
        message={`Suspend “${pendingSuspend?.legal_name || ''}”? Staff access will be blocked until the subscription is reactivated.`}
        confirmLabel="Suspend"
        busy={busy}
        onClose={() => setPendingSuspend(null)}
        onConfirm={confirmSuspend}
      />
    </div>
  )
}

function StatCard({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: number
  tone?: 'neutral' | 'ok' | 'brand' | 'danger'
}) {
  const bar =
    tone === 'ok'
      ? 'from-emerald-500 to-emerald-700'
      : tone === 'brand'
        ? 'from-brand to-brand-deep'
        : tone === 'danger'
          ? 'from-rose-500 to-rose-700'
          : 'from-brand to-brand-deep'

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${bar}`} />
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-3xl font-bold tabular-nums">{value}</p>
    </div>
  )
}
