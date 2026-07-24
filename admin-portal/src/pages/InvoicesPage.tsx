import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Invoice, PageMeta } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PaginationBar,
  Panel,
  Select,
  SuccessBanner,
  Table,
  statusTone,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { money, statusLabel } from '../lib/format'
import { collectErrors, hasErrors, mapApiFieldErrors, positiveNumber, required, type FieldErrors } from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'
import { printGarageInvoice } from '../lib/printGarageInvoice'

type GarageProfile = {
  legal_name: string
  trade_name?: string | null
  tax_id?: string | null
  currency_code?: string
}

export function InvoicesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canCollect = hasPermission('payments.collect')
  const canView = hasPermission('invoices.post', 'payments.collect')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<Invoice[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    posted: 0,
    partially_paid: 0,
    paid: 0,
    open_value: 0,
    paid_total: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [payFor, setPayFor] = useState<Invoice | null>(null)
  const [viewing, setViewing] = useState<Invoice | null>(null)
  const [form, setForm] = useState({ amount: '', method: 'cash', reference_no: '' })
  const [issuer, setIssuer] = useState<GarageProfile | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const settings = await apiRef.current.get<{
          profile: GarageProfile
        }>('/staff/settings')
        setIssuer(settings.profile)
      } catch {
        /* optional for print */
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Invoice[]>('/staff/invoices', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(dateFrom ? { date_from: dateFrom } : {}),
          ...(dateTo ? { date_to: dateTo } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          posted: res.meta.summary?.posted ?? 0,
          partially_paid: res.meta.summary?.partially_paid ?? 0,
          paid: res.meta.summary?.paid ?? 0,
          open_value: Number(res.meta.summary?.open_value ?? 0),
          paid_total: Number(res.meta.summary?.paid_total ?? 0),
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load invoices')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, dateFrom, dateTo, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, dateFrom, dateTo])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, dateFrom, dateTo])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function validate() {
    return collectErrors({
      amount: [
        required(form.amount, 'Amount'),
        positiveNumber(form.amount, 'Amount'),
        form.amount !== '' && Number(form.amount) <= 0 ? 'Amount must be greater than 0.' : null,
      ],
    })
  }

  async function pay(e: FormEvent) {
    e.preventDefault()
    if (!payFor || !canCollect) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      await api.post(`/staff/invoices/${payFor.uuid}/payments`, {
        amount: Number(form.amount),
        method: form.method,
        reference_no: form.reference_no || null,
      })
      setPayFor(null)
      setForm({ amount: '', method: 'cash', reference_no: '' })
      setFieldErrors({})
      setSuccess(`Payment recorded on ${payFor.invoice_number}.`)
      await load(page)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Payment failed')
    } finally {
      setBusy(false)
    }
  }

  async function openView(inv: Invoice) {
    setBusy(true)
    try {
      const full = await api.get<Invoice>(`/staff/invoices/${inv.uuid}`)
      setViewing(full)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load invoice')
    } finally {
      setBusy(false)
    }
  }

  async function handlePrint(inv: Invoice) {
    setBusy(true)
    try {
      const full = await api.get<Invoice>(`/staff/invoices/${inv.uuid}`)
      printGarageInvoice({
        ...full,
        currency: issuer?.currency_code || 'INR',
        issuer: issuer
          ? {
              legal_name: issuer.legal_name,
              trade_name: issuer.trade_name,
              tax_id: issuer.tax_id,
              currency_code: issuer.currency_code,
            }
          : null,
      })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to prepare print')
    } finally {
      setBusy(false)
    }
  }

  if (!canView) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need invoices.post or payments.collect to view invoices." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Finance</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Accounts receivable</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Invoices
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Posted invoices and collections — track balances due, record payments, and print customer invoices from
              completed job cards.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/work-orders" className="font-medium text-brand hover:underline">
                Work orders
              </Link>
              {' · '}
              <Link to="/estimates" className="font-medium text-brand hover:underline">
                Estimates
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Invoices" value={String(summary.total)} hint="All posted docs" />
        <Kpi label="Unpaid" value={String(summary.posted)} hint="Awaiting payment" tone="warn" />
        <Kpi label="Partial" value={String(summary.partially_paid)} hint="Part paid" />
        <Kpi label="Paid" value={String(summary.paid)} hint="Fully settled" tone="ok" />
        <Kpi label="Amount due" value={money(summary.open_value)} hint="Outstanding AR" tone="warn" />
        <Kpi label="Collected" value={money(summary.paid_total)} hint="All-time paid" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="due">Open (due &gt; 0)</option>
              <option value="posted">Posted / unpaid</option>
              <option value="partially_paid">Partially paid</option>
              <option value="paid">Paid</option>
              <option value="void">Void</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">From</label>
            <Input className="w-40" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">To</label>
            <Input className="w-40" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Invoice #, customer, WO…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setDateFrom('')
              setDateTo('')
              setQDraft('')
              setQ('')
            }}
          >
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Invoice register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} invoice${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          <p className="text-xs text-ink-muted">Create invoices from a ready work order detail page.</p>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No invoices yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Post an invoice from a work order that has passed QA and is Ready.
            </p>
            <Link to="/work-orders" className="mt-4 inline-block text-sm font-semibold text-brand hover:underline">
              Open work orders
            </Link>
          </div>
        ) : (
          <>
            <Table headers={['Number', 'Customer', 'Job / vehicle', 'Date', 'Total', 'Due', 'Status', '']}>
              {rows.map((inv) => (
                <tr key={inv.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5 font-semibold">{inv.invoice_number}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{inv.customer?.display_name || '—'}</p>
                    <p className="text-xs text-ink-muted">{inv.customer?.phone || '—'}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm text-ink-muted">
                    <p>{inv.work_order?.wo_number || '—'}</p>
                    <p>{inv.vehicle?.plate_no || ''}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">{inv.invoice_date || '—'}</td>
                  <td className="px-3 py-2.5 font-medium">{money(inv.total)}</td>
                  <td className="px-3 py-2.5">{money(inv.amount_due)}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={statusTone(inv.status)}>{statusLabel(inv.status)}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button
                        className="!px-2 !py-1 text-xs"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void openView(inv)}
                      >
                        View
                      </Button>
                      <Button
                        className="!px-2 !py-1 text-xs"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void handlePrint(inv)}
                      >
                        Print
                      </Button>
                      {canCollect && Number(inv.amount_due) > 0 ? (
                        <Button
                          className="!px-2 !py-1 text-xs"
                          onClick={() => {
                            setPayFor(inv)
                            setFieldErrors({})
                            setError(null)
                            setForm({
                              amount: String(inv.amount_due),
                              method: 'cash',
                              reference_no: '',
                            })
                          }}
                        >
                          Collect
                        </Button>
                      ) : null}
                    </div>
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
            />
          </>
        )}
      </Panel>

      <Modal
        open={!!payFor}
        title={`Collect · ${payFor?.invoice_number || ''}`}
        onClose={() => {
          setPayFor(null)
          setFieldErrors({})
        }}
      >
        <form className="space-y-3" onSubmit={pay} noValidate>
          <p className="text-sm text-ink-muted">
            Due: <strong>{money(payFor?.amount_due ?? 0)}</strong>
            {payFor?.customer?.display_name ? ` · ${payFor.customer.display_name}` : ''}
          </p>
          <Field label="Amount" required error={fieldErrors.amount}>
            <Input
              type="number"
              step="0.01"
              invalid={Boolean(fieldErrors.amount)}
              value={form.amount}
              onChange={(e) => {
                setForm({ ...form, amount: e.target.value })
                setFieldErrors((f) => ({ ...f, amount: '' }))
              }}
            />
          </Field>
          <Field label="Method" error={fieldErrors.method}>
            <Select
              invalid={Boolean(fieldErrors.method)}
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value })}
            >
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="upi">UPI</option>
              <option value="bank">Bank transfer</option>
            </Select>
          </Field>
          <Field label="Reference" error={fieldErrors.reference_no}>
            <Input
              invalid={Boolean(fieldErrors.reference_no)}
              value={form.reference_no}
              onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setPayFor(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Recording…' : 'Record payment'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        title={viewing ? `Invoice · ${viewing.invoice_number}` : 'Invoice'}
        onClose={() => setViewing(null)}
        wide
      >
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(viewing.status)}>{statusLabel(viewing.status)}</Badge>
              <span className="text-sm text-ink-muted">{viewing.invoice_date}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Customer</p>
                <p className="font-semibold">{viewing.customer?.display_name || '—'}</p>
                <p className="text-sm text-ink-muted">{viewing.customer?.phone || viewing.customer?.email}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Job / vehicle</p>
                <p className="font-semibold">{viewing.work_order?.wo_number || '—'}</p>
                <p className="text-sm text-ink-muted">{viewing.vehicle?.plate_no || '—'}</p>
              </div>
            </div>
            <Table headers={['Type', 'Description', 'Qty', 'Price', 'Tax', 'Total']}>
              {(viewing.lines || []).map((l, i) => (
                <tr key={i} className="border-b border-line/70">
                  <td className="px-3 py-2 text-sm capitalize">{l.line_type}</td>
                  <td className="px-3 py-2 text-sm">{l.description}</td>
                  <td className="px-3 py-2 text-sm">{l.qty}</td>
                  <td className="px-3 py-2 text-sm">{money(l.unit_price)}</td>
                  <td className="px-3 py-2 text-sm">{money(l.tax_amount)}</td>
                  <td className="px-3 py-2 text-sm font-medium">{money(l.line_total)}</td>
                </tr>
              ))}
            </Table>
            <div className="flex justify-end">
              <div className="w-56 space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Subtotal</span>
                  <span>{money(viewing.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Tax</span>
                  <span>{money(viewing.tax_amount)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Total</span>
                  <span>{money(viewing.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Paid</span>
                  <span>{money(viewing.amount_paid)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Due</span>
                  <span>{money(viewing.amount_due)}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => void handlePrint(viewing)}>
                Print invoice
              </Button>
              {canCollect && Number(viewing.amount_due) > 0 ? (
                <Button
                  type="button"
                  onClick={() => {
                    setPayFor(viewing)
                    setForm({
                      amount: String(viewing.amount_due),
                      method: 'cash',
                      reference_no: '',
                    })
                    setViewing(null)
                  }}
                >
                  Collect payment
                </Button>
              ) : null}
              <Button type="button" variant="ghost" onClick={() => setViewing(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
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
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${ring}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
