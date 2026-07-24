import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Invoice } from '../api/types'
import { useTenantAuth } from '../auth/AuthContext'
import { Badge, Button, statusTone } from '../components/ui'
import { money, statusLabel, when } from '../lib/format'

type FilterKey = 'due' | 'paid' | 'all'

function isPaid(inv: Invoice) {
  return Number(inv.amount_due || 0) <= 0 || ['paid', 'settled'].includes(inv.status)
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })
  }
  return when(value)
}

export function InvoicesPage() {
  const { api, slug, tenant, user } = useTenantAuth()
  const base = `/${slug}`
  const brand = tenant?.trade_name || tenant?.legal_name || 'Garage'
  const currency = tenant?.currency_code || 'INR'
  const customerName = user?.customer?.display_name || user?.name || 'Customer'

  const [rows, setRows] = useState<Invoice[]>([])
  const [selected, setSelected] = useState<Invoice | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<FilterKey>('all')
  const [query, setQuery] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setSelected(null)
    api
      .get<Invoice[]>('/customer/invoices')
      .then(async (i) => {
        if (cancelled) return
        const list = Array.isArray(i) ? i : []
        setRows(list)
        setError(null)
        if (list[0]) {
          setLoadingDetail(true)
          try {
            const inv = await api.get<Invoice>(`/customer/invoices/${list[0].uuid}`)
            if (!cancelled) setSelected(inv)
          } catch (e) {
            if (!cancelled) {
              setError(e instanceof ApiError ? e.message : 'Failed to load invoice')
            }
          } finally {
            if (!cancelled) setLoadingDetail(false)
          }
        }
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof ApiError ? e.message : 'Failed to load invoices')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [api, reloadKey])

  async function openInvoice(uuid: string) {
    setLoadingDetail(true)
    setError(null)
    try {
      const inv = await api.get<Invoice>(`/customer/invoices/${uuid}`)
      setSelected(inv)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load invoice')
    } finally {
      setLoadingDetail(false)
    }
  }

  const dueTotal = useMemo(
    () => rows.reduce((sum, inv) => sum + Number(inv.amount_due || 0), 0),
    [rows],
  )
  const paidCount = useMemo(() => rows.filter(isPaid).length, [rows])
  const dueCount = rows.length - paidCount

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((inv) => {
      if (filter === 'due' && isPaid(inv)) return false
      if (filter === 'paid' && !isPaid(inv)) return false
      if (!q) return true
      const hay = [inv.invoice_number, inv.status, inv.vehicle?.plate_no, inv.invoice_date]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [rows, filter, query])

  function printInvoice() {
    if (!selected) return
    window.print()
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Invoices</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-muted">
            Posted invoices for your account at {brand}
            {!loading ? ` · ${rows.length} shown` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={printInvoice} disabled={!selected || loadingDetail}>
            Print invoice
          </Button>
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            className="inline-flex items-center justify-center rounded-xl border border-line bg-white/85 px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-white disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 backdrop-blur-sm">
          <p className="text-sm text-danger">{error}</p>
          <Button type="button" variant="ghost" className="border-red-200 bg-white/80" onClick={reload} disabled={loading}>
            Retry
          </Button>
        </div>
      ) : null}

      <section className="no-print grid gap-3 sm:grid-cols-3">
        <SummaryCard label="Amount due" value={loading ? '—' : money(dueTotal, currency)} hint="Outstanding balance" accent={dueTotal > 0 ? 'warn' : undefined} />
        <SummaryCard label="Open invoices" value={loading ? '—' : String(dueCount)} hint="Balance remaining" />
        <SummaryCard label="Paid / settled" value={loading ? '—' : String(paidCount)} hint="Fully paid" accent="ok" />
      </section>

      {!loading && rows.length > 0 ? (
        <div className="no-print flex flex-col gap-3 rounded-2xl border border-line/80 bg-panel/80 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Invoice filters">
            {(
              [
                { key: 'all', label: `All (${rows.length})` },
                { key: 'due', label: `Due (${dueCount})` },
                { key: 'paid', label: `Paid (${paidCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  filter === tab.key
                    ? 'bg-forest text-white'
                    : 'text-ink-muted hover:bg-white/85 hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="sm:w-72">
            <label className="sr-only" htmlFor="invoice-search">
              Search invoices
            </label>
            <input
              id="invoice-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search invoice, plate, status…"
              className="w-full rounded-xl border border-line bg-white/90 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
            />
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="no-print grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="h-80 animate-pulse rounded-2xl border border-line/70 bg-panel/60" />
          <div className="h-80 animate-pulse rounded-2xl border border-line/70 bg-panel/60" />
        </div>
      ) : rows.length === 0 ? (
        <div className="no-print rounded-2xl border border-dashed border-line/90 bg-panel/80 px-6 py-14 text-center backdrop-blur-md">
          <p className="font-display text-xl font-semibold text-ink">No invoices yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Posted invoices appear here after the garage completes and bills your service.
          </p>
          <Link to={`${base}/jobs`} className="mt-4 inline-flex text-sm font-semibold text-brand hover:underline">
            Check job status
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="no-print space-y-3">
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-line/80 bg-panel/80 px-6 py-12 text-center backdrop-blur-md">
                <p className="font-display text-lg font-semibold text-ink">No matches</p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    setFilter('all')
                  }}
                  className="mt-3 text-sm font-semibold text-brand hover:underline"
                >
                  Show all invoices
                </button>
              </div>
            ) : (
              filtered.map((inv) => {
                const active = selected?.uuid === inv.uuid
                return (
                  <button
                    key={inv.uuid}
                    type="button"
                    onClick={() => openInvoice(inv.uuid)}
                    className={`w-full rounded-2xl border px-4 py-4 text-left transition backdrop-blur-md ${
                      active
                        ? 'border-brand/50 bg-white/90 shadow-sm'
                        : 'border-line/80 bg-panel/80 hover:border-brand/35 hover:bg-panel/95'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{inv.invoice_number}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {formatDate(inv.invoice_date)}
                          {inv.vehicle?.plate_no ? ` · ${inv.vehicle.plate_no}` : ''}
                        </p>
                      </div>
                      <Badge tone={statusTone(inv.status)}>{statusLabel(inv.status)}</Badge>
                    </div>
                    <div className="mt-3 flex items-end justify-between gap-2">
                      <p className="text-xs text-ink-muted">
                        {Number(inv.amount_due) > 0 ? `Due ${money(inv.amount_due, currency)}` : 'Settled'}
                      </p>
                      <p className="font-display text-lg font-bold tabular-nums text-ink">
                        {money(inv.total, currency)}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>

          <div className="rounded-2xl border border-line/80 bg-panel/90 p-5 shadow-[0_1px_2px_rgba(18,26,31,0.04)] backdrop-blur-md md:p-6 print:border-0 print:bg-white print:p-0 print:shadow-none">
            {loadingDetail && !selected ? (
              <p className="text-sm text-ink-muted">Loading invoice…</p>
            ) : !selected ? (
              <div className="py-16 text-center">
                <p className="font-display text-lg font-semibold text-ink">Select an invoice</p>
                <p className="mt-1 text-sm text-ink-muted">Choose a row to review line items and print.</p>
              </div>
            ) : (
              <div className="invoice-print-sheet">
                <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line/70 pb-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-ink">{selected.invoice_number}</h2>
                    <p className="text-sm text-ink-muted">
                      {Number(selected.amount_due) > 0
                        ? `Balance due ${money(selected.amount_due, currency)}`
                        : 'Fully paid'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={statusTone(selected.status)}>{statusLabel(selected.status)}</Badge>
                    <Button type="button" variant="secondary" onClick={printInvoice}>
                      Print
                    </Button>
                  </div>
                </div>

                <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted">Tax invoice</p>
                    <h2 className="mt-1 font-display text-2xl font-semibold text-ink">{brand}</h2>
                    {selected.branch ? (
                      <p className="mt-1 text-sm text-ink-muted">
                        {[selected.branch.name, selected.branch.city, selected.branch.phone].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-bold text-ink">{selected.invoice_number}</p>
                    <p className="mt-1 text-sm text-ink-muted">Date {formatDate(selected.invoice_date)}</p>
                    <p className="text-sm text-ink-muted">Due {formatDate(selected.due_date)}</p>
                  </div>
                </header>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-surface/60 px-4 py-3 print:bg-transparent print:px-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Bill to</p>
                    <p className="mt-1 font-semibold text-ink">{customerName}</p>
                    <p className="text-sm text-ink-muted">{user?.email}</p>
                  </div>
                  <div className="rounded-xl bg-surface/60 px-4 py-3 print:bg-transparent print:px-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Service</p>
                    <p className="mt-1 font-semibold text-ink">
                      {selected.vehicle?.plate_no || 'Vehicle'}
                      {selected.work_order ? ` · ${selected.work_order.wo_number}` : ''}
                    </p>
                    <p className="text-sm capitalize text-ink-muted">Status: {statusLabel(selected.status)}</p>
                  </div>
                </div>

                <div className="mt-6 overflow-hidden rounded-xl border border-line print:rounded-none">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-surface/80 text-xs uppercase tracking-wide text-ink-muted print:bg-slate-100">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Description</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Qty</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Rate</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selected.lines || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-6 text-center text-ink-muted">
                            No line items on this invoice.
                          </td>
                        </tr>
                      ) : (
                        (selected.lines || []).map((line, i) => (
                          <tr key={i} className="border-t border-line">
                            <td className="px-3 py-2.5 text-ink">{line.description}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">{Number(line.qty)}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">
                              {money(line.unit_price, currency)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">
                              {money(line.line_total, currency)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-5 ml-auto w-full max-w-xs space-y-2 text-sm">
                  <Row label="Subtotal" value={money(selected.subtotal ?? selected.total, currency)} />
                  {Number(selected.discount_amount || 0) > 0 ? (
                    <Row label="Discount" value={`− ${money(selected.discount_amount, currency)}`} />
                  ) : null}
                  <Row label="Tax" value={money(selected.tax_amount || 0, currency)} />
                  <Row label="Total" value={money(selected.total, currency)} strong />
                  <Row label="Paid" value={money(selected.amount_paid, currency)} />
                  <Row label="Amount due" value={money(selected.amount_due, currency)} strong accent={Number(selected.amount_due) > 0} />
                </div>

                {selected.notes ? (
                  <p className="mt-6 rounded-xl border border-line bg-surface/50 px-4 py-3 text-sm text-ink print:border-0 print:bg-transparent print:px-0">
                    <span className="font-semibold">Notes: </span>
                    {selected.notes}
                  </p>
                ) : null}

                <p className="mt-6 text-xs leading-relaxed text-ink-muted">
                  Online payment is not enabled in this portal. Please settle any balance at the garage counter.
                  Thank you for choosing {brand}.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Row({
  label,
  value,
  strong,
  accent,
}: {
  label: string
  value: string
  strong?: boolean
  accent?: boolean
}) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? 'border-t border-line pt-2' : ''}`}>
      <span className="text-ink-muted">{label}</span>
      <span className={`tabular-nums ${strong ? 'font-display text-base font-bold text-ink' : 'font-semibold text-ink'} ${accent ? 'text-warn' : ''}`}>
        {value}
      </span>
    </div>
  )
}

function SummaryCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string
  value: string
  hint: string
  accent?: 'ok' | 'warn'
}) {
  return (
    <div
      className={`rounded-2xl border border-line/80 bg-panel/80 px-4 py-4 backdrop-blur-md ${
        accent === 'ok' ? 'border-l-4 border-l-emerald-600' : accent === 'warn' ? 'border-l-4 border-l-amber-500' : ''
      }`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
