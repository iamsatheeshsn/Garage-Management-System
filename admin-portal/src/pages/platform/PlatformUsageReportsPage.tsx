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
  PaginationBar,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  Table,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import { exportRowsAsExcel, exportRowsAsPdf } from '../../lib/export'
import { statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE, paginateLocal } from '../../lib/pagination'

type UsageLine = {
  uuid: string
  slug: string
  legal_name: string
  status: string
  plan?: string | null
  plan_code?: string | null
  branches_used: number
  branches_max?: number | null
  branches_pct?: number | null
  staff_used: number
  staff_max?: number | null
  staff_pct?: number | null
  storage_max_mb?: number | null
  customers: number
  vehicles: number
  work_orders: number
  work_orders_period: number
  appointments_period: number
  over_branch_limit: boolean
  over_seat_limit: boolean
  near_branch_limit: boolean
  near_seat_limit: boolean
  health: 'ok' | 'watch' | 'over'
}

type ReportPayload = {
  filters: {
    from: string
    to: string
    status?: string | null
    plan_code?: string | null
    q?: string | null
    over_limit?: boolean
    tenant_uuid?: string | null
  }
  scope?: {
    mode: 'platform' | 'tenant'
    uuid?: string | null
    slug?: string | null
    legal_name?: string | null
  }
  summary: {
    garages: number
    branches: number
    staff: number
    customers: number
    vehicles: number
    work_orders: number
    work_orders_period: number
    appointments_period: number
    avg_staff_per_garage: number
    avg_branches_per_garage: number
    over_seat_limit: number
    near_seat_limit: number
    over_branch_limit: number
    near_branch_limit: number
    capacity_alerts: number
  }
  by_plan: {
    code: string
    name: string
    garages: number
    branches: number
    staff: number
    customers: number
    vehicles: number
    work_orders: number
    work_orders_period: number
    over_limit: number
  }[]
  trend: { period: string; label: string; work_orders: number; appointments: number }[]
  lines: UsageLine[]
  plans: { code: string; name: string }[]
  statuses: string[]
  generated_at: string
}

function defaultFrom() {
  const d = new Date()
  d.setMonth(d.getMonth() - 2)
  d.setDate(1)
  return d.toISOString().slice(0, 10)
}

function defaultTo() {
  return new Date().toISOString().slice(0, 10)
}

function healthTone(h: string): 'ok' | 'warn' | 'danger' | 'neutral' {
  if (h === 'over') return 'danger'
  if (h === 'watch') return 'warn'
  if (h === 'ok') return 'ok'
  return 'neutral'
}

function pctLabel(used: number, max?: number | null, pct?: number | null) {
  if (max == null || max <= 0) return `${used} / ∞`
  return `${used} / ${max}${pct != null ? ` (${pct}%)` : ''}`
}

