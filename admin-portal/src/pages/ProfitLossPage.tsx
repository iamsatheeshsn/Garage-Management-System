import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, downloadCsv } from '../api/client'
import type { ProfitLossReport } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  ErrorBanner,
  Input,
  Panel,
  SuccessBanner,
  Table,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { exportProfitLossPdf, exportRowsAsExcel } from '../lib/export'
import { money, statusLabel, when } from '../lib/format'

const EXPENSE_LABELS: Record<string, string> = {
  rent: 'Rent',
  utilities: 'Utilities',
  salaries: 'Salaries',
  fuel: 'Fuel',
  maintenance: 'Maintenance',
  office: 'Office supplies',
  marketing: 'Marketing',
  travel: 'Travel',
  insurance: 'Insurance',
  other: 'Other',
}

function defaultRange() {
  const to = new Date()
  const from = new Date(to.getFullYear(), to.getMonth(), 1)
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  }
}

function categoryLabel(code: string) {
  return EXPENSE_LABELS[code] || statusLabel(code)
}

function signedMoney(n: number) {
  if (n < 0) return `(${money(Math.abs(n))})`
  return money(n)
}

export function ProfitLossPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { token, tenant, branchId, hasPermission } = useAuth()
  const canView = hasPermission('reports.view')
  const { success, setSuccess } = useSuccessMessage()

  const range0 = useMemo(() => defaultRange(), [])
  const [from, setFrom] = useState(range0.from)
  const [to, setTo] = useState(range0.to)
  const [data, setData] = useState<ProfitLossReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!canView) return
    setLoading(true)
    try {
      const report = await apiRef.current.get<ProfitLossReport>('/staff/reports/pnl', { from, to })
      setData(report)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load profit & loss')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [canView, from, to])

  useEffect(() => {
    void load()
  }, [load, branchId])

  function setPreset(days: number | 'mtd' | 'ytd') {
    const end = new Date()
    let start = new Date()
    if (days === 'mtd') {
      start = new Date(end.getFullYear(), end.getMonth(), 1)
    } else if (days === 'ytd') {
      start = new Date(end.getFullYear(), 0, 1)
    } else {
      start.setDate(end.getDate() - (days - 1))
    }
    setFrom(start.toISOString().slice(0, 10))
    setTo(end.toISOString().slice(0, 10))
  }

  function exportExcel() {
    if (!data) {
      setError('Load the report before exporting.')
      return
    }
    const rows: (string | number)[][] = [
      ['Profit & Loss'],
      ['From', data.period.from],
      ['To', data.period.to],
      [],
      ['Line', 'Amount'],
      ...data.lines.map((l) => [l.label, l.amount]),
      [],
      ['Expenses by category', 'Count', 'Total'],
      ...data.expenses_by_category.map((c) => [categoryLabel(c.category), c.count, c.total]),
      [],
      ['Month', 'Net sales', 'Expenses', 'Net profit'],
      ...data.trend.map((t) => [t.period, t.net_sales, t.expenses, t.net_profit]),
      [],
      ['KPI', 'Value'],
      ['Invoices', data.summary.invoice_count],
      ['Expenses', data.summary.expense_count],
      ['Margin %', data.summary.margin_percent ?? ''],
      ['Prior net profit', data.summary.previous_net_profit],
      ['Change vs prior', data.summary.net_profit_change],
    ]
    exportRowsAsExcel(`gms-pnl-${data.period.from}-${data.period.to}.csv`, ['Field', 'Value', 'Extra'], rows)
    setSuccess('Excel export downloaded.')
  }

  function exportPdf() {
    if (!data) {
      setError('Load the report before exporting.')
      return
    }
    exportProfitLossPdf({
      title: 'Profit & Loss',
      subtitle: tenant ? `Tenant ${tenant}` : 'Garage financial statement',
      periodLabel: `${data.period.from} → ${data.period.to}`,
      lines: data.lines.map((l) => ({
        label: l.label,
        amount: signedMoney(l.amount),
        emphasize: l.emphasize,
        memo: l.memo,
      })),
      categories: data.expenses_by_category.map((c) => ({
        category: categoryLabel(c.category),
        count: String(c.count),
        total: money(c.total),
      })),
      kpis: [
        { label: 'Invoices in period', value: String(data.summary.invoice_count) },
        { label: 'Expenses recorded', value: String(data.summary.expense_count) },
        {
          label: 'Gross margin',
          value:
            data.summary.margin_percent != null ? `${data.summary.margin_percent}%` : '—',
        },
        { label: 'Collections (paid)', value: money(data.summary.amount_paid) },
        { label: 'Outstanding due', value: money(data.summary.amount_due) },
        {
          label: `Prior period (${data.period.previous_from} → ${data.period.previous_to})`,
          value: money(data.summary.previous_net_profit),
        },
        { label: 'Change vs prior', value: signedMoney(data.summary.net_profit_change) },
      ],
    })
    setSuccess('PDF export opened for printing.')
  }

  async function exportServerCsv() {
    if (!canView) return
    setBusy(true)
    try {
      await downloadCsv('/staff/reports/export/pnl', {
        token,
        tenant,
        branchId,
        query: { from, to },
      })
      setSuccess('Server CSV downloaded.')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Export failed')
    } finally {
      setBusy(false)
    }
  }

  if (!canView) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need reports.view permission to open Profit & Loss." />
      </div>
    )
  }

  const s = data?.summary
  const profitPositive = (s?.net_profit ?? 0) >= 0
  const trendMax = Math.max(
    1,
    ...(data?.trend.flatMap((t) => [Math.abs(t.net_sales), Math.abs(t.expenses), Math.abs(t.net_profit)]) || [
      1,
    ]),
  )

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Reports</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Financial</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Profit &amp; Loss
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Garage operating P&amp;L for the selected period — net sales from posted invoices minus recorded
              operating expenses, with category breakdown, monthly trend, and prior-period comparison.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/reports?tab=sales" className="font-medium text-brand hover:underline">
                Sales report
              </Link>
              {' · '}
              <Link to="/finance/expenses" className="font-medium text-brand hover:underline">
                Expenses
              </Link>
              {' · '}
              <Link to="/invoices" className="font-medium text-brand hover:underline">
                Invoices
              </Link>
            </p>
            {data?.generated_at ? (
              <p className="mt-2 text-xs text-ink-muted">Generated {when(data.generated_at)}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load()}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Button type="button" variant="ghost" disabled={!data || busy} onClick={() => void exportServerCsv()}>
              Server CSV
            </Button>
            <Button type="button" variant="secondary" disabled={!data || busy} onClick={exportExcel}>
              Export Excel
            </Button>
            <Button type="button" disabled={!data || busy} onClick={exportPdf}>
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
            <Input className="w-40" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">To</label>
            <Input className="w-40" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button type="button" onClick={() => void load()} disabled={loading}>
            Apply range
          </Button>
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" variant="ghost" className="!px-2.5 !py-1.5 text-xs" onClick={() => setPreset(7)}>
              7 days
            </Button>
            <Button type="button" variant="ghost" className="!px-2.5 !py-1.5 text-xs" onClick={() => setPreset(30)}>
              30 days
            </Button>
            <Button type="button" variant="ghost" className="!px-2.5 !py-1.5 text-xs" onClick={() => setPreset('mtd')}>
              Month to date
            </Button>
            <Button type="button" variant="ghost" className="!px-2.5 !py-1.5 text-xs" onClick={() => setPreset('ytd')}>
              Year to date
            </Button>
          </div>
        </div>
      </Panel>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Net sales" value={money(s?.net_sales ?? 0)} hint="Subtotal − discounts" tone="ok" />
        <Kpi label="Expenses" value={money(s?.expenses ?? 0)} hint="Recorded operating costs" tone="warn" />
        <Kpi
          label="Net profit"
          value={money(s?.net_profit ?? 0)}
          hint={profitPositive ? 'Profit' : 'Loss'}
          tone={profitPositive ? 'ok' : 'warn'}
        />
        <Kpi
          label="Margin"
          value={s?.margin_percent != null ? `${s.margin_percent}%` : '—'}
          hint="Net profit ÷ net sales"
        />
        <Kpi label="Collected" value={money(s?.amount_paid ?? 0)} hint="Invoice payments" />
        <Kpi
          label="Vs prior period"
          value={signedMoney(s?.net_profit_change ?? 0)}
          hint={`${data?.period.previous_from || '—'} → ${data?.period.previous_to || '—'}`}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel className="lg:col-span-3 !p-0 overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-lg font-semibold">Statement</h2>
            <p className="text-sm text-ink-muted">
              {loading
                ? 'Loading…'
                : data
                  ? `${data.period.from} → ${data.period.to}`
                  : 'No data'}
            </p>
          </div>
          {data ? (
            <table className="w-full text-sm">
              <tbody>
                {data.lines.map((line, idx) => (
                  <tr
                    key={`${line.label}-${idx}`}
                    className={`border-b border-line/70 ${
                      line.emphasize ? 'bg-surface/80 font-semibold' : ''
                    } ${line.memo ? 'text-ink-muted italic' : ''}`}
                  >
                    <td className="px-5 py-3">{line.label}</td>
                    <td className="px-5 py-3 text-right font-medium tabular-nums">
                      {signedMoney(line.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : !loading ? (
            <div className="px-5 py-12 text-center text-sm text-ink-muted">No statement for this range.</div>
          ) : null}
        </Panel>

        <Panel className="lg:col-span-2 !p-0 overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-lg font-semibold">Expenses by category</h2>
            <p className="text-sm text-ink-muted">
              {s ? `${s.expense_count} recorded entr${s.expense_count === 1 ? 'y' : 'ies'}` : '—'}
            </p>
          </div>
          {data && data.expenses_by_category.length > 0 ? (
            <Table headers={['Category', 'Count', 'Total']}>
              {data.expenses_by_category.map((c) => (
                <tr key={c.category} className="border-b border-line/70">
                  <td className="px-3 py-2.5 font-medium">{categoryLabel(c.category)}</td>
                  <td className="px-3 py-2.5 text-sm">{c.count}</td>
                  <td className="px-3 py-2.5 text-right font-medium">{money(c.total)}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <div className="px-5 py-12 text-center text-sm text-ink-muted">
              No recorded expenses in this period.
            </div>
          )}
        </Panel>
      </div>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-semibold">Monthly trend</h2>
          <p className="text-sm text-ink-muted">Net sales, expenses, and profit by calendar month in range.</p>
        </div>
        {data && data.trend.length > 0 ? (
          <div className="space-y-4 p-5">
            <div className="space-y-3">
              {data.trend.map((t) => (
                <div key={t.period}>
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold">{t.period}</span>
                    <span className="text-ink-muted">
                      Sales {money(t.net_sales)} · Exp {money(t.expenses)} ·{' '}
                      <span className={t.net_profit >= 0 ? 'text-ok' : 'text-warn'}>
                        {money(t.net_profit)}
                      </span>
                    </span>
                  </div>
                  <div className="flex h-2 overflow-hidden rounded-full bg-surface">
                    <div
                      className="bg-emerald-500/80"
                      style={{ width: `${(Math.abs(t.net_sales) / trendMax) * 100}%` }}
                      title="Net sales"
                    />
                    <div
                      className="bg-amber-400/90"
                      style={{ width: `${(Math.abs(t.expenses) / trendMax) * 100}%` }}
                      title="Expenses"
                    />
                  </div>
                </div>
              ))}
            </div>
            <Table headers={['Month', 'Invoices', 'Expenses', 'Net sales', 'OpEx', 'Net profit']}>
              {data.trend.map((t) => (
                <tr key={`row-${t.period}`} className="border-b border-line/70">
                  <td className="px-3 py-2.5 font-medium">{t.period}</td>
                  <td className="px-3 py-2.5 text-sm">{t.invoice_count}</td>
                  <td className="px-3 py-2.5 text-sm">{t.expense_count}</td>
                  <td className="px-3 py-2.5 text-right">{money(t.net_sales)}</td>
                  <td className="px-3 py-2.5 text-right">{money(t.expenses)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">{money(t.net_profit)}</td>
                </tr>
              ))}
            </Table>
          </div>
        ) : (
          <div className="px-5 py-12 text-center text-sm text-ink-muted">
            {loading ? 'Loading…' : 'No monthly activity in this range.'}
          </div>
        )}
      </Panel>
    </div>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: string
  hint: string
  tone?: 'neutral' | 'ok' | 'warn'
}) {
  const ring =
    tone === 'ok'
      ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white'
      : tone === 'warn'
        ? 'border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white'
        : 'border-line bg-panel'

  return (
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${ring}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
