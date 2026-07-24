import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import { Badge, Button, ErrorBanner, Panel, statusTone, Table } from '../../components/ui'
import { statusLabel, when } from '../../lib/format'

type AnalyticsPayload = {
  scope?: {
    mode: 'platform' | 'tenant'
    uuid?: string | null
    slug?: string | null
    legal_name?: string | null
  }
  summary: {
    garages_total: number
    garages_active: number
    garages_trial: number
    garages_suspended: number
    garages_past_due: number
    activation_rate: number
    trial_share: number
    converted_base: number
    branches: number
    staff_users: number
    avg_branches_per_garage: number
    avg_staff_per_garage: number
    plans_active: number
  }
  status_mix: { status: string; garages: number; pct: number }[]
  plan_mix: { code: string; name: string; garages: number; pct: number }[]
  growth: { period: string; label: string; garages: number }[]
  trials: {
    active: number
    ending_7_days: number
    expired: number
    watchlist: {
      uuid: string
      slug: string
      legal_name: string
      plan?: string | null
      trial_ends_at?: string | null
      status: string
    }[]
  }
  footprint: {
    by_timezone: { timezone: string; garages: number }[]
    by_currency: { currency: string; garages: number }[]
  }
  generated_at: string
}

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-emerald-500',
  trial: 'bg-orange-500',
  past_due: 'bg-amber-500',
  suspended: 'bg-rose-500',
  cancelled: 'bg-slate-400',
  archived: 'bg-slate-300',
}

const PLAN_COLORS = ['bg-brand', 'bg-accent', 'bg-emerald-500', 'bg-amber-500', 'bg-orange-400', 'bg-slate-400']