export function PlatformUsageReportsPage() {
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
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [overLimitOnly, setOverLimitOnly] = useState(false)
  const [data, setData] = useState<ReportPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [page, setPage] = useState(1)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const d = await apiRef.current.get<ReportPayload>('/platform/reports/usage', {
        from,
        to,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(planCode ? { plan_code: planCode } : {}),
        ...(q ? { q } : {}),
        ...(overLimitOnly ? { over_limit: 1 } : {}),
        ...tenantQueryRef.current,
      })
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load usage report')
    } finally {
      setLoading(false)
    }
  }, [from, to, statusFilter, planCode, q, overLimitOnly])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  useEffect(() => {
    setPage(1)
  }, [selectedTenantUuid, statusFilter, planCode, q, from, to, overLimitOnly])

  const s = data?.summary
  const subtitle = selectedTenant
    ? `Plan capacity and operational usage for ${selectedTenant.legal_name} — seats, branches, customers, vehicles, and period activity with PDF/Excel export.`
    : 'Platform usage & capacity report — seat and branch entitlement utilization, garage activity, plan mix, and exportable over-limit watchlist.'

  const lines = data?.lines || []
  const { rows: pageRows, meta } = useMemo(
    () => paginateLocal(lines, page, DEFAULT_PAGE_SIZE),
    [lines, page],
  )

  const exportHeaders = [
    'Slug',
    'Garage',
    'Status',
    'Plan',
    'Health',
    'Branches used',
    'Branches max',
    'Branch %',
    'Staff used',
    'Staff max',
    'Seat %',
    'Customers',
    'Vehicles',
    'Work orders (all)',
    'Work orders (period)',
    'Appointments (period)',
  ]

  const exportRows = useMemo(
    () =>
      lines.map((r) => [
        r.slug,
        r.legal_name,
        statusLabel(r.status),
        r.plan || r.plan_code || '—',
        statusLabel(r.health),
        r.branches_used,
        r.branches_max ?? '∞',
        r.branches_pct ?? '—',
        r.staff_used,
        r.staff_max ?? '∞',
        r.staff_pct ?? '—',
        r.customers,
        r.vehicles,
        r.work_orders,
        r.work_orders_period,
        r.appointments_period,
      ]),
    [lines],
  )

  const summaryExportRows = useMemo(() => {
    if (!s) return [] as (string | number)[][]
    return [
      ['Activity from', data?.filters.from || from],
      ['Activity to', data?.filters.to || to],
      ['Garages', s.garages],
      ['Branches', s.branches],
      ['Staff seats used', s.staff],
      ['Customers', s.customers],
      ['Vehicles', s.vehicles],
      ['Work orders (all-time)', s.work_orders],
      ['Work orders (period)', s.work_orders_period],
      ['Appointments (period)', s.appointments_period],
      ['Avg staff / garage', s.avg_staff_per_garage],
      ['Avg branches / garage', s.avg_branches_per_garage],
      ['Over seat limit', s.over_seat_limit],
      ['Near seat limit (≥80%)', s.near_seat_limit],
      ['Over branch limit', s.over_branch_limit],
      ['Near branch limit (≥80%)', s.near_branch_limit],
      ['Capacity alerts', s.capacity_alerts],
    ]
  }, [s, data?.filters, from, to])

  function exportExcel() {
    if (!data) {
      setError('Load the report before exporting.')
      return
    }
    setBusy(true)
    try {
      exportRowsAsExcel(
        `gms-usage-report-${data.filters.from}-to-${data.filters.to}.csv`,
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
        ? `Usage Report — ${selectedTenant.legal_name}`
        : 'Platform Usage & Capacity Report'
      exportRowsAsPdf(`${title} (${data.filters.from} → ${data.filters.to})`, exportHeaders, exportRows)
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
      `gms-usage-summary-${data.filters.from}-to-${data.filters.to}.csv`,
      ['Metric', 'Value'],
      summaryExportRows,
    )
    setSuccess('Summary Excel downloaded.')
  }

  const trendMax = useMemo(
    () => Math.max(1, ...(data?.trend.flatMap((t) => [t.work_orders, t.appointments]) || [1])),
    [data?.trend],
  )

  const planMax = useMemo(
    () => Math.max(1, ...(data?.by_plan.map((p) => p.work_orders_period) || [1])),
    [data?.by_plan],
  )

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
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Usage Reports
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {data?.generated_at ? (
              <p className="mt-2 text-xs text-ink-muted">Generated {when(data.generated_at)}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/plans"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Subscription plans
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
              Activity from
            </label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Activity to</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {(data?.statuses || []).map((st) => (
                <option key={st} value={st}>
                  {statusLabel(st)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Plan</label>
            <Select className="w-40" value={planCode} onChange={(e) => setPlanCode(e.target.value)}>
              <option value="">All plans</option>
              {(data?.plans || []).map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-44"
              placeholder="Slug or name…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 pb-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={overLimitOnly}
              onChange={(e) => setOverLimitOnly(e.target.checked)}
              className="rounded border-line"
            />
            Capacity alerts only
          </label>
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
              setQDraft('')
              setQ('')
              setOverLimitOnly(false)
            }}
          >
            Reset
          </Button>
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          Capacity uses current plan limits. Activity counts (work orders & appointments) use the selected date range.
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
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Garages measured</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{s?.garages ?? 0}</p>
                <p className="mt-1 text-sm text-slate-300">
                  {s?.staff ?? 0} staff · {s?.branches ?? 0} branches
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Period activity</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{s?.work_orders_period ?? 0}</p>
                <p className="mt-1 text-sm text-slate-300">
                  work orders · {s?.appointments_period ?? 0} appointments
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Capacity alerts</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{s?.capacity_alerts ?? 0}</p>
                <p className="mt-1 text-sm text-slate-300">
                  {s?.over_seat_limit ?? 0} over seats · {s?.over_branch_limit ?? 0} over branches
                </p>
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Customers" value={String(s?.customers ?? 0)} hint="CRM records across garages" />
            <Kpi label="Vehicles" value={String(s?.vehicles ?? 0)} hint="Registered fleet" tone="ok" />
            <Kpi
              label="Near seat limit"
              value={String(s?.near_seat_limit ?? 0)}
              hint="≥80% of plan seats"
              tone="warn"
            />
            <Kpi
              label="Over seat limit"
              value={String(s?.over_seat_limit ?? 0)}
              hint="Above plan entitlement"
              tone="danger"
            />
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <Panel>
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold">Activity by month</h2>
                <p className="mt-0.5 text-sm text-ink-muted">Work orders created & appointments scheduled</p>
              </div>
              {(data?.trend || []).every((t) => t.work_orders === 0 && t.appointments === 0) ? (
                <p className="py-8 text-center text-sm text-ink-muted">No activity in this window.</p>
              ) : (
                <div className="flex h-44 items-end gap-2">
                  {(data?.trend || []).map((t) => (
                    <div key={t.period} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                      <div className="flex w-full items-end justify-center gap-0.5" style={{ height: '100%' }}>
                        <div
                          className="w-1/2 max-w-[14px] rounded-t-md bg-emerald-500/85"
                          style={{
                            height: `${Math.max((t.work_orders / trendMax) * 100, t.work_orders > 0 ? 6 : 2)}%`,
                          }}
                          title={`${t.label} WO: ${t.work_orders}`}
                        />
                        <div
                          className="w-1/2 max-w-[14px] rounded-t-md bg-orange-500/85"
                          style={{
                            height: `${Math.max((t.appointments / trendMax) * 100, t.appointments > 0 ? 6 : 2)}%`,
                          }}
                          title={`${t.label} Appt: ${t.appointments}`}
                        />
                      </div>
                      <span className="truncate text-[9px] font-medium text-ink-muted sm:text-[10px]">
                        {t.label.split(' ')[0]}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3 flex gap-4 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Work orders
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-orange-500" /> Appointments
                </span>
              </div>
            </Panel>

            <Panel>
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold">Usage by plan</h2>
                <p className="mt-0.5 text-sm text-ink-muted">Period work orders ranked by plan</p>
              </div>
              {(data?.by_plan || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-muted">No plan usage yet.</p>
              ) : (
                <ul className="space-y-3">
                  {(data?.by_plan || []).map((p) => (
                    <li key={p.code}>
                      <div className="mb-1 flex justify-between gap-2 text-sm">
                        <span className="font-semibold">{p.name}</span>
                        <span className="tabular-nums font-semibold">{p.work_orders_period} WO</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface">
                        <div
                          className="h-full bg-brand"
                          style={{
                            width: `${Math.max((p.work_orders_period / planMax) * 100, p.work_orders_period > 0 ? 4 : 0)}%`,
                          }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        {p.garages} garages · {p.staff} staff · {p.customers} customers
                        {p.over_limit > 0 ? ` · ${p.over_limit} over limit` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </section>

          <Panel className="!p-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Garage capacity & usage</h2>
                <p className="text-sm text-ink-muted">
                  {meta.total} garage{meta.total === 1 ? '' : 's'} · export includes the full filtered set
                </p>
              </div>
              <Link to="/platform/tenants" className="text-sm font-semibold text-brand hover:underline">
                Manage garages
              </Link>
            </div>
            {lines.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-ink-muted">No garages match the current filters.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table
                    headers={[
                      'Garage',
                      'Plan',
                      'Health',
                      'Branches',
                      'Seats',
                      'Customers',
                      'Vehicles',
                      'WO (period)',
                      'Appts',
                    ]}
                  >
                    {pageRows.map((r) => (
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
                        <td className="px-3 py-3 text-sm">
                          <p>{r.plan || '—'}</p>
                          <Badge tone={statusTone(r.status)} className="mt-1">
                            {statusLabel(r.status)}
                          </Badge>
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={healthTone(r.health)}>{statusLabel(r.health)}</Badge>
                        </td>
                        <td className="px-3 py-3 text-sm tabular-nums">
                          {pctLabel(r.branches_used, r.branches_max, r.branches_pct)}
                        </td>
                        <td className="px-3 py-3 text-sm tabular-nums">
                          {pctLabel(r.staff_used, r.staff_max, r.staff_pct)}
                        </td>
                        <td className="px-3 py-3 text-sm tabular-nums font-semibold">{r.customers}</td>
                        <td className="px-3 py-3 text-sm tabular-nums font-semibold">{r.vehicles}</td>
                        <td className="px-3 py-3 text-sm tabular-nums">
                          {r.work_orders_period}
                          <span className="text-ink-muted"> / {r.work_orders}</span>
                        </td>
                        <td className="px-3 py-3 text-sm tabular-nums">{r.appointments_period}</td>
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
                  disabled={loading}
                />
              </>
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
