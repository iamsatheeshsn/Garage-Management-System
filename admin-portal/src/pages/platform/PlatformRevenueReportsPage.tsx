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

type ReportLine = {
  uuid: string
  receipt_number: string
  paid_at?: string | null
  garage?: string | null
  slug?: string | null
  plan?: string | null
  plan_code?: string | null
  invoice_number?: string | null
  method: string
  status: string
  amount: number
  currency: string
  reference_no?: string | null
}

type ReportPayload = {
  filters: {
    from: string
    to: string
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
    collected: number
    refunded: number
    pending: number
    net_collected: number
    payment_count: number
    completed_count: number
    invoiced: number
    invoice_paid: number
    invoice_open: number
    invoice_count: number
    mrr: number
    arr: number
    arpu: number
    paying_garages: number
    pipeline_mrr: number
    at_risk_mrr: number
  }
  by_method: { method: string; count: number; amount: number }[]
  by_plan: { code: string; name: string; count: number; amount: number }[]
  trend: { period: string; label: string; collected: number; refunded: number; net: number; count: number }[]
  lines: ReportLine[]
  plans: { code: string; name: string }[]
  generated_at: string
}

function defaultFrom() {
  const d = new Date()
  d.setMonth(d.getMonth() - 5)
  d.setDate(1)
  return d.toISOString().slice(0, 10)
}

function defaultTo() {
  return new Date().toISOString().slice(0, 10)
}

function methodLabel(m: string) {
  return statusLabel(m)
}

