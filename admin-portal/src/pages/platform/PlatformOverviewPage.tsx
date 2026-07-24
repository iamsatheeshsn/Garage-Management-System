import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Panel,
  statusTone,
  SuccessBanner,
  Table,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import { statusLabel, when } from '../../lib/format'

type PlatformDashboard = {
  scope?: {
    mode: 'platform' | 'tenant'
    uuid?: string | null
    slug?: string | null
    legal_name?: string | null
  }
  kpis: {
    tenants_total: number
    tenants_active: number
    tenants_trial: number
    tenants_suspended: number
    plans: number
    branches: number
    staff_users: number
    platform_users: number
  }
  tenants_by_status?: Record<string, number>
  recent_tenants: {
    uuid: string
    slug: string
    legal_name: string
    status: string
    plan?: string | null
    trial_ends_at?: string | null
    created_at?: string | null
  }[]
  trial_accounts: {
    uuid: string
    slug: string
    legal_name: string
    trial_ends_at?: string | null
    status?: string
  }[]
  health: { api: string; database?: string; queue: string; checked_at: string }
}

const STATUS_ORDER = ['active', 'trial', 'past_due', 'suspended', 'cancelled', 'archived'] as const

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-emerald-500',
  trial: 'bg-orange-500',
  past_due: 'bg-amber-500',
  suspended: 'bg-rose-500',
  cancelled: 'bg-slate-400',
  archived: 'bg-slate-300',
}

function trialUrgency(iso?: string | null): { label: string; tone: 'ok' | 'warn' | 'danger' | 'neutral' } {
  if (!iso) return { label: 'No end date', tone: 'neutral' }
  const end = new Date(iso).getTime()
  if (Number.isNaN(end)) return { label: when(iso), tone: 'neutral' }
  const days = Math.ceil((end - Date.now()) / 86_400_000)
  if (days < 0) return { label: `Expired ${Math.abs(days)}d ago`, tone: 'danger' }
  if (days === 0) return { label: 'Ends today', tone: 'danger' }
  if (days <= 3) return { label: `${days}d left`, tone: 'warn' }
  if (days <= 7) return { label: `${days}d left`, tone: 'warn' }
  return { label: `${days}d left`, tone: 'ok' }
}

