import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { BranchRef, PageMeta, StaffMember, StaffShift } from '../api/types'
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
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  branch_uuid: string
  staff_user_uuid: string
  shift_date: string
  start_time: string
  end_time: string
  break_minutes: string
  status: string
  notes: string
}

const STATUSES = [
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'no_show', label: 'No show' },
]

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function emptyForm(branchUuid = '', staffUuid = ''): FormState {
  return {
    branch_uuid: branchUuid,
    staff_user_uuid: staffUuid,
    shift_date: todayStr(),
    start_time: '09:00',
    end_time: '18:00',
    break_minutes: '60',
    status: 'scheduled',
    notes: '',
  }
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'scheduled') return 'brand'
  if (status === 'completed') return 'ok'
  if (status === 'cancelled') return 'neutral'
  if (status === 'no_show') return 'danger'
  return 'neutral'
}

function statusLabel(status: string) {
  return STATUSES.find((s) => s.value === status)?.label || status
}

export function ShiftsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('users.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<StaffShift[]>([])
  const [staff, setStaff] = useState<StaffMember[]>([])
  const [branches, setBranches] = useState<BranchRef[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    scheduled: 0,
    completed: 0,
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
  const [branchFilter, setBranchFilter] = useState('')
  const [staffFilter, setStaffFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<StaffShift | null>(null)
  const [pendingDelete, setPendingDelete] = useState<StaffShift | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const [b, u] = await Promise.all([
          apiRef.current.getPage<BranchRef[]>('/staff/branches', { page: 1, per_page: 100 }),
          apiRef.current.getPage<StaffMember[]>('/staff/users', { page: 1, per_page: 100, status: 'active' }),
        ])
        setBranches(Array.isArray(b.data) ? b.data : [])
        setStaff(Array.isArray(u.data) ? u.data : [])
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load options')
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<StaffShift[]>('/staff/shifts', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(branchFilter ? { branch_uuid: branchFilter } : {}),
          ...(staffFilter ? { staff_user_uuid: staffFilter } : {}),
          ...(dateFrom ? { date_from: dateFrom } : {}),
          ...(dateTo ? { date_to: dateTo } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          scheduled: res.meta.summary?.scheduled ?? 0,
          completed: res.meta.summary?.completed ?? 0,
          cancelled: res.meta.summary?.cancelled ?? 0,
          today: res.meta.summary?.today ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load shifts')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, branchFilter, staffFilter, dateFrom, dateTo, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, branchFilter, staffFilter, dateFrom, dateTo])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, branchFilter, staffFilter, dateFrom, dateTo])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm(branches[0]?.uuid || '', staff[0]?.uuid || ''))
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(row: StaffShift) {
    setEditing(row)
    setForm({
      branch_uuid: row.branch?.uuid || '',
      staff_user_uuid: row.staff_user?.uuid || '',
      shift_date: row.shift_date,
      start_time: row.start_time?.slice(0, 5) || '09:00',
      end_time: row.end_time?.slice(0, 5) || '18:00',
      break_minutes: String(row.break_minutes ?? 0),
      status: row.status,
      notes: row.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    const errs = collectErrors({
      branch_uuid: [required(form.branch_uuid, 'Branch')],
      staff_user_uuid: [required(form.staff_user_uuid, 'Staff member')],
      shift_date: [required(form.shift_date, 'Date')],
      start_time: [required(form.start_time, 'Start time')],
      end_time: [required(form.end_time, 'End time')],
    })
    if (form.start_time && form.end_time && form.end_time <= form.start_time) {
      errs.end_time = 'End time must be after start time.'
    }
    return errs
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
      staff_user_uuid: form.staff_user_uuid,
      shift_date: form.shift_date,
      start_time: form.start_time,
      end_time: form.end_time,
      break_minutes: Number(form.break_minutes) || 0,
      status: form.status,
      notes: form.notes.trim() || null,
    }
    try {
      if (editing) {
        await api.put(`/staff/shifts/${editing.uuid}`, payload)
        setSuccess('Shift updated.')
      } else {
        await api.post('/staff/shifts', payload)
        setSuccess('Shift scheduled.')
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

  async function setStatus(row: StaffShift, status: string) {
    if (!canManage) return
    setBusy(true)
    try {
      await api.put(`/staff/shifts/${row.uuid}`, { status })
      setSuccess(`Shift marked ${statusLabel(status).toLowerCase()}.`)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/shifts/${pendingDelete.uuid}`)
      setSuccess('Shift deleted.')
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">People</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Scheduling</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Shift management
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Plan and track staff shifts by branch — schedule coverage, adjust times, and mark completed or cancelled
              shifts.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/team" className="font-medium text-brand hover:underline">
                Employees
              </Link>
              {' · '}
              <Link to="/staff/attendance" className="font-medium text-brand hover:underline">
                Attendance
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canManage ? (
              <Button type="button" onClick={openCreate}>
                Schedule shift
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="All shifts" value={String(summary.total)} hint="In filter scope" />
        <Kpi label="Today" value={String(summary.today)} hint="On calendar today" tone="warn" />
        <Kpi label="Scheduled" value={String(summary.scheduled)} hint="Upcoming coverage" tone="ok" />
        <Kpi label="Completed" value={String(summary.completed)} hint="Finished shifts" />
        <Kpi label="Cancelled" value={String(summary.cancelled)} hint="Not worked" />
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
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Staff</label>
            <Select className="w-48" value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)}>
              <option value="">All staff</option>
              {staff.map((s) => (
                <option key={s.uuid} value={s.uuid}>
                  {s.name}
                </option>
              ))}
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
              className="w-48"
              placeholder="Staff name…"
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
              setStaffFilter('')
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
            <h2 className="font-display text-lg font-semibold">Shift roster</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} shift${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No shifts scheduled</p>
            <p className="mt-1 text-sm text-ink-muted">Create a shift for today or clear filters.</p>
            {canManage ? (
              <Button className="mt-4" type="button" onClick={openCreate}>
                Schedule shift
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Date', 'Staff', 'Branch', 'Hours', 'Break', 'Status', '']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5 font-semibold">{row.shift_date}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{row.staff_user?.name || '—'}</p>
                    <p className="text-xs text-ink-muted">{row.staff_user?.email}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm text-ink-muted">
                    {row.branch ? row.branch.code : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    {row.start_time} – {row.end_time}
                  </td>
                  <td className="px-3 py-2.5 text-sm text-ink-muted">{row.break_minutes} min</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {canManage ? (
                      <div className="flex flex-wrap justify-end gap-1">
                        {row.status === 'scheduled' ? (
                          <>
                            <Button
                              className="!px-2 !py-1 text-xs"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => void setStatus(row, 'completed')}
                            >
                              Complete
                            </Button>
                            <Button
                              className="!px-2 !py-1 text-xs"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => void setStatus(row, 'cancelled')}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : null}
                        <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openEdit(row)}>
                          Edit
                        </Button>
                        <Button
                          className="!px-2 !py-1 text-xs"
                          variant="ghost"
                          onClick={() => setPendingDelete(row)}
                        >
                          Delete
                        </Button>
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
            />
          </>
        )}
      </Panel>

      <Modal
        open={open}
        title={editing ? 'Edit shift' : 'Schedule shift'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSave} noValidate>
          <Field label="Staff member" required error={fieldErrors.staff_user_uuid}>
            <Select
              value={form.staff_user_uuid}
              onChange={(e) => {
                setForm({ ...form, staff_user_uuid: e.target.value })
                setFieldErrors((f) => ({ ...f, staff_user_uuid: '' }))
              }}
            >
              <option value="">Select staff…</option>
              {staff.map((s) => (
                <option key={s.uuid} value={s.uuid}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Branch" required error={fieldErrors.branch_uuid}>
            <Select
              value={form.branch_uuid}
              onChange={(e) => {
                setForm({ ...form, branch_uuid: e.target.value })
                setFieldErrors((f) => ({ ...f, branch_uuid: '' }))
              }}
            >
              <option value="">Select branch…</option>
              {branches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date" required error={fieldErrors.shift_date}>
            <Input
              type="date"
              value={form.shift_date}
              onChange={(e) => {
                setForm({ ...form, shift_date: e.target.value })
                setFieldErrors((f) => ({ ...f, shift_date: '' }))
              }}
            />
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Start" required error={fieldErrors.start_time}>
            <Input
              type="time"
              value={form.start_time}
              onChange={(e) => {
                setForm({ ...form, start_time: e.target.value })
                setFieldErrors((f) => ({ ...f, start_time: '', end_time: '' }))
              }}
            />
          </Field>
          <Field label="End" required error={fieldErrors.end_time}>
            <Input
              type="time"
              value={form.end_time}
              onChange={(e) => {
                setForm({ ...form, end_time: e.target.value })
                setFieldErrors((f) => ({ ...f, end_time: '' }))
              }}
            />
          </Field>
          <Field label="Break (minutes)">
            <Input
              type="number"
              min={0}
              max={480}
              value={form.break_minutes}
              onChange={(e) => setForm({ ...form, break_minutes: e.target.value })}
            />
          </Field>
          <div className="md:col-span-2">
            <Field label="Notes">
              <TextArea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Field>
          </div>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Schedule shift'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete shift?"
        message={`Remove the ${pendingDelete?.shift_date || ''} shift for ${pendingDelete?.staff_user?.name || 'this staff member'}?`}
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
