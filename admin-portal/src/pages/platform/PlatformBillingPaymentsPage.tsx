import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import type { PageMeta } from '../../api/types'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PaginationBar,
  Panel,
  Select,
  SuccessBanner,
  Table,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import {
  collectErrors,
  hasErrors,
  mapApiFieldErrors,
  positiveNumber,
  required,
  type FieldErrors,
} from '../../lib/form'
import { money, statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE } from '../../lib/pagination'
import { printSubscriptionReceipt } from '../../lib/printSubscriptionReceipt'

type OpenInvoice = {
  uuid: string
  invoice_number: string
  amount_due: number
  currency: string
  due_date?: string | null
  garage?: { uuid: string; slug: string; legal_name: string } | null
}

type PaymentRow = {
  uuid: string
  receipt_number: string
  amount: number
  currency: string
  method: string
  reference_no?: string | null
  status: string
  paid_at?: string | null
  received_by?: string | null
  notes?: string | null
  refunded_at?: string | null
  invoice?: {
    uuid: string
    invoice_number: string
    plan_name?: string | null
    period_start?: string | null
    period_end?: string | null
    total?: number
    status?: string
  } | null
  garage?: {
    uuid: string
    slug: string
    legal_name: string
    trade_name?: string | null
    tax_id?: string | null
  } | null
  issuer?: {
    name?: string
    legal_name?: string
    tagline?: string
    support_email?: string
  } | null
}

type PaymentsPayload = {
  summary: {
    total: number
    completed: number
    pending: number
    refunded: number
    collected: number
    collected_this_month: number
    refunded_amount: number
  }
  methods: string[]
  open_invoices: OpenInvoice[]
  payments: PaymentRow[]
  generated_at?: string
}

const STATUSES = ['completed', 'pending', 'refunded', 'failed'] as const

function paymentTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'completed') return 'ok'
  if (status === 'pending') return 'warn'
  if (status === 'refunded' || status === 'failed') return 'danger'
  return 'neutral'
}

function methodLabel(m: string) {
  return statusLabel(m)
}

