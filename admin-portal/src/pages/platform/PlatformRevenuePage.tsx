import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import { Badge, Button, ErrorBanner, Panel, statusTone, Table } from '../../components/ui'
import { money, statusLabel, when } from '../../lib/format'

type RevenuePayload = {
  scope?: {
    mode: 'platform' | 'tenant'
    uuid?: string | null
    slug?: string | null
    legal_name?: string | null
  }
  currency: string
  pricing_basis: string
  summary: {
    mrr: number
    arr: number
    arpu: number
    pipeline_mrr: number
    at_risk_mrr: number
    churned_capacity_mrr: number
    paying_garages: number
    trial_garages: number
    suspended_garages: number
    past_due_garages: number
    garages_total: number
  }
  by_plan: {
    code: string
    name: string
    monthly_price: number
    garages: number
    paying_garages: number
    mrr: number
    pipeline_mrr: number
  }[]
  trend: { period: string; label: string; new_mrr: number; new_paying: number }[]
  top_garages: {
    uuid: string
    slug: string
    legal_name: string
    status: string
    plan?: string | null
    plan_code?: string
    monthly_price: number
    mrr_contribution: number
    currency: string
  }[]
  catalog: { code: string; name: string; monthly_price: number; currency: string }[]
  generated_at: string
}

const PLAN_COLORS = ['bg-brand', 'bg-accent', 'bg-emerald-500', 'bg-amber-500', 'bg-orange-400', 'bg-slate-400']