export function PlatformOverviewPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, setSelectedTenantUuid, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery
  const { success, setSuccess } = useSuccessMessage()
  const [data, setData] = useState<PlatformDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [busyUuid, setBusyUuid] = useState<string | null>(null)
  const [pendingActivate, setPendingActivate] = useState<PlatformDashboard['trial_accounts'][0] | null>(null)
  const [pendingExtend, setPendingExtend] = useState<PlatformDashboard['trial_accounts'][0] | null>(null)
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null)

  const load = useCallback(async (soft = false) => {
    if (soft) setRefreshing(true)
    else setLoading(true)
    try {
      const d = await apiRef.current.get<PlatformDashboard>('/platform/dashboard', tenantQueryRef.current)
      setData(d)
      setError(null)
      setLastRefreshed(new Date())
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load dashboard')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  // Soft refresh so health + KPIs stay current while the console is open
  useEffect(() => {
    const id = window.setInterval(() => void load(true), 90_000)
    return () => window.clearInterval(id)
  }, [load])

  const k = data?.kpis
  const byStatus = data?.tenants_by_status || {}
  const scoped = Boolean(selectedTenant)
  const scopeLabel = selectedTenant
    ? `Scoped to ${selectedTenant.legal_name} (${selectedTenant.slug})`
    : 'Platform-wide KPIs across every garage and branch — occupancy, trials, staffing, and system health.'

  const statusBars = useMemo(() => {
    const total = Object.values(byStatus).reduce((a, b) => a + b, 0) || 1
    const known = STATUS_ORDER.filter((s) => (byStatus[s] || 0) > 0)
    const extras = Object.keys(byStatus).filter(
      (s) => !STATUS_ORDER.includes(s as (typeof STATUS_ORDER)[number]) && byStatus[s] > 0,
    )
    return [...known, ...extras].map((status) => ({
      status,
      count: byStatus[status] || 0,
      pct: ((byStatus[status] || 0) / total) * 100,
    }))
  }, [byStatus])

  const apiOk = (data?.health.api || '').toLowerCase() === 'ok'
  const dbOk = (data?.health.database || 'ok').toLowerCase() === 'ok'
  const healthy = apiOk && dbOk
  const branchesPerGarage =
    k && k.tenants_total > 0 ? (k.branches / k.tenants_total).toFixed(1) : '—'
  const staffPerGarage =
    k && k.tenants_total > 0 ? (k.staff_users / k.tenants_total).toFixed(1) : '—'

  function openGarage(uuid: string) {
    setSelectedTenantUuid(uuid)
  }

  async function confirmExtend() {
    if (!pendingExtend) return
    setBusyUuid(pendingExtend.uuid)
    setError(null)
    try {
      await apiRef.current.post(`/platform/tenants/${pendingExtend.uuid}/extend-trial`, { days: 14 })
      setSuccess(`Trial extended +14 days for ${pendingExtend.legal_name}.`)
      setPendingExtend(null)
      await load(true)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to extend trial')
    } finally {
      setBusyUuid(null)
    }
  }

  async function confirmActivate() {
    if (!pendingActivate) return
    setBusyUuid(pendingActivate.uuid)
    setError(null)
    try {
      await apiRef.current.patch(`/platform/tenants/${pendingActivate.uuid}/status`, {
        status: 'active',
        clear_trial: true,
      })
      setSuccess(`${pendingActivate.legal_name} activated successfully.`)
      setPendingActivate(null)
      await load(true)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to activate garage')
    } finally {
      setBusyUuid(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Super Admin</p>
              {scoped ? (
                <Badge tone="brand">{selectedTenant?.slug}</Badge>
              ) : (
                <Badge tone="neutral">All tenants</Badge>
              )}
              <Badge tone={healthy ? 'ok' : 'danger'}>{healthy ? 'Healthy' : 'Attention needed'}</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Platform dashboard
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{scopeLabel}</p>
            {lastRefreshed ? (
              <p className="mt-2 text-xs text-ink-muted">
                Last refreshed {lastRefreshed.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                {refreshing ? ' · Updating…' : ''}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={refreshing || loading}
              onClick={() => void load(true)}
            >
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Link
              to="/platform/tenants"
              className="inline-flex items-center justify-center rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-deep"
            >
              Manage garages
            </Link>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-line bg-panel" />
          ))}
        </div>
      ) : (
        <>
          {/* Primary occupancy KPIs */}
          <section>
            <SectionLabel>Occupancy</SectionLabel>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <PrimaryKpi
                label="Total garages"
                value={k?.tenants_total}
                hint={scoped ? 'Selected tenant count' : 'All tenant accounts'}
                accent="border-l-brand"
                to="/platform/tenants"
              />
              <PrimaryKpi
                label="Active"
                value={k?.tenants_active}
                hint="Live / paying tenants"
                accent="border-l-emerald-500"
                to="/platform/tenants"
              />
              <PrimaryKpi
                label="On trial"
                value={k?.tenants_trial}
                hint="Conversion pipeline"
                accent="border-l-accent"
                to="/platform/trials"
              />
              <PrimaryKpi
                label="Suspended"
                value={k?.tenants_suspended}
                hint="Needs attention"
                accent="border-l-rose-500"
                to="/platform/tenants"
              />
            </div>
          </section>

          {/* Footprint + status mix */}
          <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <Panel className="!p-0 overflow-hidden">
              <div className="border-b border-line px-5 py-4">
                <h2 className="font-display text-lg font-semibold">Platform footprint</h2>
                <p className="mt-0.5 text-sm text-ink-muted">
                  {scoped ? 'Capacity for the selected garage' : 'Aggregate capacity across tenants and branches'}
                </p>
              </div>
              <div className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
                <MetricTile label="Branches" value={k?.branches} sub={`${branchesPerGarage} avg / garage`} />
                <MetricTile label="Staff users" value={k?.staff_users} sub={`${staffPerGarage} avg / garage`} />
                <Link to="/platform/plans" className="block bg-panel transition hover:bg-surface">
                  <MetricTile label="Active plans" value={k?.plans} sub="Open catalog →" />
                </Link>
                <Link to="/platform/settings/rbac" className="block bg-panel transition hover:bg-surface">
                  <MetricTile label="Platform users" value={k?.platform_users} sub="RBAC →" />
                </Link>
              </div>
            </Panel>

            <Panel>
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">Tenant status mix</h2>
                  <p className="mt-0.5 text-sm text-ink-muted">Share of garages by lifecycle</p>
                </div>
              </div>

              {statusBars.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-muted">No tenants yet.</p>
              ) : (
                <>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-surface ring-1 ring-line">
                    {statusBars.map((row) => (
                      <div
                        key={row.status}
                        className={`${STATUS_COLORS[row.status] || 'bg-slate-400'} transition-all`}
                        style={{ width: `${Math.max(row.pct, row.count > 0 ? 2 : 0)}%` }}
                        title={`${statusLabel(row.status)}: ${row.count}`}
                      />
                    ))}
                  </div>
                  <ul className="mt-4 space-y-1">
                    {statusBars.map((row) => (
                      <li key={row.status}>
                        <Link
                          to="/platform/tenants"
                          className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm transition hover:bg-surface"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_COLORS[row.status] || 'bg-slate-400'}`}
                            />
                            <span className="truncate capitalize text-ink">{statusLabel(row.status)}</span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-ink">
                            {row.count}
                            <span className="ml-2 text-xs font-medium text-ink-muted">{row.pct.toFixed(0)}%</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Panel>
          </section>

          {/* Recent + health + trials */}
          <section className="grid gap-4 lg:grid-cols-3">
            <Panel className="lg:col-span-2 !p-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-semibold">
                    {scoped ? 'Selected garage' : 'Recent garages'}
                  </h2>
                  <p className="text-sm text-ink-muted">
                    {scoped ? 'Open profile from the top-bar tenant context' : 'Newest tenant accounts — click to scope'}
                  </p>
                </div>
                <Link to="/platform/tenants" className="text-sm font-semibold text-brand hover:underline">
                  View all
                </Link>
              </div>
              <div className="overflow-x-auto">
                {(data?.recent_tenants || []).length === 0 ? (
                  <div className="px-5 py-12 text-center">
                    <p className="text-sm text-ink-muted">No garages provisioned yet.</p>
                    <Link
                      to="/platform/tenants"
                      className="mt-3 inline-block text-sm font-semibold text-brand hover:underline"
                    >
                      Provision a garage →
                    </Link>
                  </div>
                ) : (
                  <Table headers={['Garage', 'Slug', 'Plan', 'Status', 'Created']}>
                    {(data?.recent_tenants || []).map((t) => (
                      <tr key={t.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            className="text-left font-semibold text-ink hover:text-brand hover:underline"
                            onClick={() => openGarage(t.uuid)}
                          >
                            {t.legal_name}
                          </button>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-ink-muted">{t.slug}</td>
                        <td className="px-3 py-3 text-sm">{t.plan || '—'}</td>
                        <td className="px-3 py-3">
                          <Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge>
                        </td>
                        <td className="px-3 py-3 text-xs text-ink-muted">{when(t.created_at)}</td>
                      </tr>
                    ))}
                  </Table>
                )}
              </div>
            </Panel>

            <div className="space-y-4">
              <Panel>
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold">System health</h2>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="text-xs font-semibold text-brand hover:underline disabled:opacity-50"
                      disabled={refreshing}
                      onClick={() => void load(true)}
                    >
                      Recheck
                    </button>
                    <Link to="/platform/health" className="text-sm font-semibold text-brand hover:underline">
                      Details
                    </Link>
                  </div>
                </div>
                <div className="space-y-2.5">
                  <HealthRow
                    label="API"
                    value={<Badge tone={apiOk ? 'ok' : 'danger'}>{data?.health.api || '…'}</Badge>}
                  />
                  <HealthRow
                    label="Database"
                    value={<Badge tone={dbOk ? 'ok' : 'danger'}>{data?.health.database || '…'}</Badge>}
                  />
                  <HealthRow
                    label="Queue driver"
                    value={<span className="text-sm font-semibold">{data?.health.queue || '—'}</span>}
                  />
                  <HealthRow
                    label="Last check"
                    value={<span className="text-xs text-ink-muted">{when(data?.health.checked_at)}</span>}
                  />
                </div>
              </Panel>

              <Panel className="!p-0 overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-5 py-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold">Trial watchlist</h2>
                    <p className="text-sm text-ink-muted">Activate or extend</p>
                  </div>
                  <Link to="/platform/trials" className="text-sm font-semibold text-brand hover:underline">
                    All
                  </Link>
                </div>
                <ul className="divide-y divide-line">
                  {(data?.trial_accounts || []).length === 0 ? (
                    <li className="px-5 py-10 text-center text-sm text-ink-muted">
                      {scoped ? 'This garage is not on trial.' : 'No active trials.'}
                    </li>
                  ) : (
                    (data?.trial_accounts || []).slice(0, 5).map((t) => {
                      const urgency = trialUrgency(t.trial_ends_at)
                      return (
                        <li key={t.uuid} className="px-5 py-3.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <button
                                type="button"
                                className="truncate text-left text-sm font-semibold text-ink hover:text-brand hover:underline"
                                onClick={() => openGarage(t.uuid)}
                              >
                                {t.legal_name}
                              </button>
                              <p className="font-mono text-[11px] text-ink-muted">{t.slug}</p>
                            </div>
                            <Badge tone={urgency.tone}>{urgency.label}</Badge>
                          </div>
                          <p className="mt-1 text-xs text-ink-muted">Ends {when(t.trial_ends_at)}</p>
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              className="!px-2.5 !py-1.5 !text-xs"
                              disabled={busyUuid === t.uuid}
                              onClick={() => setPendingActivate(t)}
                            >
                              Activate
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              className="!px-2.5 !py-1.5 !text-xs"
                              disabled={busyUuid === t.uuid}
                              onClick={() => setPendingExtend(t)}
                            >
                              {busyUuid === t.uuid ? 'Working…' : '+14 days'}
                            </Button>
                          </div>
                        </li>
                      )
                    })
                  )}
                </ul>
              </Panel>
            </div>
          </section>

          {/* Quick links */}
          <section>
            <SectionLabel>Shortcuts</SectionLabel>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <QuickLink to="/platform/plans" title="Subscription plans" desc="Catalog & entitlements" />
              <QuickLink to="/platform/trials" title="Trial accounts" desc="Convert or extend" />
              <QuickLink to="/platform/reports/tenants" title="Tenant reports" desc="Export occupancy" />
              <QuickLink to="/platform/settings/rbac" title="RBAC settings" desc="Roles & permissions" />
            </div>
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingActivate)}
        title="Activate garage?"
        message={`Convert “${pendingActivate?.legal_name || ''}” from trial to active status. Staff will regain full access under the active plan.`}
        confirmLabel="Activate"
        busy={busyUuid === pendingActivate?.uuid}
        onClose={() => setPendingActivate(null)}
        onConfirm={confirmActivate}
      />

      <ConfirmDialog
        open={Boolean(pendingExtend)}
        title="Extend trial?"
        message={`Add 14 days to the trial for “${pendingExtend?.legal_name || ''}”.`}
        confirmLabel="Extend +14 days"
        busy={busyUuid === pendingExtend?.uuid}
        onClose={() => setPendingExtend(null)}
        onConfirm={confirmExtend}
      />
    </div>
  )
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">{children}</p>
  )
}

function PrimaryKpi({
  label,
  value,
  hint,
  accent,
  to,
}: {
  label: string
  value?: number
  hint: string
  accent: string
  to: string
}) {
  return (
    <Link
      to={to}
      className={`block rounded-2xl border border-line border-l-4 bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-brand/25 hover:shadow-md ${accent}`}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">{label}</p>
      <p className="mt-2.5 font-display text-3xl font-bold tabular-nums text-ink md:text-[2.125rem]">
        {value ?? '—'}
      </p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </Link>
  )
}

function MetricTile({ label, value, sub }: { label: string; value?: number; sub: string }) {
  return (
    <div className="bg-panel px-5 py-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">{value ?? '—'}</p>
      <p className="mt-1 text-xs text-ink-muted">{sub}</p>
    </div>
  )
}

function HealthRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface/80 px-3 py-2.5">
      <span className="text-sm text-ink-muted">{label}</span>
      {value}
    </div>
  )
}

function QuickLink({ to, title, desc }: { to: string; title: string; desc: string }) {
  return (
    <Link
      to={to}
      className="group rounded-2xl border border-line bg-panel p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-brand/30 hover:shadow-md"
    >
      <p className="font-display text-base font-semibold text-ink group-hover:text-brand">{title}</p>
      <p className="mt-1 text-sm text-ink-muted">{desc}</p>
    </Link>
  )
}