export function PlatformBillingPaymentsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, setSelectedTenantUuid, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<PaymentsPayload['summary'] | null>(null)
  const [methods, setMethods] = useState<string[]>([])
  const [openInvoices, setOpenInvoices] = useState<OpenInvoice[]>([])
  const [rows, setRows] = useState<PaymentRow[]>([])
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [methodFilter, setMethodFilter] = useState('')
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const [recordOpen, setRecordOpen] = useState(false)
  const [form, setForm] = useState({
    invoice_uuid: '',
    amount: '',
    method: 'bank_transfer',
    reference_no: '',
    received_by: '',
    notes: '',
  })

  const [viewing, setViewing] = useState<PaymentRow | null>(null)
  const [pendingRefund, setPendingRefund] = useState<PaymentRow | null>(null)

  const load = useCallback(
    async (pageNum = page, search = q) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<PaymentsPayload>('/platform/billing/payments', {
          ...tenantQueryRef.current,
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(methodFilter ? { method: methodFilter } : {}),
          ...(search.trim() ? { q: search.trim() } : {}),
        })
        const payload = res.data
        setSummary(payload.summary)
        setMethods(payload.methods || [])
        setOpenInvoices(payload.open_invoices || [])
        setRows(Array.isArray(payload.payments) ? payload.payments : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setGeneratedAt(payload.generated_at || null)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load payments')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, methodFilter, q],
  )

  useEffect(() => {
    void load(page, q)
  }, [page, selectedTenantUuid, statusFilter, methodFilter])

  useEffect(() => {
    setPage(1)
  }, [selectedTenantUuid, statusFilter, methodFilter])

  useEffect(() => {
    const t = window.setTimeout(() => {
      setPage(1)
      void load(1, q)
    }, 350)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const scoped = Boolean(selectedTenant)
  const currency = selectedTenant?.currency_code || rows[0]?.currency || 'INR'

  const filteredOpenInvoices = useMemo(() => {
    if (!selectedTenantUuid) return openInvoices
    return openInvoices.filter((inv) => inv.garage?.uuid === selectedTenantUuid)
  }, [openInvoices, selectedTenantUuid])

  const subtitle = useMemo(() => {
    if (scoped && selectedTenant) {
      return `Subscription payment receipts for ${selectedTenant.legal_name}. Record collections against open invoices and print receipts.`
    }
    return 'Record and track SaaS subscription payments across garages — collections, refunds, and printable receipts.'
  }, [scoped, selectedTenant])

  function openRecord() {
    const first = filteredOpenInvoices[0]
    setForm({
      invoice_uuid: first?.uuid || '',
      amount: first ? String(first.amount_due) : '',
      method: methods[0] || 'bank_transfer',
      reference_no: '',
      received_by: '',
      notes: '',
    })
    setFieldErrors({})
    setRecordOpen(true)
  }

  function onInvoiceChange(uuid: string) {
    const inv = filteredOpenInvoices.find((i) => i.uuid === uuid)
    setForm((f) => ({
      ...f,
      invoice_uuid: uuid,
      amount: inv ? String(inv.amount_due) : f.amount,
    }))
  }

  async function submitRecord(e: FormEvent) {
    e.preventDefault()
    const errs = collectErrors({
      invoice_uuid: [required(form.invoice_uuid, 'Invoice')],
      amount: [required(form.amount, 'Amount'), positiveNumber(form.amount, 'Amount')],
      method: [required(form.method, 'Method')],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return

    setBusy(true)
    try {
      const created = await api.post<PaymentRow>('/platform/billing/payments', {
        invoice_uuid: form.invoice_uuid,
        amount: Number(form.amount),
        method: form.method,
        reference_no: form.reference_no || undefined,
        received_by: form.received_by || undefined,
        notes: form.notes || undefined,
        status: 'completed',
      })
      setSuccess(`Payment ${created.receipt_number} recorded.`)
      setRecordOpen(false)
      await load(1, q)
      setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err))
        setError(err.message)
      } else {
        setError('Failed to record payment')
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmRefund() {
    if (!pendingRefund) return
    setBusy(true)
    try {
      await api.post(`/platform/billing/payments/${pendingRefund.uuid}/refund`, {})
      setSuccess(`${pendingRefund.receipt_number} refunded.`)
      setPendingRefund(null)
      if (viewing?.uuid === pendingRefund.uuid) setViewing(null)
      await load(page, q)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Refund failed')
    } finally {
      setBusy(false)
    }
  }

  async function openPrint(row: PaymentRow) {
    try {
      const fresh = await api.get<PaymentRow>(`/platform/billing/payments/${row.uuid}`)
      printSubscriptionReceipt(fresh)
    } catch {
      printSubscriptionReceipt(row)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Billing</p>
              {scoped ? (
                <Badge tone="brand">{selectedTenant?.slug}</Badge>
              ) : (
                <Badge tone="neutral">All garages</Badge>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Payments
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/billing/invoices"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Invoices
            </Link>
            <Link
              to="/platform/revenue"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Revenue
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page, q)}>
              Refresh
            </Button>
            <Button type="button" onClick={openRecord} disabled={filteredOpenInvoices.length === 0}>
              Record payment
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Collected this month"
          value={money(summary?.collected_this_month ?? 0, currency)}
          hint="Completed payments"
          tone="ok"
        />
        <StatCard
          label="Total collected"
          value={money(summary?.collected ?? 0, currency)}
          hint={`${summary?.completed ?? 0} completed`}
          tone="brand"
        />
        <StatCard
          label="Refunded"
          value={money(summary?.refunded_amount ?? 0, currency)}
          hint={`${summary?.refunded ?? 0} refund(s)`}
          tone="danger"
        />
        <StatCard
          label="Receipts"
          value={String(summary?.total ?? 0)}
          hint={`${summary?.pending ?? 0} pending`}
        />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Payment register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} receipt${meta.total === 1 ? '' : 's'}`}
              {filteredOpenInvoices.length > 0
                ? ` · ${filteredOpenInvoices.length} open invoice${filteredOpenInvoices.length === 1 ? '' : 's'}`
                : ''}
            </p>
          </div>
          <Input
            className="w-full sm:w-52"
            placeholder="Search receipt, garage, ref…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select
            className="w-full sm:w-36"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </Select>
          <Select
            className="w-full sm:w-40"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
          >
            <option value="">All methods</option>
            {(methods.length ? methods : ['bank_transfer', 'upi', 'card', 'cash', 'cheque', 'other']).map((m) => (
              <option key={m} value={m}>
                {methodLabel(m)}
              </option>
            ))}
          </Select>
          {scoped ? (
            <Button type="button" variant="ghost" onClick={() => setSelectedTenantUuid(null)}>
              Clear garage filter
            </Button>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No payments yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Record a payment against an open subscription invoice to create a receipt.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button type="button" onClick={openRecord} disabled={filteredOpenInvoices.length === 0}>
                Record payment
              </Button>
              <Link
                to="/platform/billing/invoices"
                className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                View invoices
              </Link>
            </div>
          </div>
        ) : (
          <>
            <Table headers={['Receipt', 'Garage', 'Invoice', 'Method', 'Amount', 'Status', 'Actions']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3">
                    <p className="font-semibold tabular-nums text-ink">{row.receipt_number}</p>
                    <p className="text-xs text-ink-muted">{when(row.paid_at)}</p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-medium text-ink">{row.garage?.legal_name || '—'}</p>
                    <p className="text-xs text-ink-muted">{row.garage?.slug}</p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-medium">{row.invoice?.invoice_number || '—'}</p>
                    <p className="text-xs text-ink-muted">{row.invoice?.plan_name || ''}</p>
                  </td>
                  <td className="px-3 py-3">
                    <p>{methodLabel(row.method)}</p>
                    {row.reference_no ? (
                      <p className="font-mono text-[11px] text-ink-muted">{row.reference_no}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 font-semibold tabular-nums">{money(row.amount, row.currency)}</td>
                  <td className="px-3 py-3">
                    <Badge tone={paymentTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => setViewing(row)}
                      >
                        View
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => void openPrint(row)}
                      >
                        Print receipt
                      </Button>
                      {row.status === 'completed' ? (
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => setPendingRefund(row)}
                        >
                          Refund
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
              disabled={loading}
            />
          </>
        )}
      </Panel>

      <Modal open={recordOpen} onClose={() => setRecordOpen(false)} title="Record payment">
        <form className="space-y-4" onSubmit={submitRecord}>
          <p className="text-sm text-ink-muted">
            Apply a collection against an open subscription invoice and generate a printable receipt.
          </p>
          {filteredOpenInvoices.length === 0 ? (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              No open invoices available. Issue an invoice first.
            </p>
          ) : (
            <Field label="Invoice" error={fieldErrors.invoice_uuid}>
              <Select value={form.invoice_uuid} onChange={(e) => onInvoiceChange(e.target.value)}>
                <option value="">Select invoice…</option>
                {filteredOpenInvoices.map((inv) => (
                  <option key={inv.uuid} value={inv.uuid}>
                    {inv.invoice_number} — {inv.garage?.legal_name} · due {money(inv.amount_due, inv.currency)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount" error={fieldErrors.amount}>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </Field>
            <Field label="Method" error={fieldErrors.method}>
              <Select value={form.method} onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}>
                {(methods.length ? methods : ['bank_transfer', 'upi', 'card', 'cash', 'cheque', 'other']).map(
                  (m) => (
                    <option key={m} value={m}>
                      {methodLabel(m)}
                    </option>
                  ),
                )}
              </Select>
            </Field>
          </div>
          <Field label="Reference no." error={fieldErrors.reference_no}>
            <Input
              value={form.reference_no}
              onChange={(e) => setForm((f) => ({ ...f, reference_no: e.target.value }))}
              placeholder="UTR / txn ID / cheque no."
            />
          </Field>
          <Field label="Received by" error={fieldErrors.received_by}>
            <Input
              value={form.received_by}
              onChange={(e) => setForm((f) => ({ ...f, received_by: e.target.value }))}
              placeholder="Optional"
            />
          </Field>
          <Field label="Notes" error={fieldErrors.notes}>
            <Input
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional note"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setRecordOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || filteredOpenInvoices.length === 0}>
              Record &amp; receipt
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.receipt_number : 'Receipt'}
      >
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={paymentTone(viewing.status)}>{statusLabel(viewing.status)}</Badge>
              <span className="text-sm text-ink-muted">{viewing.garage?.legal_name}</span>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Amount</dt>
                <dd className="mt-0.5 font-display text-lg font-semibold tabular-nums">
                  {money(viewing.amount, viewing.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Paid on</dt>
                <dd className="mt-0.5">{when(viewing.paid_at)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Method</dt>
                <dd className="mt-0.5">
                  {methodLabel(viewing.method)}
                  {viewing.reference_no ? (
                    <span className="block font-mono text-xs text-ink-muted">{viewing.reference_no}</span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Invoice</dt>
                <dd className="mt-0.5">{viewing.invoice?.invoice_number || '—'}</dd>
              </div>
            </dl>
            {viewing.notes ? <p className="text-sm text-ink-muted">Notes: {viewing.notes}</p> : null}
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Button type="button" variant="ghost" onClick={() => void openPrint(viewing)}>
                Print receipt
              </Button>
              {viewing.status === 'completed' ? (
                <Button type="button" variant="ghost" onClick={() => setPendingRefund(viewing)}>
                  Refund
                </Button>
              ) : null}
              <Button type="button" onClick={() => setViewing(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingRefund)}
        title="Refund payment?"
        message={
          pendingRefund
            ? `Mark ${pendingRefund.receipt_number} (${money(pendingRefund.amount, pendingRefund.currency)}) as refunded and restore the balance on the linked invoice.`
            : ''
        }
        confirmLabel="Refund"
        busy={busy}
        onConfirm={() => void confirmRefund()}
        onClose={() => setPendingRefund(null)}
      />
    </div>
  )
}

function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string
  value: string
  hint: string
  tone?: 'ok' | 'warn' | 'danger' | 'brand'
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
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
