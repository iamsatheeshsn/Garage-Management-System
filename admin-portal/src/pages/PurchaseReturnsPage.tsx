import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, Part, PurchaseOrder, PurchaseReturn, Supplier } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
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
  statusTone,
  SuccessBanner,
  Table,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, positiveNumber, required, type FieldErrors } from '../lib/form'
import { money, qty, statusLabel } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type LineForm = { part_uuid: string; qty: string; unit_cost: string }
type ReturnAction = 'submit' | 'approve' | 'post' | 'cancel'

const emptyLine = (): LineForm => ({ part_uuid: '', qty: '1', unit_cost: '0' })

const REASONS = [
  { value: 'damaged', label: 'Damaged / defective' },
  { value: 'excess', label: 'Excess stock' },
  { value: 'wrong_item', label: 'Wrong item' },
  { value: 'expired', label: 'Expired / near expiry' },
  { value: 'other', label: 'Other' },
]

const ACTIONS: Record<string, { next: ReturnAction[]; edit?: boolean }> = {
  draft: { next: ['submit', 'approve', 'cancel'], edit: true },
  submitted: { next: ['approve', 'cancel'], edit: true },
  approved: { next: ['post', 'cancel'] },
  posted: { next: [] },
  cancelled: { next: [] },
}

const ACTION_LABELS: Record<ReturnAction, string> = {
  submit: 'Submit',
  approve: 'Approve',
  post: 'Post to stock',
  cancel: 'Cancel',
}

