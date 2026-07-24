import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Appointment } from '../api/types'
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
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { statusLabel, when } from '../lib/format'

type ViewMode = 'month' | 'week' | 'day'

type CalendarPayload = {
  from: string
  to: string
  status?: string | null
  summary: {
    total: number
    requested: number
    confirmed: number
    checked_in: number
    cancelled: number
    completed: number
    no_show: number
    by_date: Record<string, number>
  }
  appointments: Appointment[]
}

type CheckInForm = { odometer_in: string; complaint: string }

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const STATUSES = [
  { value: '', label: 'All statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'checked_in', label: 'Checked in' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'completed', label: 'Completed' },
  { value: 'no_show', label: 'No show' },
]

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function toDateKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function parseDateKey(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function startOfWeek(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - x.getDay())
  return x
}

function addDays(d: Date, n: number) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() + n)
  return x
}

function monthLabel(d: Date) {
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

function dayLabel(d: Date) {
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })
}

function weekLabel(start: Date) {
  const end = addDays(start, 6)
  const sameMonth = start.getMonth() === end.getMonth()
  if (sameMonth) {
    return `${start.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })} – ${end.getDate()}, ${end.getFullYear()}`
  }
  return `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
}

function timeLabel(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function statusChipClass(status: string) {
  switch (status) {
    case 'confirmed':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800'
    case 'requested':
      return 'border-amber-200 bg-amber-50 text-amber-900'
    case 'checked_in':
      return 'border-brand/30 bg-orange-50 text-ink'
    case 'cancelled':
    case 'no_show':
      return 'border-red-200 bg-red-50 text-red-800'
    case 'completed':
      return 'border-slate-200 bg-slate-100 text-slate-700'
    default:
      return 'border-line bg-white text-ink'
  }
}

function rangeFor(view: ViewMode, cursor: Date): { from: string; to: string } {
  if (view === 'month') {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0)
    const gridStart = startOfWeek(first)
    const gridEnd = addDays(startOfWeek(last), 6)
    return { from: toDateKey(gridStart), to: toDateKey(gridEnd) }
  }
  if (view === 'week') {
    const start = startOfWeek(cursor)
    return { from: toDateKey(start), to: toDateKey(addDays(start, 6)) }
  }
  const key = toDateKey(cursor)
  return { from: key, to: key }
}

export function AppointmentCalendarPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('appointments.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [view, setView] = useState<ViewMode>('week')
  const [cursor, setCursor] = useState(() => new Date())
  const [statusFilter, setStatusFilter] = useState('')
  const [rows, setRows] = useState<Appointment[]>([])
  const [summary, setSummary] = useState<CalendarPayload['summary']>({
    total: 0,
    requested: 0,
    confirmed: 0,
    checked_in: 0,
    cancelled: 0,
    completed: 0,
    no_show: 0,
    by_date: {},
  })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [pendingAction, setPendingAction] = useState<{
    appointment: Appointment
    action: 'confirm' | 'cancel'
  } | null>(null)
  const [checkInFor, setCheckInFor] = useState<Appointment | null>(null)
  const [checkInForm, setCheckInForm] = useState<CheckInForm>({ odometer_in: '', complaint: '' })

  const range = useMemo(() => rangeFor(view, cursor), [view, cursor])
  const todayKey = toDateKey(new Date())

  const byDate = useMemo(() => {
    const map = new Map<string, Appointment[]>()
    for (const a of rows) {
      if (!a.scheduled_start) continue
      const key = toDateKey(new Date(a.scheduled_start))
      const list = map.get(key) || []
      list.push(a)
      map.set(key, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => String(a.scheduled_start).localeCompare(String(b.scheduled_start)))
    }
    return map
  }, [rows])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiRef.current.get<CalendarPayload>('/staff/appointments/calendar', {
        from: range.from,
        to: range.to,
        ...(statusFilter ? { status: statusFilter } : {}),
      })
      setRows(Array.isArray(data.appointments) ? data.appointments : [])
      setSummary(
        data.summary || {
          total: 0,
          requested: 0,
          confirmed: 0,
          checked_in: 0,
          cancelled: 0,
          completed: 0,
          no_show: 0,
          by_date: {},
        },
      )
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load calendar')
    } finally {
      setLoading(false)
    }
  }, [range.from, range.to, statusFilter])

  useEffect(() => {
    void load()
  }, [load])

  function goToday() {
    setCursor(new Date())
  }

  function shift(delta: number) {
    setCursor((prev) => {
      if (view === 'month') return new Date(prev.getFullYear(), prev.getMonth() + delta, 1)
      if (view === 'week') return addDays(prev, delta * 7)
      return addDays(prev, delta)
    })
  }

  function openDay(key: string) {
    setCursor(parseDateKey(key))
    setView('day')
  }

  async function confirmAction() {
    if (!pendingAction || !canManage) return
    setBusy(true)
    try {
      const path =
        pendingAction.action === 'confirm'
          ? `/staff/appointments/${pendingAction.appointment.uuid}/confirm`
          : `/staff/appointments/${pendingAction.appointment.uuid}/cancel`
      await api.post(path, pendingAction.action === 'cancel' ? {} : undefined)
      setPendingAction(null)
      setSelected(null)
      setSuccess(pendingAction.action === 'confirm' ? 'Appointment confirmed.' : 'Appointment cancelled.')
      await load()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed')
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
      setCheckInForm({ odometer_in: '', complaint: '' })
      setSelected(null)
      setSuccess(
        res.work_order?.wo_number
          ? `Checked in — job card ${res.work_order.wo_number} created.`
          : 'Vehicle checked in.',
      )
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Check-in failed')
    } finally {
      setBusy(false)
    }
  }

  const titlePeriod =
    view === 'month' ? monthLabel(cursor) : view === 'week' ? weekLabel(startOfWeek(cursor)) : dayLabel(cursor)

  const monthCells = useMemo(() => {
    if (view !== 'month') return []
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    const start = startOfWeek(first)
    return Array.from({ length: 42 }, (_, i) => addDays(start, i))
  }, [view, cursor])

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursor)
    return Array.from({ length: 7 }, (_, i) => addDays(start, i))
  }, [cursor])

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Scheduling</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Calendar</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Appointment calendar
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              See arrivals by day and week — balance bay load, open any visit, and confirm or check in without leaving
              the schedule.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load()}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Link to="/appointments">
              <Button type="button" variant="secondary">
                List view
              </Button>
            </Link>
            {canManage ? (
              <Link to="/appointments">
                <Button type="button">Book appointment</Button>
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        <Kpi label="In view" value={String(summary.total)} hint="Visible range" />
        <Kpi label="Requested" value={String(summary.requested)} hint="Awaiting confirm" tone="warn" />
        <Kpi label="Confirmed" value={String(summary.confirmed)} hint="Ready for arrival" tone="ok" />
        <Kpi label="Checked in" value={String(summary.checked_in)} hint="On the floor" />
        <Kpi label="Cancelled" value={String(summary.cancelled)} hint="Not proceeding" />
        <Kpi label="Completed" value={String(summary.completed + summary.no_show)} hint="Done / no-show" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => shift(-1)} aria-label="Previous">
              ←
            </Button>
            <Button type="button" variant="ghost" onClick={goToday}>
              Today
            </Button>
            <Button type="button" variant="ghost" onClick={() => shift(1)} aria-label="Next">
              →
            </Button>
            <h2 className="ml-1 font-display text-lg font-semibold text-ink">{titlePeriod}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-line bg-surface p-0.5">
              {(['month', 'week', 'day'] as ViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setView(mode)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    view === mode ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {STATUSES.map((s) => (
                <option key={s.value || 'all'} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Panel>

      {view === 'month' ? (
        <Panel className="!p-0 overflow-hidden">
          <div className="grid grid-cols-7 border-b border-line bg-surface/70">
            {WEEKDAYS.map((d) => (
              <div key={d} className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthCells.map((day) => {
              const key = toDateKey(day)
              const inMonth = day.getMonth() === cursor.getMonth()
              const items = byDate.get(key) || []
              const isToday = key === todayKey
              return (
                <div
                  key={key}
                  className={`min-h-[7.5rem] border-b border-r border-line p-2 ${
                    inMonth ? 'bg-panel' : 'bg-surface/40'
                  } ${isToday ? 'ring-2 ring-inset ring-brand/40' : ''}`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => openDay(key)}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold transition hover:opacity-90 ${
                        isToday ? 'bg-brand text-white' : inMonth ? 'text-ink hover:bg-surface' : 'text-ink-muted'
                      }`}
                      aria-label={`Open ${key}`}
                    >
                      {day.getDate()}
                    </button>
                    {items.length > 0 ? (
                      <span className="text-[10px] font-semibold text-ink-muted">{items.length}</span>
                    ) : null}
                  </div>
                  <div className="space-y-1">
                    {items.slice(0, 3).map((a) => (
                      <button
                        key={a.uuid}
                        type="button"
                        onClick={() => setSelected(a)}
                        className={`block w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[10px] font-medium ${statusChipClass(a.status)}`}
                      >
                        {timeLabel(a.scheduled_start)} {a.vehicle?.plate_no || a.customer?.display_name || 'Visit'}
                      </button>
                    ))}
                    {items.length > 3 ? (
                      <button
                        type="button"
                        onClick={() => openDay(key)}
                        className="text-[10px] font-semibold text-ink-muted hover:text-ink"
                      >
                        +{items.length - 3} more
                      </button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </Panel>
      ) : null}

      {view === 'week' ? (
        <div className="grid gap-3 lg:grid-cols-7">
          {weekDays.map((day) => {
            const key = toDateKey(day)
            const items = byDate.get(key) || []
            const isToday = key === todayKey
            return (
              <Panel
                key={key}
                className={`!p-0 overflow-hidden ${isToday ? 'ring-2 ring-brand/30' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => openDay(key)}
                  className="flex w-full items-center justify-between border-b border-line bg-surface/60 px-3 py-2.5 text-left hover:bg-surface"
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      {WEEKDAYS[day.getDay()]}
                    </p>
                    <p className={`font-display text-lg font-semibold ${isToday ? 'text-brand' : 'text-ink'}`}>
                      {day.getDate()}
                    </p>
                  </div>
                  <Badge tone={items.length ? 'brand' : 'neutral'}>{items.length}</Badge>
                </button>
                <div className="max-h-[28rem] space-y-1.5 overflow-y-auto p-2">
                  {items.length === 0 ? (
                    <p className="px-1 py-6 text-center text-xs text-ink-muted">No visits</p>
                  ) : (
                    items.map((a) => (
                      <button
                        key={a.uuid}
                        type="button"
                        onClick={() => setSelected(a)}
                        className={`w-full rounded-xl border px-2.5 py-2 text-left transition hover:shadow-sm ${statusChipClass(a.status)}`}
                      >
                        <p className="text-[11px] font-semibold">{timeLabel(a.scheduled_start)}</p>
                        <p className="truncate text-xs font-semibold">{a.customer?.display_name || '—'}</p>
                        <p className="truncate font-mono text-[10px] opacity-80">{a.vehicle?.plate_no || '—'}</p>
                      </button>
                    ))
                  )}
                </div>
              </Panel>
            )
          })}
        </div>
      ) : null}

      {view === 'day' ? (
        <Panel className="!p-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold">Day agenda</h2>
              <p className="text-sm text-ink-muted">
                {loading ? 'Loading…' : `${(byDate.get(toDateKey(cursor)) || []).length} appointment(s)`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" onClick={() => setView('week')}>
                Week view
              </Button>
              <Button type="button" variant="ghost" onClick={() => setView('month')}>
                Month view
              </Button>
            </div>
          </div>
          {(byDate.get(toDateKey(cursor)) || []).length === 0 && !loading ? (
            <div className="px-5 py-14 text-center">
              <p className="font-display text-lg font-semibold text-ink">No appointments this day</p>
              <p className="mt-1 text-sm text-ink-muted">Switch days or book a visit from the appointments list.</p>
              {canManage ? (
                <Link to="/appointments" className="mt-4 inline-block">
                  <Button type="button">Book appointment</Button>
                </Link>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {(byDate.get(toDateKey(cursor)) || []).map((a) => (
                <li key={a.uuid}>
                  <button
                    type="button"
                    onClick={() => setSelected(a)}
                    className="flex w-full flex-wrap items-start justify-between gap-3 px-5 py-4 text-left hover:bg-surface/70"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-display text-base font-semibold text-ink">{timeLabel(a.scheduled_start)}</p>
                        <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                      </div>
                      <p className="mt-1 font-semibold text-ink">{a.customer?.display_name || '—'}</p>
                      <p className="text-sm text-ink-muted">
                        <span className="font-mono text-xs font-semibold text-ink">{a.vehicle?.plate_no || '—'}</span>
                        {[a.vehicle?.make, a.vehicle?.model].filter(Boolean).length
                          ? ` · ${[a.vehicle?.make, a.vehicle?.model].filter(Boolean).join(' ')}`
                          : ''}
                      </p>
                      {a.notes ? <p className="mt-1 line-clamp-2 text-xs text-ink-muted">{a.notes}</p> : null}
                    </div>
                    {a.work_order ? (
                      <p className="text-xs text-ink-muted">
                        WO <span className="font-semibold text-brand">{a.work_order.wo_number}</span>
                      </p>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}

      <Modal
        open={Boolean(selected)}
        title="Appointment details"
        onClose={() => {
          if (busy) return
          setSelected(null)
        }}
      >
        {selected ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-surface/60 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusTone(selected.status)}>{statusLabel(selected.status)}</Badge>
                <span className="text-sm font-semibold text-ink">{when(selected.scheduled_start)}</span>
              </div>
              <p className="mt-2 font-display text-lg font-semibold text-ink">
                {selected.customer?.display_name || 'Customer'}
              </p>
              {selected.customer?.phone ? (
                <p className="text-sm text-ink-muted">{selected.customer.phone}</p>
              ) : null}
              <p className="mt-2 font-mono text-sm font-semibold">{selected.vehicle?.plate_no || '—'}</p>
              <p className="text-xs text-ink-muted">
                {[selected.vehicle?.make, selected.vehicle?.model].filter(Boolean).join(' ') || 'Vehicle'}
              </p>
              {selected.notes ? <p className="mt-3 text-sm text-ink-muted">{selected.notes}</p> : null}
              {selected.work_order ? (
                <p className="mt-3 text-sm">
                  Job card{' '}
                  <Link
                    to={`/work-orders/${selected.work_order.uuid}`}
                    className="font-semibold text-brand hover:underline"
                  >
                    {selected.work_order.wo_number}
                  </Link>
                </p>
              ) : null}
            </div>

            {canManage ? (
              <div className="flex flex-wrap gap-2">
                {selected.status === 'requested' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setPendingAction({ appointment: selected, action: 'confirm' })}
                  >
                    Confirm
                  </Button>
                ) : null}
                {['requested', 'confirmed'].includes(selected.status) ? (
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setCheckInForm({ odometer_in: '', complaint: selected.notes || '' })
                      setCheckInFor(selected)
                    }}
                  >
                    Check in
                  </Button>
                ) : null}
                {['requested', 'confirmed'].includes(selected.status) ? (
                  <Button
                    type="button"
                    variant="danger"
                    disabled={busy}
                    onClick={() => setPendingAction({ appointment: selected, action: 'cancel' })}
                  >
                    Cancel visit
                  </Button>
                ) : null}
                {selected.work_order ? (
                  <Link to={`/work-orders/${selected.work_order.uuid}`}>
                    <Button type="button" variant="ghost">
                      Open WO
                    </Button>
                  </Link>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">You need appointments.manage to update visits.</p>
            )}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(checkInFor)}
        title="Check in vehicle"
        onClose={() => {
          if (busy) return
          setCheckInFor(null)
          setCheckInForm({ odometer_in: '', complaint: '' })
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
                  setCheckInForm({ odometer_in: '', complaint: '' })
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
