import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { BranchRef, Customer, Estimate, PageMeta, Vehicle } from '../api/types'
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
  SuccessBanner,
  Table,
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { money, statusLabel } from '../lib/format'
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type LineForm = {
  line_type: string
  description: string
  qty: string
  unit_price: string
  tax_amount: string
}

type FormState = {
  branch_uuid: string
  customer_uuid: string
  vehicle_uuid: string
  estimate_date: string
  valid_until: string
  discount_amount: string
  notes: string
  customer_notes: string
  lines: LineForm[]
}

const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'expired', label: 'Expired' },
  { value: 'converted', label: 'Converted' },
]

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function plusDays(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function emptyLine(): LineForm {
  return { line_type: 'service', description: '', qty: '1', unit_price: '0', tax_amount: '0' }
}

function emptyForm(branchUuid = ''): FormState {
  return {
    branch_uuid: branchUuid,
    customer_uuid: '',
    vehicle_uuid: '',
    estimate_date: todayStr(),
    valid_until: plusDays(14),
    discount_amount: '0',
    notes: '',
    customer_notes: '',
    lines: [emptyLine()],
  }
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'approved') return 'ok'
  if (status === 'sent') return 'brand'
  if (status === 'draft') return 'neutral'
  if (status === 'rejected' || status === 'expired') return 'danger'
  if (status === 'converted') return 'warn'
  return 'neutral'
}