export function PurchaseReturnsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant, branchId } = useAuth()
  const canManage = hasPermission('inventory.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<PurchaseReturn[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [parts, setParts] = useState<Part[]>([])
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    draft: 0,
    submitted: 0,
    approved: 0,
    posted: 0,
    cancelled: 0,
    open_value: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [reasonFilter, setReasonFilter] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PurchaseReturn | null>(null)
  const [detail, setDetail] = useState<PurchaseReturn | null>(null)
  const [pendingAction, setPendingAction] = useState<{ row: PurchaseReturn; action: ReturnAction } | null>(null)
  const [form, setForm] = useState({
    supplier_uuid: '',
    purchase_order_uuid: '',
    return_date: new Date().toISOString().slice(0, 10),
    reason_code: 'damaged',
    notes: '',
    tax_amount: '0',
    lines: [emptyLine()],
  })

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const loadLookups = useCallback(async () => {
    try {
      const [supRes, partRes, poRes] = await Promise.all([
        apiRef.current.getPage<Supplier[]>('/staff/suppliers', { per_page: 100, status: 'active' }),
        apiRef.current.getPage<Part[]>('/staff/parts', { per_page: 100, status: 'active' }),
        apiRef.current.getPage<PurchaseOrder[]>('/staff/purchase-orders', { per_page: 50 }),
      ])
      setSuppliers(Array.isArray(supRes.data) ? supRes.data : [])
      setParts(Array.isArray(partRes.data) ? partRes.data : [])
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
        const res = await apiRef.current.getPage<PurchaseReturn[]>('/staff/purchase-returns', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(reasonFilter ? { reason: reasonFilter } : {}),
          ...(supplierFilter ? { supplier_uuid: supplierFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          draft: res.meta.summary?.draft ?? 0,
          submitted: res.meta.summary?.submitted ?? 0,
          approved: res.meta.summary?.approved ?? 0,
          posted: res.meta.summary?.posted ?? 0,
          cancelled: res.meta.summary?.cancelled ?? 0,
          open_value: Number(res.meta.summary?.open_value ?? 0),
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load purchase returns')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, reasonFilter, supplierFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, reasonFilter, supplierFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, reasonFilter, supplierFilter])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const lineTotalPreview = useMemo(() => {
    const sub = form.lines.reduce((sum, l) => sum + (Number(l.qty) || 0) * (Number(l.unit_cost) || 0), 0)
    return sub + (Number(form.tax_amount) || 0)
  }, [form.lines, form.tax_amount])

  function openCreate() {
    setEditing(null)
    setForm({
      supplier_uuid: '',
      purchase_order_uuid: '',
      return_date: new Date().toISOString().slice(0, 10),
      reason_code: 'damaged',
      notes: '',
      tax_amount: '0',
      lines: [emptyLine()],
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(row: PurchaseReturn) {
    setEditing(row)
    setForm({
      supplier_uuid: row.supplier?.uuid || '',
      purchase_order_uuid: row.purchase_order?.uuid || '',
      return_date: row.return_date || '',
      reason_code: row.reason_code || 'other',
      notes: row.notes || '',
      tax_amount: String(row.tax_amount ?? '0'),
      lines:
        row.lines && row.lines.length
          ? row.lines.map((l) => ({
              part_uuid: l.part_uuid || '',
              qty: String(l.qty ?? '1'),
              unit_cost: String(l.unit_cost ?? '0'),
            }))
          : [emptyLine()],
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  async function openDetail(row: PurchaseReturn) {
    try {
      const full = await api.get<PurchaseReturn>(`/staff/purchase-returns/${row.uuid}`)
      setDetail(full)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load purchase return')
    }
  }

  function validate() {
    const errs = collectErrors({
      return_date: [required(form.return_date, 'Return date')],
      reason_code: [required(form.reason_code, 'Reason')],
      tax_amount: form.tax_amount ? [positiveNumber(form.tax_amount, 'Tax')] : [],
    })
    if (!form.lines.length) errs.lines = 'Add at least one line.'
    form.lines.forEach((l, i) => {
      if (!l.part_uuid) errs[`line_${i}_part`] = 'Part is required.'
      if (!l.qty || Number(l.qty) <= 0) errs[`line_${i}_qty`] = 'Qty must be greater than zero.'
      else {
        const qErr = positiveNumber(l.qty, 'Qty')
        if (qErr) errs[`line_${i}_qty`] = qErr
      }
      const cErr = positiveNumber(l.unit_cost, 'Unit cost')
      if (cErr) errs[`line_${i}_cost`] = cErr
    })
    return errs
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    if (!branchId) {
      setError('Select a branch before creating purchase returns.')
      return
    }
    setBusy(true)
    const payload = {
      supplier_uuid: form.supplier_uuid || null,
      purchase_order_uuid: form.purchase_order_uuid || null,
      return_date: form.return_date || null,
      reason_code: form.reason_code,
      notes: form.notes.trim() || null,
      tax_amount: Number(form.tax_amount) || 0,
      lines: form.lines.map((l) => ({
        part_uuid: l.part_uuid,
        qty: Number(l.qty),
        unit_cost: Number(l.unit_cost),
      })),
    }
    try {
      if (editing) {
        await api.put(`/staff/purchase-returns/${editing.uuid}`, payload)
        setSuccess(`Return ${editing.return_number} updated.`)
      } else {
        const created = await api.post<PurchaseReturn>('/staff/purchase-returns', payload)
        setSuccess(`Return ${created.return_number} created.`)
      }
      setOpen(false)
      setEditing(null)
      await load(editing ? page : 1)
      if (!editing) setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmAction() {
    if (!pendingAction || !canManage) return
    setBusy(true)
    try {
      const updated = await api.post<PurchaseReturn>(
        `/staff/purchase-returns/${pendingAction.row.uuid}/transition`,
        { action: pendingAction.action },
      )
      setSuccess(`Return ${updated.return_number} — ${ACTION_LABELS[pendingAction.action].toLowerCase()} done.`)
      setPendingAction(null)
      if (detail?.uuid === updated.uuid) setDetail(updated)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  function reasonLabel(code?: string | null) {
    return REASONS.find((r) => r.value === code)?.label || code || '—'
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Purchasing</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Supplier returns</Badge>
              {!branchId ? <Badge tone="warn">Select a branch</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Purchase returns
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Return defective or excess parts to suppliers — track reasons, approve, and post stock adjustments back
              out of branch inventory.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/purchase/orders" className="font-medium text-brand hover:underline">
                Purchase orders
              </Link>
              {' · '}
              <Link to="/stock" className="font-medium text-brand hover:underline">
                Stock balances
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canManage ? (
              <Button type="button" onClick={openCreate}>
                New return
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Total returns" value={String(summary.total)} hint="This branch" />
        <Kpi label="Draft" value={String(summary.draft)} hint="Being prepared" />
        <Kpi label="Submitted" value={String(summary.submitted)} hint="Awaiting approval" tone="warn" />
        <Kpi label="Approved" value={String(summary.approved)} hint="Ready to post" tone="ok" />
        <Kpi label="Posted" value={String(summary.posted)} hint="Stock adjusted out" tone="ok" />
        <Kpi label="Open value" value={money(summary.open_value)} hint="Not yet posted" tone="warn" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              {Object.keys(ACTIONS).map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Reason</label>
            <Select className="w-48" value={reasonFilter} onChange={(e) => setReasonFilter(e.target.value)}>
              <option value="">All reasons</option>
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Supplier</label>
            <Select className="w-52" value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)}>
              <option value="">All suppliers</option>
              {suppliers.map((s) => (
                <option key={s.uuid} value={s.uuid}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Return #, PO, supplier…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setReasonFilter('')
              setSupplierFilter('')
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
            <h2 className="font-display text-lg font-semibold">Returns register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} return${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No purchase returns</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || statusFilter || reasonFilter || supplierFilter
                ? 'Try adjusting filters.'
                : canManage
                  ? 'Create a return to send defective or excess parts back to a supplier.'
                  : 'Ask purchasing staff to create returns.'}
            </p>
            {canManage && !q && !statusFilter && !reasonFilter && !supplierFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                New return
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Return #', 'Supplier', 'Reason', 'Date', 'Total', 'Status', '']}>
              {rows.map((row) => {
                const actions = ACTIONS[row.status]?.next || []
                const canEdit = Boolean(ACTIONS[row.status]?.edit)
                return (
                  <tr key={row.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                    <td className="px-3 py-3 font-mono text-xs font-semibold text-ink">{row.return_number}</td>
                    <td className="px-3 py-3 text-sm">
                      <p className="font-semibold">{row.supplier?.name || '—'}</p>
                      <p className="text-[11px] text-ink-muted">
                        {row.purchase_order ? `PO ${row.purchase_order.po_number}` : 'No linked PO'}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-sm text-ink-muted">{reasonLabel(row.reason_code)}</td>
                    <td className="px-3 py-3 text-sm text-ink-muted">{row.return_date || '—'}</td>
                    <td className="px-3 py-3 text-sm font-semibold">{money(row.total)}</td>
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
                        {canManage && canEdit ? (
                          <Button
                            type="button"
                            variant="secondary"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => openEdit(row)}
                          >
                            Edit
                          </Button>
                        ) : null}
                        {canManage
                          ? actions.slice(0, 2).map((a) => (
                              <Button
                                key={a}
                                type="button"
                                variant={a === 'cancel' ? 'danger' : 'ghost'}
                                className="!px-2.5 !py-1.5 !text-xs"
                                onClick={() => setPendingAction({ row, action: a })}
                              >
                                {ACTION_LABELS[a]}
                              </Button>
                            ))
                          : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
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
        title={editing ? `Edit ${editing.return_number}` : 'New purchase return'}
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
              Select a branch in the header before saving a purchase return.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Supplier">
              <Select
                disabled={busy}
                value={form.supplier_uuid}
                onChange={(e) => setForm({ ...form, supplier_uuid: e.target.value })}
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
                  })
                }}
              >
                <option value="">None</option>
                {purchaseOrders.map((po) => (
                  <option key={po.uuid} value={po.uuid}>
                    {po.po_number} {po.supplier ? `— ${po.supplier.name}` : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Return date" required error={fieldErrors.return_date}>
              <Input
                type="date"
                disabled={busy}
                invalid={Boolean(fieldErrors.return_date)}
                value={form.return_date}
                onChange={(e) => setForm({ ...form, return_date: e.target.value })}
              />
            </Field>
            <Field label="Reason" required error={fieldErrors.reason_code}>
              <Select
                disabled={busy}
                invalid={Boolean(fieldErrors.reason_code)}
                value={form.reason_code}
                onChange={(e) => setForm({ ...form, reason_code: e.target.value })}
              >
                {REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tax amount" error={fieldErrors.tax_amount}>
              <Input
                type="number"
                step="0.01"
                disabled={busy}
                invalid={Boolean(fieldErrors.tax_amount)}
                value={form.tax_amount}
                onChange={(e) => setForm({ ...form, tax_amount: e.target.value })}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Notes">
                <Input
                  disabled={busy}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Supplier RMA, remarks…"
                />
              </Field>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Lines</p>
              <Button
                type="button"
                variant="ghost"
                className="!text-xs"
                disabled={busy}
                onClick={() => setForm({ ...form, lines: [...form.lines, emptyLine()] })}
              >
                Add line
              </Button>
            </div>
            {fieldErrors.lines ? <p className="text-xs text-danger">{fieldErrors.lines}</p> : null}
            {form.lines.map((line, i) => (
              <div key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <Field label="Part" required error={fieldErrors[`line_${i}_part`]}>
                    <Select
                      disabled={busy}
                      invalid={Boolean(fieldErrors[`line_${i}_part`])}
                      value={line.part_uuid}
                      onChange={(e) => {
                        const next = [...form.lines]
                        const part = parts.find((p) => p.uuid === e.target.value)
                        next[i] = {
                          ...next[i],
                          part_uuid: e.target.value,
                          unit_cost:
                            next[i].unit_cost === '0' && part
                              ? String(part.default_sell_price ?? '0')
                              : next[i].unit_cost,
                        }
                        setForm({ ...form, lines: next })
                      }}
                    >
                      <option value="">Select…</option>
                      {parts.map((p) => (
                        <option key={p.uuid} value={p.uuid}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Qty" required error={fieldErrors[`line_${i}_qty`]}>
                    <Input
                      type="number"
                      step="0.001"
                      disabled={busy}
                      invalid={Boolean(fieldErrors[`line_${i}_qty`])}
                      value={line.qty}
                      onChange={(e) => {
                        const next = [...form.lines]
                        next[i] = { ...next[i], qty: e.target.value }
                        setForm({ ...form, lines: next })
                      }}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="Unit cost" required error={fieldErrors[`line_${i}_cost`]}>
                    <Input
                      type="number"
                      step="0.01"
                      disabled={busy}
                      invalid={Boolean(fieldErrors[`line_${i}_cost`])}
                      value={line.unit_cost}
                      onChange={(e) => {
                        const next = [...form.lines]
                        next[i] = { ...next[i], unit_cost: e.target.value }
                        setForm({ ...form, lines: next })
                      }}
                    />
                  </Field>
                </div>
                <div className="flex items-end sm:col-span-1">
                  <Button
                    type="button"
                    variant="ghost"
                    className="!px-2"
                    disabled={busy || form.lines.length === 1}
                    onClick={() => setForm({ ...form, lines: form.lines.filter((_, idx) => idx !== i) })}
                  >
                    ×
                  </Button>
                </div>
              </div>
            ))}
            <p className="text-right text-sm font-semibold text-ink">Estimated total: {money(lineTotalPreview)}</p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !branchId}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create return'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(detail)}
        title={detail ? detail.return_number : 'Purchase return'}
        onClose={() => setDetail(null)}
        wide
      >
        {detail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(detail.status)}>{statusLabel(detail.status)}</Badge>
              <span className="text-sm text-ink-muted">{reasonLabel(detail.reason_code)}</span>
            </div>
            <div className="grid gap-2 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs uppercase text-ink-muted">Supplier</p>
                <p className="font-medium">{detail.supplier?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-ink-muted">Linked PO</p>
                <p className="font-medium">{detail.purchase_order?.po_number || '—'}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-ink-muted">Total</p>
                <p className="font-semibold">{money(detail.total)}</p>
              </div>
            </div>
            {detail.notes ? <p className="text-sm text-ink-muted">{detail.notes}</p> : null}
            <Table headers={['SKU', 'Part', 'Qty', 'Cost', 'Line total']}>
              {(detail.lines || []).map((l) => (
                <tr key={l.uuid} className="border-b border-line/70 last:border-0">
                  <td className="px-3 py-2 font-mono text-xs">{l.sku || '—'}</td>
                  <td className="px-3 py-2 text-sm">{l.name || l.description || '—'}</td>
                  <td className="px-3 py-2 text-sm">{qty(l.qty)}</td>
                  <td className="px-3 py-2 text-sm">{money(l.unit_cost)}</td>
                  <td className="px-3 py-2 text-sm font-semibold">{money(l.line_total)}</td>
                </tr>
              ))}
            </Table>
            {canManage && (ACTIONS[detail.status]?.next.length || 0) > 0 ? (
              <div className="flex flex-wrap justify-end gap-2">
                {(ACTIONS[detail.status]?.next || []).map((a) => (
                  <Button
                    key={a}
                    type="button"
                    variant={a === 'cancel' ? 'danger' : a === 'post' ? undefined : 'secondary'}
                    onClick={() => setPendingAction({ row: detail, action: a })}
                  >
                    {ACTION_LABELS[a]}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction ? `${ACTION_LABELS[pendingAction.action]}?` : 'Confirm'}
        message={
          pendingAction?.action === 'post'
            ? `Post ${pendingAction.row.return_number} and deduct returned quantities from branch stock.`
            : pendingAction?.action === 'cancel'
              ? `Cancel ${pendingAction.row.return_number}? This cannot be undone.`
              : `Mark ${pendingAction?.row.return_number || ''} as ${pendingAction ? ACTION_LABELS[pendingAction.action].toLowerCase() : ''}.`
        }
        confirmLabel={pendingAction ? ACTION_LABELS[pendingAction.action] : 'Confirm'}
        busy={busy}
        onClose={() => setPendingAction(null)}
        onConfirm={() => void confirmAction()}
      />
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
