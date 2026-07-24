import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import {
  Badge,
  Button,
  ErrorBanner,
  Input,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  Table,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import { exportRowsAsExcel, exportRowsAsPdf } from '../../lib/export'
import { money, statusLabel, when } from '../../lib/format'

type SubLine = {
  uuid: string
  slug: string
  legal_name: string
  trade_name?: string | null
  status: string
  plan?: string | null
  plan_code?: string | null
  monthly_price: number
  mrr_contribution: number
  currency: string
  trial_ends_at?: string | null
  suspended_at?: string | null
  started_at?: string | null
  is_paying: boolean
  days_on_trial?: number | null
  trial_days_left?: number | null
}

type ReportPayload = {
  filters: {
    from: string
    to: string
    status?: string | null
    plan_code?: string | null
    tenant_uuid?: string | null
  }
  scope?: {
    mode: 'platform' | 'tenant'
    uuid?: string | null
    slug?: string | null
    legal_name?: string | null
  }
  currency: string
  summary: {
    subscriptions_total: number
    paying: number
    trial: number
    past_due: number
    suspended: number
    cancelled: number
    archived: number
    mrr: number
    arr: number
    arpu: number
    pipeline_mrr: number
    at_risk_mrr: number
    churned_capacity_mrr: number
    conversion_rate: number
    trials_ending_soon: number
    new_in_period: number
    new_paying_in_period: number
    new_trial_in_period: number
    new_mrr_in_period: number
    by_status: Record<string, number>
  }
  by_plan: {
    code: string
    name: string
    monthly_price: number
    garages: number
    paying: number
    trial: number
    mrr: number
    pipeline_mrr: number
  }[]
  trend: { period: string; label: string; starts: number; paying: number; trial: number; new_mrr: number }[]
  trials_ending: SubLine[]
  lines: SubLine[]
  plans: { code: string; name: string }[]
  statuses: string[]
  generated_at: string
}

function defaultFrom() {
  const d = new Date()
  d.setMonth(d.getMonth() - 11)
  d.setDate(1)
  return d.toISOString().slice(0, 10)
}

function defaultTo() {
  return new Date().toISOString().slice(0, 10)
}

export function PlatformSubscriptionReportsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, setSelectedTenantUuid, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery
  const { success, setSuccess } = useSuccessMessage()

  const [from, setFrom] = useState(defaultFrom)
  const [to, setTo] = useState(defaultTo)
  const [statusFilter, setStatusFilter] = useState('')
  const [planCode, setPlanCode] = useState('')
  const [data, setData] = useState<ReportPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const d = await apiRef.current.get<ReportPayload>('/platform/reports/subscriptions', {
        from,
        to,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(planCode ? { plan_code: planCode } : {}),
        ...tenantQueryRef.current,
      })
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load subscription report')
    } finally {
      setLoading(false)
    }
  }, [from, to, statusFilter, planCode])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  const currency = data?.currency || 'INR'
  const s = data?.summary
  const subtitle = selectedTenant
    ? `Subscription lifecycle report for ${selectedTenant.legal_name} — plan mix, trial risk, MRR contribution, and period starts with PDF/Excel export.`
    : 'Platform subscription report — occupancy by status and plan, MRR snapshot, trial expiries, new starts in period, and exportable garage roster.'

  const exportHeaders = [
    'Slug',
    'Garage',
    'Status',
    'Plan',
    'List price',
    'MRR',
    'Currency',
    'Started',
    'Trial ends',
    'Suspended',
  ]

  const exportRows = useMemo(
    () =>
      (data?.lines || []).map((r) => [
        r.slug,
        r.legal_name,
        statusLabel(r.status),
        r.plan || r.plan_code || '—',
        r.monthly_price,
        r.mrr_contribution,
        r.currency,
        r.started_at ? when(r.started_at) : '—',
        r.trial_ends_at ? when(r.trial_ends_at) : '—',
        r.suspended_at ? when(r.suspended_at) : '—',
      ]),
    [data?.lines],
  )

  const summaryExportRows = useMemo(() => {
    if (!s) return [] as (string | number)[][]
    return [
      ['Period from (starts trend)', data?.filters.from || from],
      ['Period to (starts trend)', data?.filters.to || to],
      ['Subscriptions (snapshot)', s.subscriptions_total],
      ['Paying', s.paying],
      ['Trial', s.trial],
      ['Past due', s.past_due],
      ['Suspended', s.suspended],
      ['Cancelled', s.cancelled],
      ['Archived', s.archived],
      ['MRR', s.mrr],
      ['ARR', s.arr],
      ['ARPU', s.arpu],
      ['Pipeline MRR', s.pipeline_mrr],
      ['At-risk MRR', s.at_risk_mrr],
      ['Churned capacity MRR', s.churned_capacity_mrr],
      ['Conversion rate %', s.conversion_rate],
      ['Trials ending ≤14 days', s.trials_ending_soon],
      ['New starts in period', s.new_in_period],
      ['New paying in period', s.new_paying_in_period],
      ['New MRR in period', s.new_mrr_in_period],
      ['Currency', currency],
    ]
  }, [s, data?.filters, from, to, currency])

  function exportExcel() {
    if (!data) {
      setError('Load the report before exporting.')
      return
    }
    setBusy(true)
    try {
      exportRowsAsExcel(
        `gms-subscription-report-${data.filters.from}-to-${data.filters.to}.csv`,
        exportHeaders,
        exportRows,
      )
      setSuccess('Excel export downloaded.')
    } finally {
      setBusy(false)
    }
  }

  function exportPdf() {
    if (!data) {
      setError('Load the report before exporting.')
      return
    }
    setBusy(true)
    try {
      const title = selectedTenant
        ? `Subscription Report — ${selectedTenant.legal_name}`
        : 'Platform Subscription Report'
      exportRowsAsPdf(title, exportHeaders, exportRows)
      setSuccess('PDF export opened for printing.')
    } finally {
      setBusy(false)
    }
  }

  function exportSummaryExcel() {
    if (!data || !s) {
      setError('Load the report before exporting.')
      return
    }
    exportRowsAsExcel(
      `gms-subscription-summary-${data.filters.from}-to-${data.filters.to}.csv`,
      ['Metric', 'Value'],
      summaryExportRows,
    )
    setSuccess('Summary Excel downloaded.')
  }

  const trendMax = useMemo(
    () => Math.max(1, ...(data?.trend.map((t) => t.starts) || [1])),
    [data?.trend],
  )

  const planMax = useMemo(
    () => Math.max(1, ...(data?.by_plan.map((p) => p.garages) || [1])),
    [data?.by_plan],
  )

  const statusEntries = useMemo(() => {
    const map = s?.by_status || {}
    return Object.entries(map).filter(([, n]) => n > 0)
  }, [s?.by_status])

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Reports</p>
              {selectedTenant ? (
                <Badge tone="brand">{selectedTenant.slug}</Badge>
              ) : (
                <Badge tone="neutral">All garages</Badge>
              )}
              <Badge tone="neutral">{currency}</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Subscription Reports
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {data?.generated_at ? (
              <p className="mt-2 text-xs text-ink-muted">Generated {when(data.generated_at)}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/subscriptions"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Manage subscriptions
            </Link>
            <Button type="button" variant="ghost" disabled={busy || !data} onClick={exportSummaryExcel}>
              Summary Excel
            </Button>
            <Button type="button" variant="secondary" disabled={busy || !data} onClick={exportExcel}>
              Export Excel
            </Button>
            <Button type="button" disabled={busy || !data} onClick={exportPdf}>
              Export PDF
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Starts from
            </label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Starts to</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {(data?.statuses || ['active', 'trial', 'past_due', 'suspended', 'cancelled', 'archived']).map((st) => (
                <option key={st} value={st}>
                  {statusLabel(st)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Plan</label>
            <Select className="w-44" value={planCode} onChange={(e) => setPlanCode(e.target.value)}>
              <option value="">All plans</option>
              {(data?.plans || []).map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="button" variant="ghost" disabled={loading} onClick={() => void load()}>
            {loading ? 'Loading…' : 'Apply'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setFrom(defaultFrom())
              setTo(defaultTo())
              setStatusFilter('')
              setPlanCode('')
            }}
          >
            Reset
          </Button>
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          Snapshot metrics reflect current subscriptions. Date range filters new starts / trend charts.
        </p>
      </Panel>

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
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Subscriptions</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{s?.subscriptions_total ?? 0}</p>
                <p className="mt-1 text-sm text-slate-300">
                  {s?.paying ?? 0} paying · {s?.trial ?? 0} trial
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Live MRR</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{money(s?.mrr, currency)}</p>
                <p className="mt-1 text-sm text-slate-300">
                  ARR {money(s?.arr, currency)} · ARPU {money(s?.arpu, currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Period starts</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{s?.new_in_period ?? 0}</p>
                <p className="mt-1 text-sm text-slate-300">
                  {s?.new_paying_in_period ?? 0} paying · +{money(s?.new_mrr_in_period, currency)} MRR
                </p>
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi
              label="Pipeline MRR"
              value={money(s?.pipeline_mrr, currency)}
              hint={`${s?.trial ?? 0} trials if converted`}
            />
            <Kpi
              label="At-risk MRR"
              value={money(s?.at_risk_mrr, currency)}
              hint={`${s?.past_due ?? 0} past due`}
              tone="warn"
            />
            <Kpi
              label="Conversion rate"
              value={`${s?.conversion_rate ?? 0}%`}
              hint="Paying ÷ (paying + trial)"
              tone="ok"
            />
            <Kpi
              label="Trials ending soon"
              value={String(s?.trials_ending_soon ?? 0)}
              hint="Within 14 days"
              tone="danger"
            />
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <Panel>
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold">New subscriptions by month</h2>
                <p className="mt-0.5 text-sm text-ink-muted">Garage starts in the selected date range</p>
              </div>
              {(data?.trend || []).every((t) => t.starts === 0) ? (
                <p className="py-8 text-center text-sm text-ink-muted">No subscription starts in this window.</p>
              ) : (
                <div className="flex h-44 items-end gap-1.5 sm:gap-2">
                  {(data?.trend || []).map((t) => (
                    <div key={t.period} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                      <span className="text-[9px] font-semibold tabular-nums text-ink-muted sm:text-[10px]">
                        {t.starts > 0 ? t.starts : ''}
                      </span>
                      <div
                        className="w-full rounded-t-md bg-orange-500/80 transition hover:bg-orange-500"
                        style={{
                          height: `${Math.max((t.starts / trendMax) * 100, t.starts > 0 ? 6 : 2)}%`,
                        }}
                        title={`${t.label}: ${t.starts} starts (${t.paying} paying, ${t.trial} trial)`}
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
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold">Occupancy by plan</h2>
                <p className="mt-0.5 text-sm text-ink-muted">Current snapshot · paying MRR vs pipeline</p>
              </div>
              {(data?.by_plan || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-muted">No plan occupancy.</p>
              ) : (
                <ul className="space-y-3">
                  {(data?.by_plan || []).map((p) => (
                    <li key={p.code}>
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-semibold">
                          {p.name}{' '}
                          <span className="font-mono text-xs font-normal text-ink-muted">
                            {money(p.monthly_price, currency)}/mo
                          </span>
                        </span>
                        <span className="tabular-nums font-semibold">{p.garages} garages</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface">
                        <div
                          className="h-full bg-brand"
                          style={{ width: `${Math.max((p.garages / planMax) * 100, p.garages > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        {p.paying} paying · {money(p.mrr, currency)} MRR · pipeline {money(p.pipeline_mrr, currency)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <Panel>
              <h2 className="font-display text-lg font-semibold">By status</h2>
              <p className="mt-0.5 mb-4 text-sm text-ink-muted">Current subscription states</p>
              {statusEntries.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-muted">No status data.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {statusEntries.map(([st, n]) => (
                    <li key={st} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <Badge tone={statusTone(st)}>{statusLabel(st)}</Badge>
                      <span className="font-semibold tabular-nums">{n}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel className="lg:col-span-2 !p-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-semibold">Trials ending soon</h2>
                  <p className="text-sm text-ink-muted">Next 14 days · convert or extend</p>
                </div>
                <Link to="/platform/trials" className="text-sm font-semibold text-brand hover:underline">
                  Trial accounts
                </Link>
              </div>
              {(data?.trials_ending || []).length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-ink-muted">No trials ending in the next 14 days.</p>
              ) : (
                <Table headers={['Garage', 'Plan', 'Days left', 'Ends']}>
                  {(data?.trials_ending || []).map((r) => (
                    <tr key={r.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          className="text-left font-semibold hover:text-brand hover:underline"
                          onClick={() => setSelectedTenantUuid(r.uuid)}
                        >
                          {r.legal_name}
                        </button>
                        <p className="font-mono text-[11px] text-ink-muted">{r.slug}</p>
                      </td>
                      <td className="px-3 py-3 text-sm">{r.plan || '—'}</td>
                      <td className="px-3 py-3">
                        <Badge tone={(r.trial_days_left ?? 99) <= 3 ? 'danger' : 'warn'}>
                          {r.trial_days_left ?? '—'}d
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-sm text-ink-muted">
                        {r.trial_ends_at ? when(r.trial_ends_at) : '—'}
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>
          </section>

          <Panel className="!p-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Subscription roster</h2>
                <p className="text-sm text-ink-muted">
                  {data?.lines.length ?? 0} garage{(data?.lines.length ?? 0) === 1 ? '' : 's'} · export uses this table
                </p>
              </div>
              <Link to="/platform/subscriptions" className="text-sm font-semibold text-brand hover:underline">
                Open manager
              </Link>
            </div>
            {(data?.lines || []).length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-ink-muted">
                No subscriptions match the current filters.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table headers={['Garage', 'Plan', 'Status', 'List price', 'MRR', 'Started']}>
                  {(data?.lines || []).slice(0, 100).map((r) => (
                    <tr key={r.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          className="text-left font-semibold hover:text-brand hover:underline"
                          onClick={() => setSelectedTenantUuid(r.uuid)}
                        >
                          {r.legal_name}
                        </button>
                        <p className="font-mono text-[11px] text-ink-muted">{r.slug}</p>
                      </td>
                      <td className="px-3 py-3 text-sm">{r.plan || '—'}</td>
                      <td className="px-3 py-3">
                        <Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-sm">
                        {money(r.monthly_price, r.currency || currency)}
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums">
                        {money(r.mrr_contribution, r.currency || currency)}
                      </td>
                      <td className="px-3 py-3 text-sm text-ink-muted">
                        {r.started_at ? when(r.started_at) : '—'}
                      </td>
                    </tr>
                  ))}
                </Table>
                {(data?.lines.length || 0) > 100 ? (
                  <p className="border-t border-line px-5 py-3 text-xs text-ink-muted">
                    Showing first 100 of {data?.lines.length} rows. Export Excel/PDF includes the full set.
                  </p>
                ) : null}
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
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
  tone?: 'ok' | 'warn' | 'danger'
}) {
  const bar =
    tone === 'ok'
      ? 'border-l-emerald-500'
      : tone === 'warn'
        ? 'border-l-amber-500'
        : tone === 'danger'
          ? 'border-l-rose-500'
          : 'border-l-brand'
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