export function EstimatesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('estimates.send', 'work_orders.manage')
  const canSend = hasPermission('estimates.send')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<Estimate[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [branches, setBranches] = useState<BranchRef[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    draft: 0,
    sent: 0,
    approved: 0,
    rejected: 0,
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
  const [branchFilter, setBranchFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Estimate | null>(null)
  const [viewing, setViewing] = useState<Estimate | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Estimate | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const [b, c] = await Promise.all([
          apiRef.current.getPage<BranchRef[]>('/staff/branches', { page: 1, per_page: 100 }),
          apiRef.current.getPage<Customer[]>('/staff/customers', { page: 1, per_page: 100 }),
        ])
        setBranches(Array.isArray(b.data) ? b.data : [])
        setCustomers(Array.isArray(c.data) ? c.data : [])
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load options')
      }
    })()
  }, [])

  useEffect(() => {
    if (!form.customer_uuid) {
      setVehicles([])
      return
    }
    void (async () => {
      try {
        const res = await apiRef.current.getPage<Vehicle[]>('/staff/vehicles', {
          page: 1,
          per_page: 100,
          customer_uuid: form.customer_uuid,
        })
        setVehicles(Array.isArray(res.data) ? res.data : [])
      } catch {
        setVehicles([])
      }
    })()
  }, [form.customer_uuid])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Estimate[]>('/staff/estimates', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(branchFilter ? { branch_uuid: branchFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          draft: res.meta.summary?.draft ?? 0,
          sent: res.meta.summary?.sent ?? 0,
          approved: res.meta.summary?.approved ?? 0,
          rejected: res.meta.summary?.rejected ?? 0,
          open_value: Number(res.meta.summary?.open_value ?? 0),
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load estimates')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, branchFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, branchFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, branchFilter])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm(branches[0]?.uuid || ''))
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  async function openEdit(row: Estimate) {
    setBusy(true)
    try {
      const full = await api.get<Estimate>(`/staff/estimates/${row.uuid}`)
      setEditing(full)
      setForm({
        branch_uuid: full.branch?.uuid || '',
        customer_uuid: full.customer?.uuid || '',
        vehicle_uuid: full.vehicle?.uuid || '',
        estimate_date: full.estimate_date || todayStr(),
        valid_until: full.valid_until || '',
        discount_amount: String(full.discount_amount ?? 0),
        notes: full.notes || '',
        customer_notes: full.customer_notes || '',
        lines: (full.lines || []).map((l) => ({
          line_type: l.line_type || 'service',
          description: l.description,
          qty: String(l.qty),
          unit_price: String(l.unit_price),
          tax_amount: String(l.tax_amount ?? 0),
        })),
      })
      setFieldErrors({})
      setError(null)
      setOpen(true)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load estimate')
    } finally {
      setBusy(false)
    }
  }

  async function openView(row: Estimate) {
    setBusy(true)
    try {
      const full = await api.get<Estimate>(`/staff/estimates/${row.uuid}`)
      setViewing(full)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load estimate')
    } finally {
      setBusy(false)
    }
  }

  function validate() {
    const errs = collectErrors({
      branch_uuid: editing ? [] : [required(form.branch_uuid, 'Branch')],
      customer_uuid: editing ? [] : [required(form.customer_uuid, 'Customer')],
      estimate_date: [required(form.estimate_date, 'Date')],
    })
    if (!form.lines.length) errs.lines = 'Add at least one line.'
    form.lines.forEach((l, i) => {
      if (!l.description.trim()) errs[`line_${i}_description`] = 'Description is required.'
    })
    return errs
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    const lines = form.lines.map((l) => ({
      line_type: l.line_type,
      description: l.description.trim(),
      qty: Number(l.qty) || 0,
      unit_price: Number(l.unit_price) || 0,
      tax_amount: Number(l.tax_amount) || 0,
    }))
    try {
      if (editing) {
        await api.put(`/staff/estimates/${editing.uuid}`, {
          estimate_date: form.estimate_date,
          valid_until: form.valid_until || null,
          discount_amount: Number(form.discount_amount) || 0,
          notes: form.notes.trim() || null,
          customer_notes: form.customer_notes.trim() || null,
          vehicle_uuid: form.vehicle_uuid || null,
          lines,
        })
        setSuccess(`Estimate ${editing.estimate_number} updated.`)
      } else {
        await api.post('/staff/estimates', {
          branch_uuid: form.branch_uuid,
          customer_uuid: form.customer_uuid,
          vehicle_uuid: form.vehicle_uuid || null,
          estimate_date: form.estimate_date,
          valid_until: form.valid_until || null,
          discount_amount: Number(form.discount_amount) || 0,
          notes: form.notes.trim() || null,
          customer_notes: form.customer_notes.trim() || null,
          lines,
        })
        setSuccess('Estimate created as draft.')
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

  async function runAction(row: Estimate, action: 'send' | 'approve' | 'reject') {
    if (!canManage && action !== 'send') return
    if (action === 'send' && !canSend) return
    setBusy(true)
    try {
      await api.post(`/staff/estimates/${row.uuid}/${action}`, action === 'reject' ? { notes: null } : {})
      setSuccess(
        action === 'send'
          ? `Estimate ${row.estimate_number} marked sent.`
          : action === 'approve'
            ? `Estimate ${row.estimate_number} approved.`
            : `Estimate ${row.estimate_number} rejected.`,
      )
      await load(page)
      if (viewing?.uuid === row.uuid) {
        const full = await api.get<Estimate>(`/staff/estimates/${row.uuid}`)
        setViewing(full)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/estimates/${pendingDelete.uuid}`)
      setSuccess(`Draft ${pendingDelete.estimate_number} deleted.`)
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  function updateLine(i: number, patch: Partial<LineForm>) {
    setForm((f) => ({
      ...f,
      lines: f.lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)),
    }))
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Finance</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Quotations</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Estimates
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Prepare repair quotations for customers — draft line items, send for approval, and track accepted or
              rejected estimates before work begins.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/work-orders" className="font-medium text-brand hover:underline">
                Work orders
              </Link>
              {' · '}
              <Link to="/invoices" className="font-medium text-brand hover:underline">
                Invoices
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canManage ? (
              <Button type="button" onClick={openCreate}>
                New estimate
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="All estimates" value={String(summary.total)} hint="In filter scope" />
        <Kpi label="Draft" value={String(summary.draft)} hint="Not sent yet" />
        <Kpi label="Sent" value={String(summary.sent)} hint="Awaiting decision" tone="warn" />
        <Kpi label="Approved" value={String(summary.approved)} hint="Ready for work" tone="ok" />
        <Kpi label="Rejected" value={String(summary.rejected)} hint="Needs revision" />
        <Kpi label="Open value" value={money(summary.open_value)} hint="Draft + sent totals" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Branch</label>
            <Select className="w-48" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Number, customer, plate…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setBranchFilter('')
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
            <h2 className="font-display text-lg font-semibold">Estimate register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} estimate${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No estimates yet</p>
            <p className="mt-1 text-sm text-ink-muted">Create a quotation for a customer or clear filters.</p>
            {canManage ? (
              <Button className="mt-4" type="button" onClick={openCreate}>
                New estimate
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Number', 'Customer', 'Vehicle', 'Date', 'Total', 'Status', '']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5 font-semibold">{row.estimate_number}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{row.customer?.display_name || '—'}</p>
                    <p className="text-xs text-ink-muted">{row.customer?.phone || row.branch?.code}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm text-ink-muted">
                    {row.vehicle ? row.vehicle.plate_no : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-sm">{row.estimate_date || '—'}</td>
                  <td className="px-3 py-2.5 font-medium">{money(row.total)}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => void openView(row)}>
                        View
                      </Button>
                      {canManage && ['draft', 'sent', 'rejected'].includes(row.status) ? (
                        <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => void openEdit(row)}>
                          Edit
                        </Button>
                      ) : null}
                      {canSend && ['draft', 'rejected'].includes(row.status) ? (
                        <Button
                          className="!px-2 !py-1 text-xs"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void runAction(row, 'send')}
                        >
                          Send
                        </Button>
                      ) : null}
                      {canManage && ['draft', 'sent'].includes(row.status) ? (
                        <Button
                          className="!px-2 !py-1 text-xs"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void runAction(row, 'approve')}
                        >
                          Approve
                        </Button>
                      ) : null}
                      {canManage && row.status === 'draft' ? (
                        <Button
                          className="!px-2 !py-1 text-xs"
                          variant="ghost"
                          onClick={() => setPendingDelete(row)}
                        >
                          Delete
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
        open={open}
        title={editing ? `Edit · ${editing.estimate_number}` : 'New estimate'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={onSave} noValidate>
          <div className="grid gap-3 md:grid-cols-2">
            {!editing ? (
              <>
                <Field label="Branch" required error={fieldErrors.branch_uuid}>
                  <Select
                    value={form.branch_uuid}
                    onChange={(e) => setForm({ ...form, branch_uuid: e.target.value })}
                  >
                    <option value="">Select branch…</option>
                    {branches.map((b) => (
                      <option key={b.uuid} value={b.uuid}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Customer" required error={fieldErrors.customer_uuid}>
                  <Select
                    value={form.customer_uuid}
                    onChange={(e) =>
                      setForm({ ...form, customer_uuid: e.target.value, vehicle_uuid: '' })
                    }
                  >
                    <option value="">Select customer…</option>
                    {customers.map((c) => (
                      <option key={c.uuid} value={c.uuid}>
                        {c.display_name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            ) : null}
            <Field label="Vehicle">
              <Select
                value={form.vehicle_uuid}
                onChange={(e) => setForm({ ...form, vehicle_uuid: e.target.value })}
              >
                <option value="">No vehicle</option>
                {vehicles.map((v) => (
                  <option key={v.uuid} value={v.uuid}>
                    {v.plate_no} {[v.make, v.model].filter(Boolean).join(' ')}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Estimate date" required error={fieldErrors.estimate_date}>
              <Input
                type="date"
                value={form.estimate_date}
                onChange={(e) => setForm({ ...form, estimate_date: e.target.value })}
              />
            </Field>
            <Field label="Valid until">
              <Input
                type="date"
                value={form.valid_until}
                onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
              />
            </Field>
            <Field label="Discount">
              <Input
                type="number"
                step="0.01"
                min={0}
                value={form.discount_amount}
                onChange={(e) => setForm({ ...form, discount_amount: e.target.value })}
              />
            </Field>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-ink">Line items</p>
              <Button
                type="button"
                variant="ghost"
                className="!px-2 !py-1 text-xs"
                onClick={() => setForm({ ...form, lines: [...form.lines, emptyLine()] })}
              >
                Add line
              </Button>
            </div>
            {fieldErrors.lines ? <p className="mb-2 text-xs text-danger">{fieldErrors.lines}</p> : null}
            <div className="space-y-3">
              {form.lines.map((line, i) => (
                <div key={i} className="grid gap-2 rounded-xl border border-line p-3 md:grid-cols-12">
                  <div className="md:col-span-2">
                    <Select
                      value={line.line_type}
                      onChange={(e) => updateLine(i, { line_type: e.target.value })}
                    >
                      <option value="service">Service</option>
                      <option value="labor">Labor</option>
                      <option value="part">Part</option>
                      <option value="other">Other</option>
                    </Select>
                  </div>
                  <div className="md:col-span-4">
                    <Input
                      placeholder="Description"
                      invalid={Boolean(fieldErrors[`line_${i}_description`])}
                      value={line.description}
                      onChange={(e) => updateLine(i, { description: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Input
                      type="number"
                      step="0.001"
                      placeholder="Qty"
                      value={line.qty}
                      onChange={(e) => updateLine(i, { qty: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="Price"
                      value={line.unit_price}
                      onChange={(e) => updateLine(i, { unit_price: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-1">
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="Tax"
                      value={line.tax_amount}
                      onChange={(e) => updateLine(i, { tax_amount: e.target.value })}
                    />
                  </div>
                  <div className="flex items-center md:col-span-1">
                    {form.lines.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2 !py-1 text-xs"
                        onClick={() =>
                          setForm({ ...form, lines: form.lines.filter((_, idx) => idx !== i) })
                        }
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Internal notes">
              <TextArea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <Field label="Customer notes">
              <TextArea
                rows={2}
                value={form.customer_notes}
                onChange={(e) => setForm({ ...form, customer_notes: e.target.value })}
              />
            </Field>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create estimate'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        title={viewing ? `Estimate · ${viewing.estimate_number}` : 'Estimate'}
        onClose={() => setViewing(null)}
        wide
      >
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(viewing.status)}>{statusLabel(viewing.status)}</Badge>
              <span className="text-sm text-ink-muted">
                {viewing.estimate_date}
                {viewing.valid_until ? ` · valid until ${viewing.valid_until}` : ''}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Customer</p>
                <p className="font-semibold">{viewing.customer?.display_name}</p>
                <p className="text-sm text-ink-muted">{viewing.customer?.phone || viewing.customer?.email}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Vehicle</p>
                <p className="font-semibold">{viewing.vehicle?.plate_no || '—'}</p>
                <p className="text-sm text-ink-muted">
                  {[viewing.vehicle?.make, viewing.vehicle?.model].filter(Boolean).join(' ') || '—'}
                </p>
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
                <div className="flex justify-between"><span className="text-ink-muted">Subtotal</span><span>{money(viewing.subtotal)}</span></div>
                <div className="flex justify-between"><span className="text-ink-muted">Tax</span><span>{money(viewing.tax_amount)}</span></div>
                <div className="flex justify-between font-semibold"><span>Total</span><span>{money(viewing.total)}</span></div>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {canSend && ['draft', 'rejected'].includes(viewing.status) ? (
                <Button type="button" disabled={busy} onClick={() => void runAction(viewing, 'send')}>
                  Mark sent
                </Button>
              ) : null}
              {canManage && ['draft', 'sent'].includes(viewing.status) ? (
                <>
                  <Button type="button" variant="ghost" disabled={busy} onClick={() => void runAction(viewing, 'reject')}>
                    Reject
                  </Button>
                  <Button type="button" disabled={busy} onClick={() => void runAction(viewing, 'approve')}>
                    Approve
                  </Button>
                </>
              ) : null}
              <Button type="button" variant="ghost" onClick={() => setViewing(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete draft estimate?"
        message={`Remove draft ${pendingDelete?.estimate_number || ''} permanently?`}
        confirmLabel="Delete"
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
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