export function PlatformRevenueReportsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery
  const { success, setSuccess } = useSuccessMessage()

  const [from, setFrom] = useState(defaultFrom)
  const [to, setTo] = useState(defaultTo)
  const [planCode, setPlanCode] = useState('')
  const [data, setData] = useState<ReportPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const d = await apiRef.current.get<ReportPayload>('/platform/reports/revenue', {
        from,
        to,
        ...(planCode ? { plan_code: planCode } : {}),
        ...tenantQueryRef.current,
      })
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load revenue report')
    } finally {
      setLoading(false)
    }
  }, [from, to, planCode])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  const currency = data?.currency || 'INR'
  const s = data?.summary
  const subtitle = selectedTenant
    ? `Subscription collections and recurring revenue for ${selectedTenant.legal_name} — filter by period and plan, then export PDF or Excel.`
    : 'Platform SaaS revenue report — collected payments, net cash, invoice activity, MRR snapshot, and plan mix for the selected period.'

  const exportHeaders = [
    'Receipt',
    'Paid at',
    'Garage',
    'Plan',
    'Invoice',
    'Method',
    'Status',
    'Amount',
    'Currency',
    'Reference',
  ]

  const exportRows = useMemo(
    () =>
      (data?.lines || []).map((r) => [
        r.receipt_number,
        r.paid_at ? when(r.paid_at) : '—',
        r.garage || r.slug || '—',
        r.plan || r.plan_code || '—',
        r.invoice_number || '—',
        methodLabel(r.method),
        statusLabel(r.status),
        r.amount,
        r.currency,
        r.reference_no || '—',
      ]),
    [data?.lines],
  )

  const summaryExportRows = useMemo(() => {
    if (!s) return [] as (string | number)[][]
    return [
      ['Period from', data?.filters.from || from],
      ['Period to', data?.filters.to || to],
      ['Collected', s.collected],
      ['Refunded', s.refunded],
      ['Net collected', s.net_collected],
      ['Pending', s.pending],
      ['Invoiced', s.invoiced],
      ['Invoice paid', s.invoice_paid],
      ['Invoice open', s.invoice_open],
      ['MRR (snapshot)', s.mrr],
      ['ARR (snapshot)', s.arr],
      ['ARPU', s.arpu],
      ['Paying garages', s.paying_garages],
      ['Pipeline MRR', s.pipeline_mrr],
      ['At-risk MRR', s.at_risk_mrr],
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
        `gms-revenue-report-${data.filters.from}-to-${data.filters.to}.csv`,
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
        ? `Revenue Report — ${selectedTenant.legal_name}`
        : 'Platform Revenue Report'
      // Combine summary + detail into one PDF via two sequential tables isn't supported —
      // export detail lines with period in title.
      exportRowsAsPdf(
        `${title} (${data.filters.from} → ${data.filters.to})`,
        exportHeaders,
        exportRows,
      )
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
      `gms-revenue-summary-${data.filters.from}-to-${data.filters.to}.csv`,
      ['Metric', 'Value'],
      summaryExportRows,
    )
    setSuccess('Summary Excel downloaded.')
  }

  const trendMax = useMemo(
    () => Math.max(1, ...(data?.trend.map((t) => t.collected) || [1])),
    [data?.trend],
  )

  const planMax = useMemo(
    () => Math.max(1, ...(data?.by_plan.map((p) => p.amount) || [1])),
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
              <Badge tone="neutral">{currency}</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Revenue Reports
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {data?.generated_at ? (
              <p className="mt-2 text-xs text-ink-muted">Generated {when(data.generated_at)}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/revenue"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Revenue dashboard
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
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">From</label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">To</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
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
              setPlanCode('')
            }}
          >
            Reset
          </Button>
        </div>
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
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Net collected</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">
                  {money(s?.net_collected, currency)}
                </p>
                <p className="mt-1 text-sm text-slate-300">
                  {s?.completed_count ?? 0} completed · {money(s?.refunded, currency)} refunded
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Gross collected</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{money(s?.collected, currency)}</p>
                <p className="mt-1 text-sm text-slate-300">
                  Period {data?.filters.from} → {data?.filters.to}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-orange-100">Live MRR</p>
                <p className="mt-2 font-display text-3xl font-bold tabular-nums">{money(s?.mrr, currency)}</p>
                <p className="mt-1 text-sm text-slate-300">
                  {s?.paying_garages ?? 0} paying · ARR {money(s?.arr, currency)}
                </p>
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Invoiced" value={money(s?.invoiced, currency)} hint={`${s?.invoice_count ?? 0} invoices`} />
            <Kpi label="Invoice paid" value={money(s?.invoice_paid, currency)} hint="Settled in period" tone="ok" />
            <Kpi label="Open invoices" value={money(s?.invoice_open, currency)} hint="Issued / overdue due" tone="warn" />
            <Kpi
              label="At-risk MRR"
              value={money(s?.at_risk_mrr, currency)}
              hint={`Pipeline ${money(s?.pipeline_mrr, currency)}`}
              tone="danger"
            />
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <Panel>
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold">Collections by month</h2>
                <p className="mt-0.5 text-sm text-ink-muted">Completed subscription payments in the selected range</p>
              </div>
              {(data?.trend || []).every((t) => t.collected === 0) ? (
                <p className="py-8 text-center text-sm text-ink-muted">No collections in this period.</p>
              ) : (
                <div className="flex h-44 items-end gap-1.5 sm:gap-2">
                  {(data?.trend || []).map((t) => (
                    <div key={t.period} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                      <span className="text-[9px] font-semibold tabular-nums text-ink-muted sm:text-[10px]">
                        {t.collected > 0 ? Math.round(t.collected) : ''}
                      </span>
                      <div
                        className="w-full rounded-t-md bg-emerald-500/80 transition hover:bg-emerald-500"
                        style={{
                          height: `${Math.max((t.collected / trendMax) * 100, t.collected > 0 ? 6 : 2)}%`,
                        }}
                        title={`${t.label}: ${money(t.collected, currency)} (${t.count} payments)`}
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
                <h2 className="font-display text-lg font-semibold">Collected by plan</h2>
                <p className="mt-0.5 text-sm text-ink-muted">Payment totals attributed to garage plan</p>
              </div>
              {(data?.by_plan || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-muted">No plan collections yet.</p>
              ) : (
                <ul className="space-y-3">
                  {(data?.by_plan || []).map((p) => (
                    <li key={p.code}>
                      <div className="mb-1 flex justify-between gap-2 text-sm">
                        <span className="font-semibold">{p.name}</span>
                        <span className="tabular-nums font-semibold">{money(p.amount, currency)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface">
                        <div
                          className="h-full bg-brand"
                          style={{ width: `${Math.max((p.amount / planMax) * 100, p.amount > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">{p.count} payment(s)</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <Panel className="lg:col-span-1">
              <h2 className="font-display text-lg font-semibold">By payment method</h2>
              <p className="mt-0.5 text-sm text-ink-muted mb-4">Completed collections only</p>
              {(data?.by_method || []).length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-muted">No method breakdown.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {(data?.by_method || []).map((m) => (
                    <li key={m.method} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div>
                        <p className="font-semibold">{methodLabel(m.method)}</p>
                        <p className="text-xs text-ink-muted">{m.count} txn</p>
                      </div>
                      <p className="font-semibold tabular-nums">{money(m.amount, currency)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel className="lg:col-span-2 !p-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-semibold">Payment detail</h2>
                  <p className="text-sm text-ink-muted">
                    {data?.lines.length ?? 0} row{(data?.lines.length ?? 0) === 1 ? '' : 's'} · export uses this table
                  </p>
                </div>
                <Link to="/platform/billing/payments" className="text-sm font-semibold text-brand hover:underline">
                  Manage payments
                </Link>
              </div>
              {(data?.lines || []).length === 0 ? (
                <p className="px-5 py-12 text-center text-sm text-ink-muted">
                  No payments in this period. Adjust dates or record collections on Billing → Payments.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table headers={['Receipt', 'Garage', 'Plan', 'Method', 'Status', 'Amount', 'Paid']}>
                    {(data?.lines || []).slice(0, 100).map((r) => (
                      <tr key={r.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                        <td className="px-3 py-3">
                          <p className="font-mono text-sm font-semibold">{r.receipt_number}</p>
                          {r.invoice_number ? (
                            <p className="text-[11px] text-ink-muted">{r.invoice_number}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 text-sm">
                          <p className="font-semibold">{r.garage || '—'}</p>
                          <p className="font-mono text-[11px] text-ink-muted">{r.slug}</p>
                        </td>
                        <td className="px-3 py-3 text-sm">{r.plan || '—'}</td>
                        <td className="px-3 py-3 text-sm">{methodLabel(r.method)}</td>
                        <td className="px-3 py-3">
                          <Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge>
                        </td>
                        <td className="px-3 py-3 font-semibold tabular-nums">
                          {money(r.amount, r.currency || currency)}
                        </td>
                        <td className="px-3 py-3 text-sm text-ink-muted">
                          {r.paid_at ? when(r.paid_at) : '—'}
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
          </section>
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
