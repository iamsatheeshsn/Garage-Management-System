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

type TenantLine = {
  uuid: string
  slug: string
  legal_name: string
  trade_name?: string | null
  status: string
  plan?: string | null
  plan_code?: string | null
  timezone?: string | null
  currency_code: string
  branches_count: number
  trial_ends_at?: string | null
  suspended_at?: string | null
  created_at?: string | null
  trial_days_left?: number | null
}

type ReportPayload = {
  filters: {
    from: string
    to: string
    status?: string | null
    plan_code?: string | null
    q?: string | null
    tenant_uuid?: string | null
  }
  scope?: {
    mode: 'platform' | 'tenant'
    uuid?: string | null
    slug?: string | null
    legal_name?: string | null
  }
  summary: {
    garages_total: number
    active: number
    trial: number
    past_due: number
    suspended: number
    cancelled: number
    archived: number
    accessible: number
    occupancy_rate: number
    branches_total: number
    garages_with_branches: number
    garages_without_branches: number
    avg_branches: number
    trials_ending_soon: number
    new_in_period: number
    by_status: Record<string, number>
  }
  by_plan: {
    code: string
    name: string
    garages: number
    branches: number
    active: number
    trial: number
  }[]
  trend: { period: string; label: string; signups: number; active: number; trial: number }[]
  trials_ending: TenantLine[]
  lines: TenantLine[]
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

export function PlatformTenantReportsPage() {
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
      const d = await apiRef.current.get<ReportPayload>('/platform/reports/tenants', {
        from,
        to,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(planCode ? { plan_code: planCode } : {}),
        ...(q ? { q } : {}),
        ...tenantQueryRef.current,
      })
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load tenant report')
    } finally {
      setLoading(false)
    }
  }, [from, to, statusFilter, planCode, q])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  useEffect(() => {
    setPage(1)
  }, [selectedTenantUuid, statusFilter, planCode, q, from, to])

  const s = data?.summary
  const subtitle = selectedTenant
    ? `Garage occupancy report for ${selectedTenant.legal_name} — status, plan, branches, and trial window with PDF/Excel export.`
    : 'Garage occupancy across the SaaS platform — status mix, plan distribution, branch footprint, signup trend, and exportable tenant roster.'

  const lines = data?.lines || []
  const { rows: pageRows, meta } = useMemo(
    () => paginateLocal(lines, page, DEFAULT_PAGE_SIZE),
    [lines, page],
  )

  const exportHeaders = [
    'Slug',
    'Legal name',
    'Trade name',
    'Status',
    'Plan',
    'Branches',
    'Timezone',
    'Currency',
    'Created',
    'Trial ends',
    'Suspended',
  ]

  const exportRows = useMemo(
    () =>
      lines.map((t) => [
        t.slug,
        t.legal_name,
        t.trade_name || '—',
        statusLabel(t.status),
        t.plan || t.plan_code || '—',
        t.branches_count,
        t.timezone || '—',
        t.currency_code,
        t.created_at ? when(t.created_at) : '—',
        t.trial_ends_at ? when(t.trial_ends_at) : '—',
        t.suspended_at ? when(t.suspended_at) : '—',
      ]),
    [lines],
  )

  const summaryExportRows = useMemo(() => {
    if (!s) return [] as (string | number)[][]
    return [
      ['Signups from', data?.filters.from || from],
      ['Signups to', data?.filters.to || to],
      ['Garages (snapshot)', s.garages_total],
      ['Active', s.active],
      ['Trial', s.trial],
      ['Past due', s.past_due],
      ['Suspended', s.suspended],
      ['Cancelled', s.cancelled],
      ['Archived', s.archived],
      ['Accessible', s.accessible],
      ['Occupancy rate %', s.occupancy_rate],
      ['Branches total', s.branches_total],
      ['Avg branches / garage', s.avg_branches],
      ['Garages without branches', s.garages_without_branches],
      ['Trials ending ≤14 days', s.trials_ending_soon],
      ['New signups in period', s.new_in_period],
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
        `gms-tenant-report-${data.filters.from}-to-${data.filters.to}.csv`,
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
        ? `Tenant Report — ${selectedTenant.legal_name}`
        : 'Platform Tenant / Garage Occupancy Report'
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
      `gms-tenant-summary-${data.filters.from}-to-${data.filters.to}.csv`,
      ['Metric', 'Value'],
      summaryExportRows,
    )
    setSuccess('Summary Excel downloaded.')
  }

  const trendMax = useMemo(
    () => Math.max(1, ...(data?.trend.map((t) => t.signups) || [1])),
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
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Tenant Reports
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {data?.generated_at ? (
              <p className="mt-2 text-xs text-ink-muted">Generated {when(data.generated_at)}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/tenants"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Manage garages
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
              Signups from
            </label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Signups to</label>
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
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-48"
              placeholder="Slug or name…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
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
              setQDraft('')
              setQ('')
            }}
          >
            Reset
          </Button>
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          Snapshot metrics reflect current garage occupancy. Date range drives the signup trend chart.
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
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Garages</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{s?.garages_total ?? 0}</p>
                <p className="mt-1 text-sm text-slate-300">
                  {s?.accessible ?? 0} accessible · {s?.occupancy_rate ?? 0}% occupancy
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Branches</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{s?.branches_total ?? 0}</p>
                <p className="mt-1 text-sm text-slate-300">
                  Avg {s?.avg_branches ?? 0} / garage · {s?.garages_without_branches ?? 0} with none
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Period signups</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{s?.new_in_period ?? 0}</p>
                <p className="mt-1 text-sm text-slate-300">
                  {data?.filters.from} → {data?.filters.to}
                </p>
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Active" value={String(s?.active ?? 0)} hint="Paying / live garages" tone="ok" />
            <Kpi label="On trial" value={String(s?.trial ?? 0)} hint="Conversion pipeline" />
            <Kpi
              label="At risk"
              value={String((s?.past_due ?? 0) + (s?.suspended ?? 0))}
              hint={`${s?.past_due ?? 0} past due · ${s?.suspended ?? 0} suspended`}
              tone="warn"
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
                <h2 className="font-display text-lg font-semibold">Garage signups by month</h2>
                <p className="mt-0.5 text-sm text-ink-muted">New tenants provisioned in the selected range</p>
              </div>
              {(data?.trend || []).every((t) => t.signups === 0) ? (
                <p className="py-8 text-center text-sm text-ink-muted">No signups in this window.</p>
              ) : (
                <div className="flex h-44 items-end gap-1.5 sm:gap-2">
                  {(data?.trend || []).map((t) => (
                    <div key={t.period} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                      <span className="text-[9px] font-semibold tabular-nums text-ink-muted sm:text-[10px]">
                        {t.signups > 0 ? t.signups : ''}
                      </span>
                      <div
                        className="w-full rounded-t-md bg-brand/80 transition hover:bg-brand"
                        style={{
                          height: `${Math.max((t.signups / trendMax) * 100, t.signups > 0 ? 6 : 2)}%`,
                        }}
                        title={`${t.label}: ${t.signups} signups`}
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
                <p className="mt-0.5 text-sm text-ink-muted">Current garage distribution across plans</p>
              </div>
              {(data?.by_plan || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-muted">No plan occupancy.</p>
              ) : (
                <ul className="space-y-3">
                  {(data?.by_plan || []).map((p) => (
                    <li key={p.code}>
                      <div className="mb-1 flex justify-between gap-2 text-sm">
                        <span className="font-semibold">{p.name}</span>
                        <span className="tabular-nums font-semibold">{p.garages} garages</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface">
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${Math.max((p.garages / planMax) * 100, p.garages > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        {p.active} active · {p.trial} trial · {p.branches} branches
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
              <p className="mt-0.5 mb-4 text-sm text-ink-muted">Current occupancy states</p>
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
                  <p className="text-sm text-ink-muted">Next 14 days</p>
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
                <h2 className="font-display text-lg font-semibold">Garage roster</h2>
                <p className="text-sm text-ink-muted">
                  {meta.total} garage{meta.total === 1 ? '' : 's'} · export includes the full filtered set
                </p>
              </div>
              <Link to="/platform/tenants" className="text-sm font-semibold text-brand hover:underline">
                Open directory
              </Link>
            </div>
            {lines.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-ink-muted">No garages match the current filters.</p>
            ) : (
              <>
                <Table headers={['Garage', 'Plan', 'Status', 'Branches', 'Timezone', 'Created', 'Trial ends']}>
                  {pageRows.map((t) => (
                    <tr key={t.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          className="text-left font-semibold hover:text-brand hover:underline"
                          onClick={() => setSelectedTenantUuid(t.uuid)}
                        >
                          {t.legal_name}
                        </button>
                        <p className="font-mono text-[11px] text-ink-muted">{t.slug}</p>
                      </td>
                      <td className="px-3 py-3 text-sm">{t.plan || '—'}</td>
                      <td className="px-3 py-3">
                        <Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-sm font-semibold">{t.branches_count}</td>
                      <td className="px-3 py-3 text-sm text-ink-muted">{t.timezone || '—'}</td>
                      <td className="px-3 py-3 text-sm text-ink-muted">
                        {t.created_at ? when(t.created_at) : '—'}
                      </td>
                      <td className="px-3 py-3 text-sm text-ink-muted">
                        {t.trial_ends_at ? when(t.trial_ends_at) : '—'}
                      </td>
                    </tr>
                  ))}
                </Table>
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