export function PlatformRevenuePage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, setSelectedTenantUuid, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery

  const [data, setData] = useState<RevenuePayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (soft = false) => {
    if (soft) setRefreshing(true)
    else setLoading(true)
    try {
      const d = await apiRef.current.get<RevenuePayload>('/platform/revenue', tenantQueryRef.current)
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load revenue dashboard')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  const s = data?.summary
  const currency = data?.currency || 'INR'
  const scoped = Boolean(selectedTenant)
  const subtitle = selectedTenant
    ? `Recurring subscription revenue for ${selectedTenant.legal_name} — monthly contribution, list price, and conversion pipeline.`
    : 'Track SaaS subscription revenue across garages — MRR, ARR, ARPU, trial pipeline value, and plan mix from current list prices.'

  useEffect(() => {
    const id = window.setInterval(() => void load(true), 90_000)
    return () => window.clearInterval(id)
  }, [load])

  const trendMax = useMemo(
    () => Math.max(1, ...(data?.trend.map((t) => t.new_mrr) || [1])),
    [data?.trend],
  )

  const planMrrMax = useMemo(
    () => Math.max(1, ...(data?.by_plan.map((p) => p.mrr) || [1])),
    [data?.by_plan],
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
              <Badge tone="neutral">{currency}</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Revenue Dashboard
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            <p className="mt-2 text-xs text-ink-muted">
              Calculated from plan list prices × paying garage status
              {data?.generated_at ? ` · Updated ${when(data.generated_at)}` : ''}
              {refreshing ? ' · Refreshing…' : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={refreshing || loading} onClick={() => void load(true)}>
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Link
              to="/platform/plans"
              className="inline-flex items-center justify-center rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-deep"
            >
              Subscription plans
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
          <section className="rounded-2xl border border-line bg-gradient-to-br from-navy to-navy-soft p-5 text-white shadow-[0_12px_40px_-24px_rgba(11,18,32,0.55)] md:p-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Monthly recurring</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{money(s?.mrr, currency)}</p>
                <p className="mt-1 text-sm text-slate-300">{s?.paying_garages ?? 0} paying garages</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Annualized</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{money(s?.arr, currency)}</p>
                <p className="mt-1 text-sm text-slate-300">ARR from current MRR</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Upside</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{money(s?.pipeline_mrr, currency)}</p>
                <p className="mt-1 text-sm text-slate-300">{s?.trial_garages ?? 0} trials if converted</p>
              </div>
            </div>
          </section>

          <section>
            <SectionLabel>Key metrics</SectionLabel>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                label="MRR"
                value={money(s?.mrr, currency)}
                hint={`${s?.paying_garages ?? 0} paying garages`}
                accent="border-l-brand"
              />
              <KpiCard
                label="ARR"
                value={money(s?.arr, currency)}
                hint="Annualized from MRR"
                accent="border-l-emerald-500"
              />
              <KpiCard
                label="ARPU"
                value={money(s?.arpu, currency)}
                hint="Avg revenue / paying garage"
                accent="border-l-accent"
              />
              <KpiCard
                label="Trial pipeline"
                value={money(s?.pipeline_mrr, currency)}
                hint={`${s?.trial_garages ?? 0} trials if converted`}
                accent="border-l-amber-500"
              />
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MiniStat
              label="At-risk MRR"
              value={money(s?.at_risk_mrr, currency)}
              sub={`${s?.past_due_garages ?? 0} past due`}
              tone="warn"
            />
            <MiniStat
              label="Churned capacity"
              value={money(s?.churned_capacity_mrr, currency)}
              sub={`${s?.suspended_garages ?? 0} suspended+`}
              tone="danger"
            />
            <MiniStat
              label="Paying garages"
              value={String(s?.paying_garages ?? 0)}
              sub={`of ${s?.garages_total ?? 0} total`}
              to="/platform/tenants"
            />
            <MiniStat
              label="On trial"
              value={String(s?.trial_garages ?? 0)}
              sub="Conversion opportunity"
              to="/platform/trials"
            />
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <Panel>
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold">New paying MRR</h2>
                <p className="mt-0.5 text-sm text-ink-muted">
                  Estimated MRR from paying garages provisioned each month · last 12 months
                </p>
              </div>
              {(data?.trend || []).every((t) => t.new_mrr === 0) ? (
                <p className="py-8 text-center text-sm text-ink-muted">No paying garage additions in this window.</p>
              ) : (
                <div className="flex h-44 items-end gap-1.5 sm:gap-2">
                  {(data?.trend || []).map((t) => (
                    <div key={t.period} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                      <span className="text-[9px] font-semibold tabular-nums text-ink-muted sm:text-[10px]">
                        {t.new_mrr > 0 ? Math.round(t.new_mrr) : ''}
                      </span>
                      <div
                        className="w-full rounded-t-md bg-emerald-500/80 transition hover:bg-emerald-500"
                        style={{
                          height: `${Math.max((t.new_mrr / trendMax) * 100, t.new_mrr > 0 ? 6 : 2)}%`,
                        }}
                        title={`${t.label}: ${money(t.new_mrr, currency)} (${t.new_paying} garages)`}
                      />
                      <span className="truncate text-[9px] font-medium text-ink-muted sm:text-[10px]">
                        {t.label.split(' ')[0]}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel>
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">MRR by plan</h2>
                  <p className="mt-0.5 text-sm text-ink-muted">Paying contribution vs trial pipeline</p>
                </div>
                <Link to="/platform/plans" className="text-sm font-semibold text-brand hover:underline">
                  Plans
                </Link>
              </div>
              {(data?.by_plan || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-muted">No plan revenue yet.</p>
              ) : (
                <ul className="space-y-4">
                  {(data?.by_plan || []).map((p, idx) => (
                    <li key={p.code}>
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="flex items-center gap-2 font-semibold">
                          <span className={`h-2.5 w-2.5 rounded-full ${PLAN_COLORS[idx % PLAN_COLORS.length]}`} />
                          {p.name}
                          <span className="font-mono text-xs font-normal text-ink-muted">
                            {money(p.monthly_price, currency)}/mo
                          </span>
                        </span>
                        <span className="tabular-nums font-semibold">{money(p.mrr, currency)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface">
                        <div
                          className={`h-full ${PLAN_COLORS[idx % PLAN_COLORS.length]}`}
                          style={{ width: `${Math.max((p.mrr / planMrrMax) * 100, p.mrr > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        {p.paying_garages} paying · pipeline {money(p.pipeline_mrr, currency)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <Panel className="lg:col-span-2 !p-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-semibold">Top contributing garages</h2>
                  <p className="text-sm text-ink-muted">Ranked by current MRR contribution</p>
                </div>
                <Link to="/platform/tenants" className="text-sm font-semibold text-brand hover:underline">
                  All garages
                </Link>
              </div>
              {(data?.top_garages || []).length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-ink-muted">No garages found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table headers={['Garage', 'Plan', 'Status', 'List price', 'MRR']}>
                    {(data?.top_garages || []).map((g) => (
                      <tr key={g.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            className="text-left font-semibold text-ink hover:text-brand hover:underline"
                            onClick={() => setSelectedTenantUuid(g.uuid)}
                          >
                            {g.legal_name}
                          </button>
                          <p className="font-mono text-[11px] text-ink-muted">{g.slug}</p>
                        </td>
                        <td className="px-3 py-3 text-sm">{g.plan || '—'}</td>
                        <td className="px-3 py-3">
                          <Badge tone={statusTone(g.status)}>{statusLabel(g.status)}</Badge>
                        </td>
                        <td className="px-3 py-3 tabular-nums text-sm">
                          {money(g.monthly_price, g.currency || currency)}
                        </td>
                        <td className="px-3 py-3 font-semibold tabular-nums">
                          {money(g.mrr_contribution, g.currency || currency)}
                        </td>
                      </tr>
                    ))}
                  </Table>
                </div>
              )}
            </Panel>

            <Panel className="!p-0 overflow-hidden">
              <div className="border-b border-line px-5 py-4">
                <h2 className="font-display text-lg font-semibold">Plan catalog</h2>
                <p className="text-sm text-ink-muted">Current list prices</p>
              </div>
              <ul className="divide-y divide-line">
                {(data?.catalog || []).length === 0 ? (
                  <li className="px-5 py-10 text-center text-sm text-ink-muted">No plans.</li>
                ) : (
                  (data?.catalog || []).map((p) => (
                    <li key={p.code} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div>
                        <p className="text-sm font-semibold">{p.name}</p>
                        <p className="font-mono text-[11px] text-ink-muted">{p.code}</p>
                      </div>
                      <p className="text-sm font-bold tabular-nums text-ink">
                        {money(p.monthly_price, p.currency || currency)}
                        <span className="text-xs font-medium text-ink-muted">/mo</span>
                      </p>
                    </li>
                  ))
                )}
              </ul>
              <div className="border-t border-line px-5 py-3">
                <Link to="/platform/plans" className="text-sm font-semibold text-brand hover:underline">
                  Manage entitlements →
                </Link>
              </div>
            </Panel>
          </section>

          <section>
            <SectionLabel>Related</SectionLabel>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <QuickLink to="/platform" title="Platform dashboard" desc="Occupancy & health" />
              <QuickLink to="/platform/analytics" title="SaaS Analytics" desc="Growth & activation" />
              <QuickLink to="/platform/trials" title="Trial accounts" desc="Convert pipeline" />
              <QuickLink to="/platform/billing/invoices" title="Subscription invoices" desc="Issue, collect & print" />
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
  value?: string
  hint: string
  accent: string
}) {
  return (
    <div
      className={`rounded-2xl border border-line border-l-4 bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${accent}`}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">{label}</p>
      <p className="mt-2.5 font-display text-2xl font-bold tabular-nums text-ink md:text-3xl">{value ?? '—'}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}

function MiniStat({
  label,
  value,
  sub,
  to,
  tone,
}: {
  label: string
  value?: string
  sub: string
  to?: string
  tone?: 'warn' | 'danger'
}) {
  const bar =
    tone === 'warn' ? 'border-l-amber-500' : tone === 'danger' ? 'border-l-rose-500' : 'border-l-slate-300'
  const body = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-xl font-bold tabular-nums md:text-2xl">{value ?? '—'}</p>
      <p className="mt-1 text-xs text-ink-muted">{sub}</p>
    </>
  )
  const cls = `block rounded-2xl border border-line border-l-4 bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${bar}`
  if (to) {
    return (
      <Link to={to} className={`${cls} transition hover:border-brand/30 hover:shadow-md`}>
        {body}
      </Link>
    )
  }
  return <div className={cls}>{body}</div>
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