export function PlatformAnalyticsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, setSelectedTenantUuid, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery

  const [data, setData] = useState<AnalyticsPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (soft = false) => {
    if (soft) setRefreshing(true)
    else setLoading(true)
    try {
      const d = await apiRef.current.get<AnalyticsPayload>('/platform/analytics', tenantQueryRef.current)
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load SaaS analytics')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  const s = data?.summary
  const scoped = Boolean(selectedTenant)
  const subtitle = selectedTenant
    ? `Garage analytics for ${selectedTenant.legal_name} — occupancy, plan mix, growth, and trial risk.`
    : 'Platform SaaS analytics — garage growth, activation, plan mix, staffing density, and trial conversion risk.'

  const growthMax = useMemo(
    () => Math.max(1, ...(data?.growth.map((g) => g.garages) || [1])),
    [data?.growth],
  )

  const growthTotal = useMemo(
    () => (data?.growth || []).reduce((a, g) => a + g.garages, 0),
    [data?.growth],
  )

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Dashboard</p>
              {scoped ? (
                <Badge tone="brand">{selectedTenant?.slug}</Badge>
              ) : (
                <Badge tone="neutral">All garages</Badge>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              SaaS Analytics
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {data?.generated_at ? (
              <p className="mt-2 text-xs text-ink-muted">Generated {when(data.generated_at)}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={refreshing || loading} onClick={() => void load(true)}>
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Link
              to="/platform"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Platform dashboard
            </Link>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-line bg-panel" />
          ))}
        </div>
      ) : (
        <>
          <section>
            <SectionLabel>Key metrics</SectionLabel>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard label="Garages" value={s?.garages_total} hint="Total tenant accounts" accent="border-l-brand" />
              <KpiCard
                label="Activation rate"
                value={s ? `${s.activation_rate}%` : undefined}
                hint={`${s?.garages_active ?? 0} active garages`}
                accent="border-l-emerald-500"
              />
              <KpiCard
                label="Trial share"
                value={s ? `${s.trial_share}%` : undefined}
                hint={`${s?.garages_trial ?? 0} on trial`}
                accent="border-l-accent"
              />
              <KpiCard
                label="Suspended"
                value={s?.garages_suspended}
                hint={`${s?.garages_past_due ?? 0} past due`}
                accent="border-l-rose-500"
              />
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MiniStat label="Branches" value={s?.branches} sub={`${s?.avg_branches_per_garage ?? 0} avg / garage`} />
            <MiniStat label="Staff users" value={s?.staff_users} sub={`${s?.avg_staff_per_garage ?? 0} avg / garage`} />
            <MiniStat label="Active plans" value={s?.plans_active} sub="Catalog offerings" to="/platform/plans" />
            <MiniStat
              label="Trials at risk"
              value={(s?.garages_trial ?? 0) > 0 ? (data?.trials.ending_7_days ?? 0) + (data?.trials.expired ?? 0) : 0}
              sub={`${data?.trials.ending_7_days ?? 0} end in 7d · ${data?.trials.expired ?? 0} expired`}
              to="/platform/trials"
            />
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <Panel>
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">Garage growth</h2>
                  <p className="mt-0.5 text-sm text-ink-muted">
                    New garages provisioned · last 12 months · {growthTotal} total
                  </p>
                </div>
              </div>
              {(data?.growth || []).every((g) => g.garages === 0) ? (
                <p className="py-8 text-center text-sm text-ink-muted">No provisioning activity in this window.</p>
              ) : (
                <div className="flex h-44 items-end gap-1.5 sm:gap-2">
                  {(data?.growth || []).map((g) => (
                    <div key={g.period} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                      <span className="text-[10px] font-semibold tabular-nums text-ink-muted">
                        {g.garages > 0 ? g.garages : ''}
                      </span>
                      <div
                        className="w-full rounded-t-md bg-brand/80 transition hover:bg-brand"
                        style={{ height: `${Math.max((g.garages / growthMax) * 100, g.garages > 0 ? 6 : 2)}%` }}
                        title={`${g.label}: ${g.garages}`}
                      />
                      <span className="truncate text-[9px] font-medium text-ink-muted sm:text-[10px]">
                        {g.label.split(' ')[0]}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel>
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold">Lifecycle mix</h2>
                <p className="mt-0.5 text-sm text-ink-muted">Share of garages by status</p>
              </div>
              {(data?.status_mix || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-muted">No garages yet.</p>
              ) : (
                <>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-surface ring-1 ring-line">
                    {(data?.status_mix || []).map((row) => (
                      <div
                        key={row.status}
                        className={STATUS_COLORS[row.status] || 'bg-slate-400'}
                        style={{ width: `${Math.max(row.pct, row.garages > 0 ? 2 : 0)}%` }}
                        title={`${statusLabel(row.status)}: ${row.garages}`}
                      />
                    ))}
                  </div>
                  <ul className="mt-4 space-y-1">
                    {(data?.status_mix || []).map((row) => (
                      <li key={row.status}>
                        <Link
                          to="/platform/tenants"
                          className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-surface"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className={`h-2.5 w-2.5 rounded-full ${STATUS_COLORS[row.status] || 'bg-slate-400'}`} />
                            <span className="capitalize">{statusLabel(row.status)}</span>
                          </span>
                          <span className="font-semibold tabular-nums">
                            {row.garages}
                            <span className="ml-2 text-xs font-medium text-ink-muted">{row.pct}%</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Panel>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <Panel className="lg:col-span-2 !p-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-semibold">Plan mix</h2>
                  <p className="text-sm text-ink-muted">Garage occupancy by subscription plan</p>
                </div>
                <Link to="/platform/plans" className="text-sm font-semibold text-brand hover:underline">
                  Manage plans
                </Link>
              </div>
              {(data?.plan_mix || []).length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-ink-muted">No plan assignments yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table headers={['Plan', 'Code', 'Garages', 'Share']}>
                    {(data?.plan_mix || []).map((p, idx) => (
                      <tr key={p.code} className="border-b border-line/70 last:border-0">
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <span className={`h-2.5 w-2.5 rounded-full ${PLAN_COLORS[idx % PLAN_COLORS.length]}`} />
                            <span className="font-semibold">{p.name}</span>
                          </div>
                          <div className="mt-2 h-1.5 max-w-xs overflow-hidden rounded-full bg-surface">
                            <div
                              className={`h-full ${PLAN_COLORS[idx % PLAN_COLORS.length]}`}
                              style={{ width: `${Math.max(p.pct, p.garages > 0 ? 2 : 0)}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-ink-muted">{p.code}</td>
                        <td className="px-3 py-3 font-semibold tabular-nums">{p.garages}</td>
                        <td className="px-3 py-3 tabular-nums text-ink-muted">{p.pct}%</td>
                      </tr>
                    ))}
                  </Table>
                </div>
              )}
            </Panel>

            <Panel className="!p-0 overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-semibold">Trial watchlist</h2>
                  <p className="text-sm text-ink-muted">Closest trial end dates</p>
                </div>
                <Link to="/platform/trials" className="text-sm font-semibold text-brand hover:underline">
                  All
                </Link>
              </div>
              <ul className="divide-y divide-line">
                {(data?.trials.watchlist || []).length === 0 ? (
                  <li className="px-5 py-10 text-center text-sm text-ink-muted">
                    {scoped ? 'This garage is not on trial.' : 'No active trials.'}
                  </li>
                ) : (
                  (data?.trials.watchlist || []).map((t) => (
                    <li key={t.uuid} className="px-5 py-3">
                      <button
                        type="button"
                        className="text-left text-sm font-semibold text-ink hover:text-brand hover:underline"
                        onClick={() => setSelectedTenantUuid(t.uuid)}
                      >
                        {t.legal_name}
                      </button>
                      <p className="font-mono text-[11px] text-ink-muted">{t.slug}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge>
                        <span className="text-xs text-ink-muted">Ends {when(t.trial_ends_at)}</span>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </Panel>
          </section>

          <section className="grid gap-4 md:grid-cols-2">
            <Panel>
              <h2 className="font-display text-lg font-semibold">Timezone footprint</h2>
              <p className="mt-0.5 text-sm text-ink-muted">Operating regions across garages</p>
              <DistributionList
                rows={(data?.footprint.by_timezone || []).map((r) => ({
                  key: r.timezone,
                  label: r.timezone,
                  value: r.garages,
                }))}
                empty="No timezone data."
              />
            </Panel>
            <Panel>
              <h2 className="font-display text-lg font-semibold">Currency footprint</h2>
              <p className="mt-0.5 text-sm text-ink-muted">Billing currencies in use</p>
              <DistributionList
                rows={(data?.footprint.by_currency || []).map((r) => ({
                  key: r.currency,
                  label: r.currency,
                  value: r.garages,
                }))}
                empty="No currency data."
              />
            </Panel>
          </section>

          <section>
            <SectionLabel>Related</SectionLabel>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <QuickLink to="/platform" title="Platform dashboard" desc="Live KPIs & health" />
              <QuickLink to="/platform/tenants" title="Garages" desc="Provision & manage" />
              <QuickLink to="/platform/trials" title="Trial accounts" desc="Activate or extend" />
              <QuickLink to="/platform/reports/tenants" title="Tenant reports" desc="Export occupancy" />
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">{children}</p>
}

function KpiCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string
  value?: number | string
  hint: string
  accent: string
}) {
  return (
    <div
      className={`rounded-2xl border border-line border-l-4 bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${accent}`}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">{label}</p>
      <p className="mt-2.5 font-display text-3xl font-bold tabular-nums text-ink">{value ?? '—'}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}

function MiniStat({
  label,
  value,
  sub,
  to,
}: {
  label: string
  value?: number
  sub: string
  to?: string
}) {
  const body = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-2xl font-bold tabular-nums">{value ?? '—'}</p>
      <p className="mt-1 text-xs text-ink-muted">{sub}</p>
    </>
  )
  if (to) {
    return (
      <Link
        to={to}
        className="block rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-brand/30 hover:shadow-md"
      >
        {body}
      </Link>
    )
  }
  return (
    <div className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">{body}</div>
  )
}

function DistributionList({
  rows,
  empty,
}: {
  rows: { key: string; label: string; value: number }[]
  empty: string
}) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (!rows.length) return <p className="mt-6 text-center text-sm text-ink-muted">{empty}</p>
  return (
    <ul className="mt-4 space-y-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex justify-between gap-2 text-sm">
            <span className="font-medium text-ink">{r.label}</span>
            <span className="tabular-nums text-ink-muted">{r.value}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface">
            <div className="h-full rounded-full bg-brand/70" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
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
