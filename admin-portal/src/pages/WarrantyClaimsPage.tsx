import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type {
  BranchRef,
  Customer,
  PageMeta,
  Vehicle,
  WarrantyClaim,
  WarrantyService,
} from '../api/types'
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
import {
  collectErrors,
  hasErrors,
  mapApiFieldErrors,
  required,
  type FieldErrors,
} from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  branch_uuid: string
  customer_uuid: string
  vehicle_uuid: string
  warranty_service_uuid: string
  claim_date: string
  priority: string
  title: string
  issue_summary: string
  claimed_amount: string
  reference_no: string
  status: string
}

const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'closed', label: 'Closed' },
]

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
]

const NEXT: Record<string, { status: string; label: string }[]> = {
  draft: [
    { status: 'submitted', label: 'Submit' },
    { status: 'closed', label: 'Close' },
  ],
  submitted: [
    { status: 'under_review', label: 'Start review' },
    { status: 'rejected', label: 'Reject' },
  ],
  under_review: [
    { status: 'approved', label: 'Approve' },
    { status: 'rejected', label: 'Reject' },
  ],
  approved: [{ status: 'closed', label: 'Close' }],
  rejected: [
    { status: 'under_review', label: 'Re-open review' },
    { status: 'closed', label: 'Close' },
  ],
  closed: [],
}

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function emptyForm(branchUuid = ''): FormState {
  return {
    branch_uuid: branchUuid,
    customer_uuid: '',
    vehicle_uuid: '',
    warranty_service_uuid: '',
    claim_date: todayStr(),
    priority: 'normal',
    title: '',
    issue_summary: '',
    claimed_amount: '0',
    reference_no: '',
    status: 'draft',
  }
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'approved') return 'ok'
  if (status === 'submitted' || status === 'under_review') return 'warn'
  if (status === 'rejected') return 'danger'
  if (status === 'draft') return 'neutral'
  if (status === 'closed') return 'brand'
  return 'neutral'
}

function priorityTone(p: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (p === 'urgent') return 'danger'
  if (p === 'high') return 'warn'
  if (p === 'low') return 'neutral'
  return 'brand'
}

