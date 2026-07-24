import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Customer, PageMeta, Vehicle, WorkOrder } from '../api/types'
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
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { statusLabel, when } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  customer_uuid: string
  vehicle_uuid: string
  complaint: string
  priority: string
  odometer_in: string
  promised_at: string
}

const emptyForm = (): FormState => ({
  customer_uuid: '',
  vehicle_uuid: '',
  complaint: '',
  priority: 'normal',
  odometer_in: '',
  promised_at: '',
})

const STATUSES = [
  { value: '', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'checked_in', label: 'Checked in' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'estimate_pending', label: 'Estimate pending' },
  { value: 'awaiting_approval', label: 'Awaiting approval' },
  { value: 'approved', label: 'Approved' },
  { value: 'parts_pending', label: 'Parts pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'qc', label: 'QC' },
  { value: 'ready', label: 'Ready' },
  { value: 'invoiced', label: 'Invoiced' },
  { value: 'partially_paid', label: 'Partially paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'closed', label: 'Closed' },
  { value: 'cancelled', label: 'Cancelled' },
]

const PRIORITIES = [
  { value: '', label: 'All priorities' },
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
]

function priorityTone(priority: string): 'neutral' | 'ok' | 'warn' | 'danger' | 'brand' {
  if (priority === 'urgent') return 'danger'
  if (priority === 'high') return 'warn'
  if (priority === 'low') return 'neutral'
  return 'brand'
}

export function WorkOrdersPage({ variant = 'work-orders' }: { variant?: 'job-cards' | 'work-orders' }) {
  const isJobCards = variant === 'job-cards'
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('work_orders.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<WorkOrder[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    open: 0,
    in_progress: 0,
    ready: 0,
    awaiting_approval: 0,
    overdue: 0,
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
  const [scope, setScope] = useState<'all' | 'open' | 'in_progress' | 'awaiting_approval' | 'overdue'>(
    isJobCards ? 'open' : 'all',
  )
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    setScope(isJobCards ? 'open' : 'all')
    setStatusFilter('')
    setPriorityFilter('')
    setFrom('')
    setTo('')
    setQDraft('')
    setQ('')
    setPage(1)
  }, [isJobCards])

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRef.current.getPage<Customer[]>('/staff/customers', { per_page: 100 })
        setCustomers(Array.isArray(res.data) ? res.data : [])
      } catch {
        /* optional for create */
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
          customer_uuid: form.customer_uuid,
          per_page: 100,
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
        const res = await apiRef.current.getPage<WorkOrder[]>('/staff/work-orders', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(priorityFilter ? { priority: priorityFilter } : {}),
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          ...(q ? { q } : {}),
          ...(scope === 'open' ? { open: 1 } : {}),
          ...(scope === 'in_progress' ? { in_progress: 1 } : {}),
          ...(scope === 'awaiting_approval' ? { awaiting_approval: 1 } : {}),
          ...(scope === 'overdue' ? { overdue: 1 } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          open: res.meta.summary?.open ?? 0,
          in_progress: res.meta.summary?.in_progress ?? 0,
          ready: res.meta.summary?.ready ?? 0,
          awaiting_approval: res.meta.summary?.awaiting_approval ?? 0,
          overdue: res.meta.summary?.overdue ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load job cards')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, priorityFilter, from, to, q, scope],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, priorityFilter, from, to, scope])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, priorityFilter, from, to, scope])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function openCreate() {
    setForm(emptyForm())
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      customer_uuid: [required(form.customer_uuid, 'Customer')],
      vehicle_uuid: [required(form.vehicle_uuid, 'Vehicle')],
    })
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      await api.post('/staff/work-orders', {
        customer_uuid: form.customer_uuid,
        vehicle_uuid: form.vehicle_uuid,
        complaint: form.complaint.trim() || null,
        priority: form.priority || 'normal',
        odometer_in: form.odometer_in !== '' ? Number(form.odometer_in) : null,
        promised_at: form.promised_at || null,
      })
      setOpen(false)
      setForm(emptyForm())
      setFieldErrors({})
      setSuccess('Job card created.')
      await load(1)
      setPage(1)
      setError(null)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else {
        setError('Create failed')
      }
    } finally {
      setBusy(false)
    }
  }

  function resetFilters() {
    setStatusFilter('')
    setPriorityFilter('')
    setScope('all')
    setFrom('')
    setTo('')
    setQDraft('')
    setQ('')
    setPage(1)
  }

  function applyKpiScope(next: typeof scope, status = '') {
    setScope(next)
    setStatusFilter(status)
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Workshop</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">{isJobCards ? 'Shop floor' : 'Register'}</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              {isJobCards ? 'Job cards' : 'Work orders'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              {isJobCards
                ? 'Active bay jobs from check-in to ready — prioritize open work, overdue promises, and vehicle handover.'
                : 'Full work-order register — every job from draft through delivery, billing, and close-out.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Link to={isJobCards ? '/work-orders' : '/job-cards'}>
              <Button type="button" variant="ghost">
                {isJobCards ? 'Full register' : 'Open job cards'}
              </Button>
            </Link>
            <Link to="/garage-workflow">
              <Button type="button" variant="ghost">
                Floor board
              </Button>
            </Link>
            {canManage ? (
              <Button type="button" onClick={openCreate}>
                New job card
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="Total"
          value={String(summary.total)}
          hint="All job cards"
          active={scope === 'all' && !statusFilter}
          onClick={() => applyKpiScope('all')}
        />
        <Kpi
          label="Open"
          value={String(summary.open)}
          hint="Still in workshop"
          tone="ok"
          active={scope === 'open'}
          onClick={() => applyKpiScope('open')}
        />
        <Kpi
          label="In progress"
          value={String(summary.in_progress)}
          hint="Repair underway"
          active={scope === 'in_progress'}
          onClick={() => applyKpiScope('in_progress')}
        />
        <Kpi
          label="Awaiting approval"
          value={String(summary.awaiting_approval)}
          hint="Estimate / approve"
          tone="warn"
          active={scope === 'awaiting_approval'}
          onClick={() => applyKpiScope('awaiting_approval')}
        />
        <Kpi
          label="Ready"
          value={String(summary.ready)}
          hint="Ready for delivery"
          tone="ok"
          active={statusFilter === 'ready' && scope === 'all'}
          onClick={() => applyKpiScope('all', 'ready')}
        />
        <Kpi
          label="Overdue"
          value={String(summary.overdue)}
          hint="Past promised time"
          tone={summary.overdue > 0 ? 'warn' : 'neutral'}
          active={scope === 'overdue'}
          onClick={() => applyKpiScope('overdue')}
        />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select
              className="w-48"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setScope('all')
              }}
            >
              {STATUSES.map((s) => (
                <option key={s.value || 'all'} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Priority</label>
            <Select className="w-40" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              {PRIORITIES.map((p) => (
                <option key={p.value || 'all'} value={p.value}>
                  {p.label}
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
              className="w-56"
              placeholder="WO #, customer, plate…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(1)}>
            Apply
          </Button>
          <Button type="button" variant="ghost" onClick={resetFilters}>
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">
              {isJobCards ? 'Open job cards' : 'Work order register'}
            </h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} job card${meta.total === 1 ? '' : 's'}`}
              {scope !== 'all' ? ` · ${statusLabel(scope)} filter` : null}
            </p>
          </div>
          {!canManage ? (
            <p className="text-xs text-ink-muted">You need work_orders.manage to create or update job cards.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No job cards found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || statusFilter || priorityFilter || from || to
                ? 'Try adjusting filters, or reset to see the full workshop board.'
                : canManage
                  ? 'Create a walk-in job card, or check in a vehicle from appointments.'
                  : 'Ask reception or advisors to open job cards for this garage.'}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {canManage && !q && !statusFilter && !priorityFilter && !from && !to ? (
                <Button type="button" onClick={openCreate}>
                  New job card
                </Button>
              ) : null}
              <Link to="/appointments">
                <Button type="button" variant="secondary">
                  Appointments
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <Table headers={['Job card', 'Customer', 'Vehicle', 'Status', 'Priority', 'Promised']}>
              {rows.map((w) => (
                <tr key={w.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm">
                    <Link className="font-semibold text-brand hover:underline" to={`/work-orders/${w.uuid}`}>
                      {w.wo_number}
                    </Link>
                    {w.complaint ? (
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">{w.complaint}</p>
                    ) : null}
                    {w.created_at ? (
                      <p className="text-[11px] text-ink-muted">Opened {when(w.created_at)}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{w.customer?.display_name || '—'}</p>
                    {w.customer?.phone ? <p className="text-[11px] text-ink-muted">{w.customer.phone}</p> : null}
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-mono text-xs font-semibold">{w.vehicle?.plate_no || '—'}</p>
                    <p className="text-[11px] text-ink-muted">
                      {[w.vehicle?.make, w.vehicle?.model].filter(Boolean).join(' ') || '—'}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={statusTone(w.status)}>{statusLabel(w.status)}</Badge>
                    {w.is_overdue ? (
                      <p className="mt-1 text-[11px] font-semibold text-danger">Overdue</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={priorityTone(w.priority)}>{statusLabel(w.priority)}</Badge>
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">
                    {w.promised_at ? when(w.promised_at) : '—'}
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
        title="New job card"
        onClose={() => {
          if (busy) return
          setOpen(false)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={(e) => void onCreate(e)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Customer" required error={fieldErrors.customer_uuid}>
              <Select
                disabled={busy}
                invalid={Boolean(fieldErrors.customer_uuid)}
                value={form.customer_uuid}
                onChange={(e) => setForm({ ...form, customer_uuid: e.target.value, vehicle_uuid: '' })}
              >
                <option value="">Select customer…</option>
                {customers.map((c) => (
                  <option key={c.uuid} value={c.uuid}>
                    {c.display_name}
                    {c.phone ? ` · ${c.phone}` : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Vehicle" required error={fieldErrors.vehicle_uuid}>
              <Select
                disabled={busy || !form.customer_uuid}
                invalid={Boolean(fieldErrors.vehicle_uuid)}
                value={form.vehicle_uuid}
                onChange={(e) => setForm({ ...form, vehicle_uuid: e.target.value })}
              >
                <option value="">{form.customer_uuid ? 'Select vehicle…' : 'Select customer first'}</option>
                {vehicles.map((v) => (
                  <option key={v.uuid} value={v.uuid}>
                    {v.plate_no}
                    {[v.make, v.model].filter(Boolean).length
                      ? ` — ${[v.make, v.model].filter(Boolean).join(' ')}`
                      : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority">
              <Select
                disabled={busy}
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </Field>
            <Field label="Odometer in" hint="Optional">
              <Input
                type="number"
                disabled={busy}
                value={form.odometer_in}
                onChange={(e) => setForm({ ...form, odometer_in: e.target.value })}
                placeholder="e.g. 45200"
              />
            </Field>
            <Field label="Promised at" hint="Optional delivery promise">
              <Input
                type="datetime-local"
                disabled={busy}
                value={form.promised_at}
                onChange={(e) => setForm({ ...form, promised_at: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Complaint / concern">
            <TextArea
              rows={3}
              disabled={busy}
              value={form.complaint}
              onChange={(e) => setForm({ ...form, complaint: e.target.value })}
              placeholder="Customer complaint, advisor notes for the bay…"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Creating…' : 'Create job card'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone = 'neutral',
  active,
  onClick,
}: {
  label: string
  value: string
  hint: string
  tone?: 'neutral' | 'ok' | 'warn'
  active?: boolean
  onClick?: () => void
}) {
  const ring =
    tone === 'ok'
      ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white'
      : tone === 'warn'
        ? 'border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white'
        : 'border-line bg-panel'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:shadow-sm ${ring} ${
        active ? 'ring-2 ring-brand/35' : ''
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </button>
  )
}
