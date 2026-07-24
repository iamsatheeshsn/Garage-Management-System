import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, PurchaseOrder, Supplier, SupplierPayment } from '../api/types'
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
  statusTone,
  SuccessBanner,
  Table,
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, positiveNumber, required, type FieldErrors } from '../lib/form'
import { money, statusLabel } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

const METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

function methodLabel(code?: string | null) {
  return METHODS.find((m) => m.value === code)?.label || code || '—'
}

export function SupplierPaymentsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant, branchId } = useAuth()
  const canWrite = hasPermission('payments.collect', 'inventory.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<SupplierPayment[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    posted: 0,
    voided: 0,
    paid_total: 0,
    paid_this_month: 0,
    suppliers_paid: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [methodFilter, setMethodFilter] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<SupplierPayment | null>(null)
  const [voidTarget, setVoidTarget] = useState<SupplierPayment | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [form, setForm] = useState({
    supplier_uuid: '',
    purchase_order_uuid: '',
    amount: '',
    method: 'bank_transfer',
    payment_date: new Date().toISOString().slice(0, 10),
    reference_no: '',
    notes: '',
  })

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const loadLookups = useCallback(async () => {
    try {
      const [supRes, poRes] = await Promise.all([
        apiRef.current.getPage<Supplier[]>('/staff/suppliers', { per_page: 100, status: 'active' }),
        apiRef.current.getPage<PurchaseOrder[]>('/staff/purchase-orders', { per_page: 50 }),
      ])
      setSuppliers(Array.isArray(supRes.data) ? supRes.data : [])
      setPurchaseOrders(Array.isArray(poRes.data) ? poRes.data : [])
    } catch {
      /* optional */
    }
  }, [])

  useEffect(() => {
    void loadLookups()
  }, [loadLookups])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<SupplierPayment[]>('/staff/supplier-payments', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(methodFilter ? { method: methodFilter } : {}),
          ...(supplierFilter ? { supplier_uuid: supplierFilter } : {}),
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          posted: res.meta.summary?.posted ?? 0,
          voided: res.meta.summary?.voided ?? 0,
          paid_total: Number(res.meta.summary?.paid_total ?? 0),
          paid_this_month: Number(res.meta.summary?.paid_this_month ?? 0),
          suppliers_paid: res.meta.summary?.suppliers_paid ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load supplier payments')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, methodFilter, supplierFilter, from, to, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, methodFilter, supplierFilter, from, to])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, methodFilter, supplierFilter, from, to])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const filteredPos = form.supplier_uuid
    ? purchaseOrders.filter((po) => !po.supplier || po.supplier.uuid === form.supplier_uuid)
    : purchaseOrders

  function openCreate() {
    setForm({
      supplier_uuid: '',
      purchase_order_uuid: '',
      amount: '',
      method: 'bank_transfer',
      payment_date: new Date().toISOString().slice(0, 10),
      reference_no: '',
      notes: '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      supplier_uuid: [required(form.supplier_uuid, 'Supplier')],
      amount: [
        required(form.amount, 'Amount'),
        positiveNumber(form.amount, 'Amount'),
        Number(form.amount) <= 0 ? 'Amount must be greater than zero.' : null,
      ],
      method: [required(form.method, 'Method')],
      payment_date: [required(form.payment_date, 'Payment date')],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canWrite) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    if (!branchId) {
      setError('Select a branch before recording a supplier payment.')
      return
    }
    setBusy(true)
    try {
      const created = await api.post<SupplierPayment>('/staff/supplier-payments', {
        supplier_uuid: form.supplier_uuid,
        purchase_order_uuid: form.purchase_order_uuid || null,
        amount: Number(form.amount),
        method: form.method,
        payment_date: form.payment_date,
        reference_no: form.reference_no.trim() || null,
        notes: form.notes.trim() || null,
      })
      setSuccess(`Payment ${created.payment_number} recorded.`)
      setOpen(false)
      await load(1)
      setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Failed to record payment')
    } finally {
      setBusy(false)
    }
  }

  async function openDetail(row: SupplierPayment) {
    try {
      const full = await api.get<SupplierPayment>(`/staff/supplier-payments/${row.uuid}`)
      setDetail(full)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load payment')
    }
  }

  async function confirmVoid() {
    if (!voidTarget || !canWrite) return
    setBusy(true)
    try {
      const updated = await api.post<SupplierPayment>(`/staff/supplier-payments/${voidTarget.uuid}/void`, {
        void_reason: voidReason.trim() || 'Voided by user',
      })
      setSuccess(`Payment ${updated.payment_number} voided.`)
      setVoidTarget(null)
      setVoidReason('')
      if (detail?.uuid === updated.uuid) setDetail(updated)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Void failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Purchasing</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">AP payments</Badge>
              {!branchId ? <Badge tone="warn">Select a branch</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Supplier payments
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Outgoing payments to vendors — record bank, UPI, cash, or cheque payouts against suppliers and purchase
              orders.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/suppliers" className="font-medium text-brand hover:underline">
                Suppliers
              </Link>
              {' · '}
              <Link to="/purchase/orders" className="font-medium text-brand hover:underline">
                Purchase orders
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canWrite ? (
              <Button type="button" onClick={openCreate}>
                Record payment
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Payments" value={String(summary.total)} hint="All records" />
        <Kpi label="Posted" value={String(summary.posted)} hint="Valid payouts" tone="ok" />
        <Kpi label="Voided" value={String(summary.voided)} hint="Cancelled entries" />
        <Kpi label="Paid total" value={money(summary.paid_total)} hint="Posted amount" tone="ok" />
        <Kpi label="This month" value={money(summary.paid_this_month)} hint="Posted in month" tone="warn" />
        <Kpi label="Vendors paid" value={String(summary.suppliers_paid)} hint="Distinct suppliers" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="posted">Posted</option>
              <option value="voided">Voided</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Method</label>
            <Select className="w-40" value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
              <option value="">All methods</option>
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Supplier</label>
            <Select className="w-48" value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)}>
              <option value="">All suppliers</option>
              {suppliers.map((s) => (
                <option key={s.uuid} value={s.uuid}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">From</label>
            <Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">To</label>
            <Input type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-48"
              placeholder="Payment #, ref, PO…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setMethodFilter('')
              setSupplierFilter('')
              setFrom('')
              setTo('')
              setQDraft('')
              setQ('')
            }}
          >
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-semibold">Payment register</h2>
          <p className="text-sm text-ink-muted">
            {loading ? 'Loading…' : `${meta.total} payment${meta.total === 1 ? '' : 's'}`}
          </p>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No supplier payments</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || statusFilter || methodFilter || supplierFilter || from || to
                ? 'Try adjusting filters.'
                : canWrite
                  ? 'Record the first payout to a vendor.'
                  : 'Ask accounts staff to record vendor payments.'}
            </p>
            {canWrite && !q && !statusFilter && !methodFilter && !supplierFilter && !from && !to ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                Record payment
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Payment #', 'Supplier', 'Date', 'Method', 'Amount', 'Status', '']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 font-mono text-xs font-semibold text-ink">{row.payment_number}</td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{row.supplier?.name || '—'}</p>
                    <p className="text-[11px] text-ink-muted">
                      {row.purchase_order ? `PO ${row.purchase_order.po_number}` : row.reference_no || '—'}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">{row.payment_date || '—'}</td>
                  <td className="px-3 py-3 text-sm text-ink-muted">{methodLabel(row.method)}</td>
                  <td className="px-3 py-3 text-sm font-semibold">{money(row.amount)}</td>
                  <td className="px-3 py-3">
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => void openDetail(row)}
                      >
                        View
                      </Button>
                      {canWrite && row.status === 'posted' ? (
                        <Button
                          type="button"
                          variant="danger"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => {
                            setVoidReason('')
                            setVoidTarget(row)
                          }}
                        >
                          Void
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

      <Modal
        open={open}
        title="Record supplier payment"
        onClose={() => {
          if (busy) return
          setOpen(false)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={(e) => void onSave(e)} noValidate>
          {!branchId ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Select a branch in the header before recording a payment.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Supplier" required error={fieldErrors.supplier_uuid}>
              <Select
                disabled={busy}
                invalid={Boolean(fieldErrors.supplier_uuid)}
                value={form.supplier_uuid}
                onChange={(e) =>
                  setForm({
                    ...form,
                    supplier_uuid: e.target.value,
                    purchase_order_uuid: '',
                  })
                }
              >
                <option value="">Select…</option>
                {suppliers.map((s) => (
                  <option key={s.uuid} value={s.uuid}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Linked PO">
              <Select
                disabled={busy}
                value={form.purchase_order_uuid}
                onChange={(e) => {
                  const po = purchaseOrders.find((p) => p.uuid === e.target.value)
                  setForm({
                    ...form,
                    purchase_order_uuid: e.target.value,
                    supplier_uuid: form.supplier_uuid || po?.supplier?.uuid || '',
                    amount: form.amount || (po ? String(po.total) : ''),
                  })
                }}
              >
                <option value="">None</option>
                {filteredPos.map((po) => (
                  <option key={po.uuid} value={po.uuid}>
                    {po.po_number} — {money(po.total)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Amount" required error={fieldErrors.amount}>
              <Input
                type="number"
                step="0.01"
                disabled={busy}
                invalid={Boolean(fieldErrors.amount)}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </Field>
            <Field label="Method" required error={fieldErrors.method}>
              <Select
                disabled={busy}
                invalid={Boolean(fieldErrors.method)}
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value })}
              >
                {METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Payment date" required error={fieldErrors.payment_date}>
              <Input
                type="date"
                disabled={busy}
                invalid={Boolean(fieldErrors.payment_date)}
                value={form.payment_date}
                onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
              />
            </Field>
            <Field label="Reference">
              <Input
                disabled={busy}
                value={form.reference_no}
                onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
                placeholder="UTR / cheque no."
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Notes">
                <TextArea
                  rows={3}
                  disabled={busy}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </Field>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !branchId}>
              {busy ? 'Saving…' : 'Record payment'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} title={detail ? detail.payment_number : 'Payment'} onClose={() => setDetail(null)}>
        {detail ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(detail.status)}>{statusLabel(detail.status)}</Badge>
              <span className="text-ink-muted">{methodLabel(detail.method)}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase text-ink-muted">Supplier</p>
                <p className="font-semibold">{detail.supplier?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-ink-muted">Amount</p>
                <p className="font-semibold">{money(detail.amount)}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-ink-muted">Date</p>
                <p className="font-medium">{detail.payment_date || '—'}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-ink-muted">Reference</p>
                <p className="font-medium">{detail.reference_no || '—'}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-ink-muted">Linked PO</p>
                <p className="font-medium">{detail.purchase_order?.po_number || '—'}</p>
              </div>
            </div>
            {detail.notes ? <p className="text-ink-muted">{detail.notes}</p> : null}
            {detail.status === 'voided' ? (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-danger">
                Voided{detail.void_reason ? `: ${detail.void_reason}` : ''}
              </p>
            ) : null}
            {canWrite && detail.status === 'posted' ? (
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => {
                    setDetail(null)
                    setVoidReason('')
                    setVoidTarget(detail)
                  }}
                >
                  Void payment
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(voidTarget)}
        title="Void supplier payment"
        onClose={() => {
          if (busy) return
          setVoidTarget(null)
        }}
      >
        {voidTarget ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              void confirmVoid()
            }}
          >
            <p className="text-sm text-ink-muted">
              Void <span className="font-semibold text-ink">{voidTarget.payment_number}</span> for{' '}
              <span className="font-semibold text-ink">{money(voidTarget.amount)}</span> to{' '}
              {voidTarget.supplier?.name || 'supplier'}? Posted totals will exclude this payment; the record is kept
              for audit.
            </p>
            <Field label="Void reason">
              <Input
                disabled={busy}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Optional reason"
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setVoidTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={busy}>
                {busy ? 'Voiding…' : 'Void payment'}
              </Button>
            </div>
          </form>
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
