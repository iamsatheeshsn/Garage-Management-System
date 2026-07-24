import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Appointment, DashboardReport, WorkOrder } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Panel,
  statusTone,
  Table,
} from '../components/ui'
import { money, statusLabel, when } from '../lib/format'

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-slate-400',
  checked_in: 'bg-accent',
  inspection: 'bg-steel',
  estimate_pending: 'bg-amber-500',
  awaiting_approval: 'bg-warn',
  approved: 'bg-emerald-500',
  parts_pending: 'bg-orange-500',
  in_progress: 'bg-brand',
  on_hold: 'bg-rose-400',
  qc: 'bg-teal-600',
  ready: 'bg-emerald-600',
}

export function DashboardPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const {
    hasPermission,
    canAccessAllBranches,
    branchId,
    staffUser,
    tenant,
    isTenantOwner,
  } = useAuth()
  const canViewReports = hasPermission('reports.view')

  const [data, setData] = useState<DashboardReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [opsWos, setOpsWos] = useState<WorkOrder[]>([])
  const [opsAppts, setOpsAppts] = useState<Appointment[]>([])

  const loadReports = useCallback(async (soft = false) => {
    if (!canViewReports) return
    if (soft) setRefreshing(true)
    else setLoading(true)
    try {
      const d = await apiRef.current.get<DashboardReport>('/staff/reports/dashboard')
      setData(d)
      setError(null)
    } catch (e) {
      setData(null)
      setError(e instanceof ApiError ? e.message : 'Failed to load dashboard')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [canViewReports])

  const loadOps = useCallback(async () => {
    if (canViewReports) return
    setLoading(true)
    try {
      const tasks: Promise<void>[] = []
      if (hasPermission('work_orders.manage')) {
        tasks.push(
          apiRef.current
            .getPage<WorkOrder[]>('/staff/work-orders', { page: 1, per_page: 8 })
            .then((res) => setOpsWos(Array.isArray(res.data) ? res.data : []))
            .catch(() => setOpsWos([])),
        )
      }
      if (hasPermission('appointments.manage')) {
        tasks.push(
          apiRef.current
            .getPage<Appointment[]>('/staff/appointments', { page: 1, per_page: 8 })
            .then((res) => setOpsAppts(Array.isArray(res.data) ? res.data : []))
            .catch(() => setOpsAppts([])),
        )
      }
      await Promise.all(tasks)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load dashboard')
    } finally {
      setLoading(false)
    }
  }, [canViewReports, hasPermission])

  useEffect(() => {
    if (canViewReports) void loadReports()
    else void loadOps()
  }, [canViewReports, branchId, loadReports, loadOps])

  useEffect(() => {
    if (!canViewReports) return
    const id = window.setInterval(() => void loadReports(true), 90_000)
    return () => window.clearInterval(id)
  }, [canViewReports, loadReports])

  const roleLabel = isTenantOwner
    ? 'Garage Owner'
    : staffUser?.roles?.[0]?.name || 'Staff'
  const scopeLabel =
    canAccessAllBranches && !branchId
      ? 'All branches'
      : branchId
        ? 'Branch scoped'
        : 'Your workspace'

  const subtitle = canViewReports
    ? canAccessAllBranches && !branchId
      ? 'Live garage KPIs across every branch — jobs, schedule, cash, and stock alerts.'
      : 'Live branch KPIs — open jobs, today’s appointments, collections, and inventory alerts.'
    : 'Your day-to-day workspace — jump into jobs, schedule, and floor board for the garage.'

  const statusBars = useMemo(() => {
    const entries = Object.entries(data?.jobs_by_status || {}).sort((a, b) => b[1] - a[1])
    const max = Math.max(1, ...entries.map(([, n]) => n))
    return { entries, max }
  }, [data?.jobs_by_status])

  const agingMax = useMemo(() => {
    const b = data?.aging_buckets
    if (!b) return 1
    return Math.max(1, b['0_2'], b['3_7'], b['8_14'], b['15_plus'])
  }, [data?.aging_buckets])

  const quickLinks = useMemo(() => {
    const links: { to: string; title: string; desc: string; show: boolean }[] = [
      { to: '/garage-workflow', title: 'Floor board', desc: 'Live service progress', show: hasPermission('work_orders.manage') },
      { to: '/work-orders', title: 'Work orders', desc: 'Job cards & status', show: hasPermission('work_orders.manage') },
      { to: '/appointments', title: 'Appointments', desc: 'Today’s schedule', show: hasPermission('appointments.manage') },
      { to: '/customers', title: 'Customers', desc: 'CRM directory', show: hasPermission('customers.read') },
      { to: '/invoices', title: 'Invoices', desc: 'Billing & dues', show: hasPermission('invoices.post', 'payments.collect') },
      { to: '/parts', title: 'Parts', desc: 'Spare inventory', show: hasPermission('inventory.manage', 'inventory.issue') },
      { to: '/reports', title: 'Reports', desc: 'Sales & aging', show: hasPermission('reports.view') },
      { to: '/settings/garage', title: 'Garage profile', desc: 'Business settings', show: hasPermission('tenants.settings') },
    ]
    return links.filter((l) => l.show).slice(0, 6)
  }, [hasPermission])

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Operations</p>
              <Badge tone="neutral">{scopeLabel}</Badge>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Dashboard
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            <p className="mt-2 text-xs text-ink-muted">
              {staffUser?.name ? `Signed in as ${staffUser.name}` : 'Signed in'} · {roleLabel}
              {data?.as_of ? ` · Updated ${when(data.as_of)}` : null}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasPermission('work_orders.manage') ? (
              <Link
                to="/garage-workflow"
                className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                Floor board
              </Link>
            ) : null}
            {canViewReports ? (
              <Link
                to="/reports"
                className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                Full reports
              </Link>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              disabled={loading || refreshing}
              onClick={() => void (canViewReports ? loadReports() : loadOps())}
            >
              {refreshing || loading ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />

      {canViewReports ? (
        <ReportsDashboard
          data={data}
          loading={loading}
          statusBars={statusBars}
          agingMax={agingMax}
          quickLinks={quickLinks}
        />
      ) : (
        <OpsDashboard
          loading={loading}
          workOrders={opsWos}
          appointments={opsAppts}
          quickLinks={quickLinks}
          canWo={hasPermission('work_orders.manage')}
          canAppt={hasPermission('appointments.manage')}
        />
      )}
    </div>
  )
}

function ReportsDashboard({
  data,
  loading,
  statusBars,
  agingMax,
  quickLinks,
}: {
  data: DashboardReport | null
  loading: boolean
  statusBars: { entries: [string, number][]; max: number }
  agingMax: number
  quickLinks: { to: string; title: string; desc: string }[]
}) {
  const kpis = data?.kpis

  return (
    <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Open jobs"
          value={loading && !data ? '—' : String(kpis?.open_jobs ?? 0)}
          hint={`${kpis?.overdue_jobs ?? 0} overdue vs promise`}
          tone={(kpis?.overdue_jobs ?? 0) > 0 ? 'danger' : 'brand'}
        />
        <Kpi
          label="Appointments today"
          value={loading && !data ? '—' : String(kpis?.appointments_today ?? 0)}
          hint="Excluding cancelled"
          tone="ok"
        />
        <Kpi
          label="Revenue today"
          value={loading && !data ? '—' : money(kpis?.revenue_today ?? 0)}
          hint={`MTD ${money(kpis?.revenue_mtd ?? 0)}`}
          tone="ok"
        />
        <Kpi
          label="Receivables"
          value={loading && !data ? '—' : money(kpis?.receivables ?? 0)}
          hint={`Invoiced today ${money(kpis?.invoiced_today ?? 0)}`}
          tone="warn"
        />
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Invoiced today"
          value={loading && !data ? '—' : money(kpis?.invoiced_today ?? 0)}
          hint="Posted invoices"
        />
        <Kpi
          label="Revenue MTD"
          value={loading && !data ? '—' : money(kpis?.revenue_mtd ?? 0)}
          hint="Collected this month"
          tone="brand"
        />
        <Kpi
          label="Overdue jobs"
          value={loading && !data ? '—' : String(kpis?.overdue_jobs ?? 0)}
          hint="Past promised time"
          tone={(kpis?.overdue_jobs ?? 0) > 0 ? 'danger' : 'neutral'}
        />
        <Kpi
          label="Low stock alerts"
          value={loading && !data ? '—' : String(kpis?.low_stock_alerts ?? 0)}
          hint="Below minimum"
          tone={(kpis?.low_stock_alerts ?? 0) > 0 ? 'warn' : 'neutral'}
        />
      </section>

      {quickLinks.length > 0 ? (
        <Panel>
          <h2 className="font-display text-lg font-semibold">Quick actions</h2>
          <p className="mt-0.5 text-sm text-ink-muted">Jump to the tools you use most</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {quickLinks.map((l) => (
              <Link
                key={l.to + l.title}
                to={l.to}
                className="rounded-xl border border-line bg-surface/50 px-4 py-3 transition hover:border-brand/40 hover:bg-white"
              >
                <p className="font-semibold text-ink">{l.title}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{l.desc}</p>
              </Link>
            ))}
          </div>
        </Panel>
      ) : null}

      <section className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Jobs by status</h2>
              <p className="mt-0.5 text-sm text-ink-muted">Open pipeline mix</p>
            </div>
            <Link to="/work-orders" className="text-sm font-semibold text-brand hover:underline">
              View jobs
            </Link>
          </div>
          {statusBars.entries.length === 0 ? (
            <EmptyState title="No open jobs" hint="New check-ins will appear here." />
          ) : (
            <ul className="space-y-3">
              {statusBars.entries.map(([status, count]) => (
                <li key={status}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                    <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>
                    <span className="tabular-nums text-ink-muted">{count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface">
                    <div
                      className={`h-full rounded-full ${STATUS_COLORS[status] || 'bg-brand'}`}
                      style={{ width: `${(count / statusBars.max) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Aging buckets</h2>
              <p className="mt-0.5 text-sm text-ink-muted">Days since check-in</p>
            </div>
            <Link to="/reports?tab=aging" className="text-sm font-semibold text-brand hover:underline">
              Details
            </Link>
          </div>
          {data?.aging_buckets ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  ['0_2', '0–2 days', 'ok'],
                  ['3_7', '3–7 days', 'brand'],
                  ['8_14', '8–14 days', 'warn'],
                  ['15_plus', '15+ days', 'danger'],
                ] as const
              ).map(([key, label, tone]) => {
                const value = data.aging_buckets[key]
                return (
                  <div key={key} className="rounded-xl border border-line bg-surface/50 px-3 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
                      <div
                        className={`h-full rounded-full ${
                          tone === 'ok'
                            ? 'bg-emerald-500'
                            : tone === 'warn'
                              ? 'bg-amber-500'
                              : tone === 'danger'
                                ? 'bg-rose-500'
                                : 'bg-brand'
                        }`}
                        style={{ width: `${(value / agingMax) * 100}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState title="No aging data" />
          )}
        </Panel>
      </section>

      {data?.branches && data.branches.length > 0 ? (
        <Panel className="!p-0 overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold">Branch rollup</h2>
              <p className="text-sm text-ink-muted">Today across locations</p>
            </div>
            <Link to="/reports" className="px-5 text-sm font-semibold text-brand hover:underline sm:px-0 sm:pr-5">
              Full reports
            </Link>
          </div>
          <Table headers={['Branch', 'Open jobs', 'Appts today', 'Revenue today']}>
            {data.branches.map((b) => (
              <tr key={b.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                <td className="px-3 py-3 text-sm">
                  <p className="font-semibold">{b.name}</p>
                  <p className="font-mono text-[11px] text-ink-muted">{b.code}</p>
                </td>
                <td className="px-3 py-3 tabular-nums text-sm">{b.open_jobs}</td>
                <td className="px-3 py-3 tabular-nums text-sm">{b.appointments_today}</td>
                <td className="px-3 py-3 tabular-nums text-sm font-semibold">{money(b.revenue_today)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-2">
        <ListPanel
          title="Work orders"
          subtitle="Recent open pipeline"
          to="/work-orders"
          linkLabel="View all"
          empty={!data?.recent_work_orders?.length}
          emptyTitle="No work orders yet"
        >
          {data?.recent_work_orders?.length ? (
            <Table headers={['WO', 'Customer', 'Status']}>
              {data.recent_work_orders.map((w) => (
                <tr key={w.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3">
                    <Link className="font-semibold text-brand hover:underline" to={`/work-orders/${w.uuid}`}>
                      {w.wo_number}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-sm">{w.customer || '—'}</td>
                  <td className="px-3 py-3">
                    <Badge tone={statusTone(w.status)}>{statusLabel(w.status)}</Badge>
                  </td>
                </tr>
              ))}
            </Table>
          ) : null}
        </ListPanel>

        <ListPanel
          title="Today’s appointments"
          subtitle="Scheduled for today"
          to="/appointments"
          linkLabel="Schedule"
          empty={!data?.todays_appointments?.length}
          emptyTitle="No appointments today"
        >
          {data?.todays_appointments?.length ? (
            <Table headers={['When', 'Customer', 'Status']}>
              {data.todays_appointments.map((a) => (
                <tr key={a.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm text-ink-muted whitespace-nowrap">
                    {a.scheduled_start ? when(a.scheduled_start) : '—'}
                  </td>
                  <td className="px-3 py-3 text-sm">{a.customer || '—'}</td>
                  <td className="px-3 py-3">
                    <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                  </td>
                </tr>
              ))}
            </Table>
          ) : null}
        </ListPanel>

        <ListPanel
          title="Low stock"
          subtitle="Parts at or below minimum"
          to="/reports?tab=inventory"
          linkLabel="Valuation"
          empty={!data?.low_stock?.length}
          emptyTitle="No low-stock alerts"
        >
          {data?.low_stock?.length ? (
            <Table headers={['SKU', 'Qty', 'Min']}>
              {data.low_stock.map((row) => (
                <tr
                  key={`${row.part_uuid}-${row.branch?.uuid || 'x'}`}
                  className="border-b border-line/70 last:border-0 hover:bg-surface/60"
                >
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{row.sku}</p>
                    <p className="text-[11px] text-ink-muted">{row.name}</p>
                  </td>
                  <td className="px-3 py-3 tabular-nums text-sm font-semibold text-amber-700">{row.qty_on_hand}</td>
                  <td className="px-3 py-3 tabular-nums text-sm text-ink-muted">{row.min_stock}</td>
                </tr>
              ))}
            </Table>
          ) : null}
        </ListPanel>

        <ListPanel
          title="Recent invoices"
          subtitle="Latest billing activity"
          to="/invoices"
          linkLabel="Invoices"
          empty={!data?.recent_invoices?.length}
          emptyTitle="No invoices yet"
        >
          {data?.recent_invoices?.length ? (
            <Table headers={['Number', 'Status', 'Total', 'Due']}>
              {data.recent_invoices.map((inv) => (
                <tr key={inv.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{inv.invoice_number}</p>
                    <p className="text-[11px] text-ink-muted">{inv.invoice_date || '—'}</p>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={statusTone(inv.status)}>{statusLabel(inv.status)}</Badge>
                  </td>
                  <td className="px-3 py-3 tabular-nums text-sm">{money(inv.total)}</td>
                  <td className="px-3 py-3 tabular-nums text-sm font-semibold">{money(inv.amount_due)}</td>
                </tr>
              ))}
            </Table>
          ) : null}
        </ListPanel>
      </section>
    </>
  )
}

function OpsDashboard({
  loading,
  workOrders,
  appointments,
  quickLinks,
  canWo,
  canAppt,
}: {
  loading: boolean
  workOrders: WorkOrder[]
  appointments: Appointment[]
  quickLinks: { to: string; title: string; desc: string }[]
  canWo: boolean
  canAppt: boolean
}) {
  return (
    <>
      <Panel className="border-l-4 border-l-brand">
        <h2 className="font-display text-lg font-semibold">Operational home</h2>
        <p className="mt-1 text-sm text-ink-muted">
          KPI reports are not enabled for your role. Use the shortcuts below for day-to-day garage work — ask an
          owner if you need full dashboard analytics.
        </p>
      </Panel>

      {quickLinks.length > 0 ? (
        <Panel>
          <h2 className="font-display text-lg font-semibold">Quick actions</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {quickLinks.map((l) => (
              <Link
                key={l.to + l.title}
                to={l.to}
                className="rounded-xl border border-line bg-surface/50 px-4 py-3 transition hover:border-brand/40 hover:bg-white"
              >
                <p className="font-semibold text-ink">{l.title}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{l.desc}</p>
              </Link>
            ))}
          </div>
        </Panel>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-2">
        {canWo ? (
          <ListPanel
            title="Recent work orders"
            subtitle={loading ? 'Loading…' : `${workOrders.length} shown`}
            to="/work-orders"
            linkLabel="View all"
            empty={!loading && workOrders.length === 0}
            emptyTitle="No work orders yet"
          >
            {workOrders.length > 0 ? (
              <Table headers={['WO', 'Status']}>
                {workOrders.map((w) => (
                  <tr key={w.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                    <td className="px-3 py-3">
                      <Link className="font-semibold text-brand hover:underline" to={`/work-orders/${w.uuid}`}>
                        {w.wo_number}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={statusTone(w.status)}>{statusLabel(w.status)}</Badge>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : null}
          </ListPanel>
        ) : null}

        {canAppt ? (
          <ListPanel
            title="Appointments"
            subtitle={loading ? 'Loading…' : `${appointments.length} shown`}
            to="/appointments"
            linkLabel="Schedule"
            empty={!loading && appointments.length === 0}
            emptyTitle="No appointments"
          >
            {appointments.length > 0 ? (
              <Table headers={['When', 'Status']}>
                {appointments.map((a) => (
                  <tr key={a.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                    <td className="px-3 py-3 text-sm text-ink-muted">
                      {a.scheduled_start ? when(a.scheduled_start) : '—'}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : null}
          </ListPanel>
        ) : null}
      </section>
    </>
  )
}

function ListPanel({
  title,
  subtitle,
  to,
  linkLabel,
  empty,
  emptyTitle,
  children,
}: {
  title: string
  subtitle: string
  to: string
  linkLabel: string
  empty: boolean
  emptyTitle: string
  children: ReactNode
}) {
  return (
    <Panel className="!p-0 overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <p className="text-sm text-ink-muted">{subtitle}</p>
        </div>
        <Link to={to} className="text-sm font-semibold text-brand hover:underline">
          {linkLabel}
        </Link>
      </div>
      {empty ? (
        <div className="px-5 py-10">
          <EmptyState title={emptyTitle} />
        </div>
      ) : (
        children
      )}
    </Panel>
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
  tone?: 'ok' | 'warn' | 'danger' | 'brand' | 'neutral'
}) {
  const bar =
    tone === 'ok'
      ? 'border-l-emerald-500'
      : tone === 'warn'
        ? 'border-l-amber-500'
        : tone === 'danger'
          ? 'border-l-rose-500'
          : tone === 'brand'
            ? 'border-l-brand'
            : 'border-l-line'
  return (
    <div
      className={`rounded-2xl border border-line border-l-4 ${bar} bg-panel px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink truncate" title={value}>
        {value}
      </p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
