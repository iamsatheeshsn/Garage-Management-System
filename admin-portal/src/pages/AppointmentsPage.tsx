import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Appointment, Customer, PageMeta, Vehicle } from '../api/types'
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
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { statusLabel, when } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  customer_uuid: string
  vehicle_uuid: string
  scheduled_start: string
  scheduled_end: string
  notes: string
}

type CheckInForm = {
  odometer_in: string
  complaint: string
}

const emptyForm = (): FormState => ({
  customer_uuid: '',
  vehicle_uuid: '',
  scheduled_start: '',
  scheduled_end: '',
  notes: '',
})

const emptyCheckIn = (): CheckInForm => ({
  odometer_in: '',
  complaint: '',
})

const STATUSES = [
  { value: '', label: 'All statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'checked_in', label: 'Checked in' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'completed', label: 'Completed' },
  { value: 'no_show', label: 'No show' },
]

export function AppointmentsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('appointments.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<Appointment[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    requested: 0,
    confirmed: 0,
    checked_in: 0,
    cancelled: 0,
    today: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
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
  const [pendingAction, setPendingAction] = useState<{
    appointment: Appointment
    action: 'confirm' | 'cancel'
  } | null>(null)
  const [checkInFor, setCheckInFor] = useState<Appointment | null>(null)
  const [checkInForm, setCheckInForm] = useState<CheckInForm>(emptyCheckIn())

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
        /* optional */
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
        const res = await apiRef.current.getPage<Appointment[]>('/staff/appointments', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          requested: res.meta.summary?.requested ?? 0,
          confirmed: res.meta.summary?.confirmed ?? 0,
          checked_in: res.meta.summary?.checked_in ?? 0,
          cancelled: res.meta.summary?.cancelled ?? 0,
          today: res.meta.summary?.today ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load appointments')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, from, to, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, from, to])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, from, to])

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
      scheduled_start: [required(form.scheduled_start, 'Scheduled start')],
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
      await api.post('/staff/appointments', {
        customer_uuid: form.customer_uuid,
        vehicle_uuid: form.vehicle_uuid,
        scheduled_start: form.scheduled_start,
        scheduled_end: form.scheduled_end || null,
        notes: form.notes.trim() || null,
      })
      setOpen(false)
      setForm(emptyForm())
      setFieldErrors({})
      setSuccess('Appointment booked successfully.')
      await load(1)
      setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Create failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmAction() {
    if (!pendingAction) return
    const { appointment, action } = pendingAction
    setBusy(true)
    try {
      await api.post(`/staff/appointments/${appointment.uuid}/${action}`)
      setSuccess(action === 'confirm' ? 'Appointment confirmed.' : 'Appointment cancelled.')
      setPendingAction(null)
      await load(page)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  async function submitCheckIn(e: FormEvent) {
    e.preventDefault()
    if (!checkInFor || !canManage) return
    setBusy(true)
    try {
      const res = await api.post<{
        appointment: Appointment
        work_order: { uuid: string; wo_number: string; status: string }
      }>(`/staff/appointments/${checkInFor.uuid}/check-in`, {
        odometer_in: checkInForm.odometer_in !== '' ? Number(checkInForm.odometer_in) : null,
        complaint: checkInForm.complaint.trim() || null,
      })
      setCheckInFor(null)
      setCheckInForm(emptyCheckIn())
      setSuccess(
        res.work_order?.wo_number
          ? `Checked in — job card ${res.work_order.wo_number} created.`
          : 'Vehicle checked in.',
      )
      await load(page)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Check-in failed')
    } finally {
      setBusy(false)
    }
  }

  function resetFilters() {
    setStatusFilter('')
    setFrom('')
    setTo('')
    setQDraft('')
    setQ('')
    setPage(1)
  }

  function filterToday() {
    const today = new Date()
    const y = today.getFullYear()
    const m = String(today.getMonth() + 1).padStart(2, '0')
    const d = String(today.getDate()).padStart(2, '0')
    const iso = `${y}-${m}-${d}`
    setFrom(iso)
    setTo(iso)
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Scheduling</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Front desk</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Appointments
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Book, confirm, and check in vehicles — turn scheduled visits into job cards for the workshop floor.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Button type="button" variant="ghost" onClick={filterToday}>
              Today
            </Button>
            {canManage ? (
              <Button type="button" onClick={openCreate}>
                New appointment
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Total" value={String(summary.total)} hint="All appointments" />
        <Kpi label="Today" value={String(summary.today)} hint="Scheduled today" tone="ok" />
        <Kpi label="Requested" value={String(summary.requested)} hint="Awaiting confirm" tone="warn" />
        <Kpi label="Confirmed" value={String(summary.confirmed)} hint="Ready for arrival" />
        <Kpi label="Checked in" value={String(summary.checked_in)} hint="On the floor" tone="ok" />
        <Kpi label="Cancelled" value={String(summary.cancelled)} hint="Not proceeding" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Status
            </label>
            <Select className="w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {STATUSES.map((s) => (
                <option key={s.value || 'all'} value={s.value}>
                  {s.label}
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
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Search
            </label>
            <Input
              className="w-56"
              placeholder="Customer, plate, notes…"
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
            <h2 className="font-display text-lg font-semibold">Appointment board</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} appointment${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          {!canManage ? (
            <p className="text-xs text-ink-muted">You need appointments.manage to book or update visits.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No appointments found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || statusFilter || from || to
                ? 'Try adjusting filters, or reset to see the full schedule.'
                : canManage
                  ? 'Book the first visit to start filling today’s bay capacity.'
                  : 'Ask reception to schedule appointments for this garage.'}
            </p>
            {canManage && !q && !statusFilter && !from && !to ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                New appointment
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['When', 'Customer', 'Vehicle', 'Status', '']}>
              {rows.map((a) => (
                <tr key={a.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold text-ink">{when(a.scheduled_start)}</p>
                    {a.scheduled_end ? (
                      <p className="text-[11px] text-ink-muted">Until {when(a.scheduled_end)}</p>
                    ) : null}
                    {a.notes ? <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">{a.notes}</p> : null}
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{a.customer?.display_name || '—'}</p>
                    {a.customer?.phone ? <p className="text-[11px] text-ink-muted">{a.customer.phone}</p> : null}
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-mono text-xs font-semibold">{a.vehicle?.plate_no || '—'}</p>
                    <p className="text-[11px] text-ink-muted">
                      {[a.vehicle?.make, a.vehicle?.model].filter(Boolean).join(' ') || '—'}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                    {a.work_order ? (
                      <p className="mt-1 text-[11px] text-ink-muted">
                        WO{' '}
                        <Link to={`/work-orders/${a.work_order.uuid}`} className="font-semibold text-brand hover:underline">
                          {a.work_order.wo_number}
                        </Link>
                      </p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    {canManage ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {a.status === 'requested' ? (
                          <Button
                            type="button"
                            variant="secondary"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingAction({ appointment: a, action: 'confirm' })}
                          >
                            Confirm
                          </Button>
                        ) : null}
                        {['requested', 'confirmed'].includes(a.status) ? (
                          <Button
                            type="button"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => {
                              setCheckInForm({
                                odometer_in: '',
                                complaint: a.notes || '',
                              })
                              setCheckInFor(a)
                            }}
                          >
                            Check in
                          </Button>
                        ) : null}
                        {['requested', 'confirmed'].includes(a.status) ? (
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingAction({ appointment: a, action: 'cancel' })}
                          >
                            Cancel
                          </Button>
                        ) : null}
                        {a.work_order ? (
                          <Link
                            to={`/work-orders/${a.work_order.uuid}`}
                            className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface"
                          >
                            Open WO
                          </Link>
                        ) : null}
                      </div>
                    ) : null}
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
        title="New appointment"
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
            <Field label="Scheduled start" required error={fieldErrors.scheduled_start}>
              <Input
                type="datetime-local"
                disabled={busy}
                invalid={Boolean(fieldErrors.scheduled_start)}
                value={form.scheduled_start}
                onChange={(e) => setForm({ ...form, scheduled_start: e.target.value })}
              />
            </Field>
            <Field label="Scheduled end" hint="Optional">
              <Input
                type="datetime-local"
                disabled={busy}
                value={form.scheduled_end}
                onChange={(e) => setForm({ ...form, scheduled_end: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Notes / complaint">
            <TextArea
              rows={3}
              disabled={busy}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Reason for visit, advisor notes…"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Booking…' : 'Book appointment'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(checkInFor)}
        title="Check in vehicle"
        onClose={() => {
          if (busy) return
          setCheckInFor(null)
          setCheckInForm(emptyCheckIn())
        }}
      >
        {checkInFor ? (
          <form className="space-y-4" onSubmit={(e) => void submitCheckIn(e)}>
            <p className="text-sm text-ink-muted">
              Check in{' '}
              <span className="font-mono font-semibold text-ink">{checkInFor.vehicle?.plate_no || 'vehicle'}</span> for{' '}
              <span className="font-semibold text-ink">{checkInFor.customer?.display_name || 'customer'}</span>. A job
              card will be created automatically.
            </p>
            <Field label="Odometer in">
              <Input
                type="number"
                disabled={busy}
                value={checkInForm.odometer_in}
                onChange={(e) => setCheckInForm({ ...checkInForm, odometer_in: e.target.value })}
                placeholder="e.g. 45200"
              />
            </Field>
            <Field label="Complaint / notes">
              <TextArea
                rows={3}
                disabled={busy}
                value={checkInForm.complaint}
                onChange={(e) => setCheckInForm({ ...checkInForm, complaint: e.target.value })}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setCheckInFor(null)
                  setCheckInForm(emptyCheckIn())
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? 'Checking in…' : 'Check in'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.action === 'confirm' ? 'Confirm appointment?' : 'Cancel appointment?'}
        message={
          pendingAction?.action === 'confirm'
            ? `Confirm the visit for ${pendingAction.appointment.customer?.display_name || 'this customer'} (${pendingAction.appointment.vehicle?.plate_no || 'vehicle'})?`
            : `Cancel the appointment for ${pendingAction?.appointment.customer?.display_name || 'this customer'}? They will need a new booking.`
        }
        confirmLabel={pendingAction?.action === 'confirm' ? 'Confirm' : 'Cancel appointment'}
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