export function WarrantyClaimsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('work_orders.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<WarrantyClaim[]>([])
  const [branches, setBranches] = useState<BranchRef[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [warrantyServices, setWarrantyServices] = useState<WarrantyService[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    draft: 0,
    submitted: 0,
    under_review: 0,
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
  const [priorityFilter, setPriorityFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<WarrantyClaim | null>(null)
  const [viewing, setViewing] = useState<WarrantyClaim | null>(null)
  const [pendingDelete, setPendingDelete] = useState<WarrantyClaim | null>(null)
  const [pendingTransition, setPendingTransition] = useState<{
    claim: WarrantyClaim
    status: string
    label: string
  } | null>(null)
  const [transitionNotes, setTransitionNotes] = useState('')
  const [approvedAmount, setApprovedAmount] = useState('')
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const [b, c, ws] = await Promise.all([
          apiRef.current.getPage<BranchRef[]>('/staff/branches', { page: 1, per_page: 100 }),
          apiRef.current.getPage<Customer[]>('/staff/customers', { page: 1, per_page: 100 }),
          apiRef.current.getPage<WarrantyService[]>('/staff/warranty/services', {
            page: 1,
            per_page: 100,
            status: 'active',
          }),
        ])
        setBranches(Array.isArray(b.data) ? b.data : [])
        setCustomers(Array.isArray(c.data) ? c.data : [])
        setWarrantyServices(Array.isArray(ws.data) ? ws.data : [])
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
        const res = await apiRef.current.getPage<WarrantyClaim[]>('/staff/warranty/claims', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(priorityFilter ? { priority: priorityFilter } : {}),
          ...(branchFilter ? { branch_uuid: branchFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          draft: res.meta.summary?.draft ?? 0,
          submitted: res.meta.summary?.submitted ?? 0,
          under_review: res.meta.summary?.under_review ?? 0,
          approved: res.meta.summary?.approved ?? 0,
          rejected: res.meta.summary?.rejected ?? 0,
          open_value: Number(res.meta.summary?.open_value ?? 0),
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load warranty claims')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, priorityFilter, branchFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, priorityFilter, branchFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, priorityFilter, branchFilter])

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

  function openEdit(row: WarrantyClaim) {
    setEditing(row)
    setForm({
      branch_uuid: row.branch?.uuid || '',
      customer_uuid: row.customer?.uuid || '',
      vehicle_uuid: row.vehicle?.uuid || '',
      warranty_service_uuid: row.warranty_service?.uuid || '',
      claim_date: row.claim_date,
      priority: row.priority,
      title: row.title,
      issue_summary: row.issue_summary || '',
      claimed_amount: String(row.claimed_amount ?? 0),
      reference_no: row.reference_no || '',
      status: row.status,
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  async function openView(row: WarrantyClaim) {
    setBusy(true)
    try {
      const full = await api.get<WarrantyClaim>(`/staff/warranty/claims/${row.uuid}`)
      setViewing(full)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load claim')
    } finally {
      setBusy(false)
    }
  }

  function validate() {
    return collectErrors({
      branch_uuid: [required(form.branch_uuid, 'Branch')],
      customer_uuid: [required(form.customer_uuid, 'Customer')],
      claim_date: [required(form.claim_date, 'Date')],
      title: [required(form.title, 'Title')],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    const payload = {
      branch_uuid: form.branch_uuid,
      customer_uuid: form.customer_uuid,
      vehicle_uuid: form.vehicle_uuid || null,
      warranty_service_uuid: form.warranty_service_uuid || null,
      claim_date: form.claim_date,
      priority: form.priority,
      title: form.title.trim(),
      issue_summary: form.issue_summary.trim() || null,
      claimed_amount: Number(form.claimed_amount) || 0,
      reference_no: form.reference_no.trim() || null,
      status: form.status,
    }
    try {
      if (editing) {
        await api.put(`/staff/warranty/claims/${editing.uuid}`, payload)
        setSuccess(`Claim ${editing.claim_number} updated.`)
      } else {
        await api.post('/staff/warranty/claims', payload)
        setSuccess('Warranty claim created.')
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

  async function confirmTransition() {
    if (!pendingTransition || !canManage) return
    setBusy(true)
    try {
      const body: Record<string, unknown> = {
        status: pendingTransition.status,
        resolution_notes: transitionNotes.trim() || null,
      }
      if (pendingTransition.status === 'approved') {
        body.approved_amount =
          approvedAmount !== '' ? Number(approvedAmount) : Number(pendingTransition.claim.claimed_amount)
      }
      await api.post(`/staff/warranty/claims/${pendingTransition.claim.uuid}/transition`, body)
      setSuccess(`Claim ${pendingTransition.claim.claim_number} marked ${pendingTransition.label.toLowerCase()}.`)
      setPendingTransition(null)
      setTransitionNotes('')
      setApprovedAmount('')
      await load(page)
      if (viewing?.uuid === pendingTransition.claim.uuid) {
        const full = await api.get<WarrantyClaim>(`/staff/warranty/claims/${pendingTransition.claim.uuid}`)
        setViewing(full)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Transition failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/warranty/claims/${pendingDelete.uuid}`)
      setSuccess(`Draft ${pendingDelete.claim_number} deleted.`)
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  if (!canManage) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need work_orders.manage to manage warranty claims." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Warranty</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Claims desk</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Warranty claims
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Log customer warranty requests, link them to covered services and vehicles, then review, approve, or
              reject claims through a clear status workflow.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/warranty/services" className="font-medium text-brand hover:underline">
                Warranty services
              </Link>
              {' · '}
              <Link to="/work-orders" className="font-medium text-brand hover:underline">
                Work orders
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Button type="button" onClick={openCreate}>
              New claim
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7">
        <Kpi label="Claims" value={String(summary.total)} hint="All recorded" />
        <Kpi label="Draft" value={String(summary.draft)} hint="Not submitted" />
        <Kpi label="Submitted" value={String(summary.submitted)} hint="Awaiting review" tone="warn" />
        <Kpi label="In review" value={String(summary.under_review)} hint="Being assessed" tone="warn" />
        <Kpi label="Approved" value={String(summary.approved)} hint="Coverage accepted" tone="ok" />
        <Kpi label="Rejected" value={String(summary.rejected)} hint="Not covered" />
        <Kpi label="Open value" value={money(summary.open_value)} hint="Claimed (open)" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Priority</label>
            <Select className="w-36" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="">All</option>
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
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
              placeholder="Claim #, customer, plate…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setPriorityFilter('')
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
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-semibold">Claims register</h2>
          <p className="text-sm text-ink-muted">
            {loading ? 'Loading…' : `${meta.total} claim${meta.total === 1 ? '' : 's'}`}
          </p>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No warranty claims yet</p>
            <p className="mt-1 text-sm text-ink-muted">File a claim against a covered service for a customer vehicle.</p>
            <Button className="mt-4" type="button" onClick={openCreate}>
              New claim
            </Button>
          </div>
        ) : (
          <>
            <Table headers={['Number', 'Customer / vehicle', 'Coverage', 'Claimed', 'Priority', 'Status', '']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold">{row.claim_number}</p>
                    <p className="text-xs text-ink-muted">{row.claim_date}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{row.customer?.display_name || '—'}</p>
                    <p className="text-xs text-ink-muted">{row.vehicle?.plate_no || row.title}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm text-ink-muted">
                    {row.warranty_service?.code || '—'}
                  </td>
                  <td className="px-3 py-2.5 font-medium">{money(row.claimed_amount)}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={priorityTone(row.priority)}>{statusLabel(row.priority)}</Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => void openView(row)}>
                        View
                      </Button>
                      {row.status !== 'closed' ? (
                        <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openEdit(row)}>
                          Edit
                        </Button>
                      ) : null}
                      {(NEXT[row.status] || []).slice(0, 1).map((n) => (
                        <Button
                          key={n.status}
                          className="!px-2 !py-1 text-xs"
                          variant="ghost"
                          onClick={() => {
                            setPendingTransition({ claim: row, status: n.status, label: n.label })
                            setTransitionNotes('')
                            setApprovedAmount(String(row.claimed_amount ?? 0))
                          }}
                        >
                          {n.label}
                        </Button>
                      ))}
                      {row.status === 'draft' ? (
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
        title={editing ? `Edit · ${editing.claim_number}` : 'New warranty claim'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSave} noValidate>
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
          <Field label="Claim date" required error={fieldErrors.claim_date}>
            <Input
              type="date"
              value={form.claim_date}
              onChange={(e) => setForm({ ...form, claim_date: e.target.value })}
            />
          </Field>
          <Field label="Customer" required error={fieldErrors.customer_uuid}>
            <Select
              value={form.customer_uuid}
              onChange={(e) => setForm({ ...form, customer_uuid: e.target.value, vehicle_uuid: '' })}
            >
              <option value="">Select customer…</option>
              {customers.map((c) => (
                <option key={c.uuid} value={c.uuid}>
                  {c.display_name}
                </option>
              ))}
            </Select>
          </Field>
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
          <Field label="Warranty service">
            <Select
              value={form.warranty_service_uuid}
              onChange={(e) => setForm({ ...form, warranty_service_uuid: e.target.value })}
            >
              <option value="">Unspecified</option>
              {warrantyServices.map((s) => (
                <option key={s.uuid} value={s.uuid}>
                  {s.code} — {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Title" required error={fieldErrors.title}>
              <Input
                invalid={Boolean(fieldErrors.title)}
                placeholder="e.g. Premature clutch failure under OEM cover"
                value={form.title}
                onChange={(e) => {
                  setForm({ ...form, title: e.target.value })
                  setFieldErrors((f) => ({ ...f, title: '' }))
                }}
              />
            </Field>
          </div>
          <Field label="Claimed amount">
            <Input
              type="number"
              step="0.01"
              min={0}
              value={form.claimed_amount}
              onChange={(e) => setForm({ ...form, claimed_amount: e.target.value })}
            />
          </Field>
          <Field label="Reference">
            <Input
              placeholder="OEM claim / ticket no."
              value={form.reference_no}
              onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
            />
          </Field>
          {!editing ? (
            <Field label="Initial status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="draft">Draft</option>
                <option value="submitted">Submitted</option>
              </Select>
            </Field>
          ) : null}
          <div className="md:col-span-2">
            <Field label="Issue summary">
              <TextArea
                rows={3}
                value={form.issue_summary}
                onChange={(e) => setForm({ ...form, issue_summary: e.target.value })}
              />
            </Field>
          </div>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create claim'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        title={viewing ? `Claim · ${viewing.claim_number}` : 'Claim'}
        onClose={() => setViewing(null)}
        wide
      >
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(viewing.status)}>{statusLabel(viewing.status)}</Badge>
              <Badge tone={priorityTone(viewing.priority)}>{statusLabel(viewing.priority)}</Badge>
              <span className="text-sm text-ink-muted">{viewing.claim_date}</span>
            </div>
            <h3 className="font-display text-lg font-semibold">{viewing.title}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Customer</p>
                <p className="font-semibold">{viewing.customer?.display_name}</p>
                <p className="text-sm text-ink-muted">{viewing.customer?.phone}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Vehicle</p>
                <p className="font-semibold">{viewing.vehicle?.plate_no || '—'}</p>
                <p className="text-sm text-ink-muted">
                  {[viewing.vehicle?.make, viewing.vehicle?.model].filter(Boolean).join(' ') || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Coverage</p>
                <p className="font-semibold">{viewing.warranty_service?.name || '—'}</p>
                <p className="text-sm text-ink-muted">{viewing.warranty_service?.code}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Amounts</p>
                <p className="font-semibold">Claimed {money(viewing.claimed_amount)}</p>
                <p className="text-sm text-ink-muted">
                  Approved {viewing.approved_amount != null ? money(viewing.approved_amount) : '—'}
                </p>
              </div>
            </div>
            {viewing.issue_summary ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Issue</p>
                <p className="mt-1 text-sm whitespace-pre-wrap">{viewing.issue_summary}</p>
              </div>
            ) : null}
            {viewing.resolution_notes ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Resolution</p>
                <p className="mt-1 text-sm whitespace-pre-wrap">{viewing.resolution_notes}</p>
              </div>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              {(NEXT[viewing.status] || []).map((n) => (
                <Button
                  key={n.status}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setPendingTransition({ claim: viewing, status: n.status, label: n.label })
                    setTransitionNotes('')
                    setApprovedAmount(String(viewing.claimed_amount ?? 0))
                  }}
                >
                  {n.label}
                </Button>
              ))}
              <Button type="button" variant="ghost" onClick={() => setViewing(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(pendingTransition)}
        title={`${pendingTransition?.label || 'Update'} · ${pendingTransition?.claim.claim_number || ''}`}
        onClose={() => {
          setPendingTransition(null)
          setTransitionNotes('')
        }}
      >
        <div className="space-y-3">
          {pendingTransition?.status === 'approved' ? (
            <Field label="Approved amount">
              <Input
                type="number"
                step="0.01"
                min={0}
                value={approvedAmount}
                onChange={(e) => setApprovedAmount(e.target.value)}
              />
            </Field>
          ) : null}
          <Field label="Notes">
            <TextArea rows={3} value={transitionNotes} onChange={(e) => setTransitionNotes(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setPendingTransition(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={() => void confirmTransition()}>
              {busy ? 'Updating…' : pendingTransition?.label || 'Confirm'}
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete draft claim?"
        message={`Permanently remove draft ${pendingDelete?.claim_number || ''}?`}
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
