import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { BranchRef, PageMeta, StaffAttendance, StaffMember } from '../api/types'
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
  attendance_date: string
  status: string
  check_in_at: string
  check_out_at: string
  notes: string
}

const STATUSES = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'half_day', label: 'Half day' },
  { value: 'absent', label: 'Absent' },
  { value: 'on_leave', label: 'On leave' },
]

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function emptyForm(branchUuid = '', staffUuid = ''): FormState {
  return {
    branch_uuid: branchUuid,
    staff_user_uuid: staffUuid,
    attendance_date: todayStr(),
    status: 'present',
    check_in_at: '',
    check_out_at: '',
    notes: '',
  }
}

function toLocalInput(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromLocalInput(v: string) {
  if (!v.trim()) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function formatTime(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'present') return 'ok'
  if (status === 'late' || status === 'half_day') return 'warn'
  if (status === 'absent') return 'danger'
  if (status === 'on_leave') return 'brand'
  return 'neutral'
}

function statusLabel(status: string) {
  return STATUSES.find((s) => s.value === status)?.label || status
}

export function AttendancePage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('users.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<StaffAttendance[]>([])
  const [staff, setStaff] = useState<StaffMember[]>([])
  const [branches, setBranches] = useState<BranchRef[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    present: 0,
    absent: 0,
    late: 0,
    on_leave: 0,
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
  const [editing, setEditing] = useState<StaffAttendance | null>(null)
  const [pendingDelete, setPendingDelete] = useState<StaffAttendance | null>(null)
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
        const res = await apiRef.current.getPage<StaffAttendance[]>('/staff/attendance', {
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
          present: res.meta.summary?.present ?? 0,
          absent: res.meta.summary?.absent ?? 0,
          late: res.meta.summary?.late ?? 0,
          on_leave: res.meta.summary?.on_leave ?? 0,
          today: res.meta.summary?.today ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load attendance')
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

  function openEdit(row: StaffAttendance) {
    setEditing(row)
    setForm({
      branch_uuid: row.branch?.uuid || '',
      staff_user_uuid: row.staff_user?.uuid || '',
      attendance_date: row.attendance_date,
      status: row.status,
      check_in_at: toLocalInput(row.check_in_at),
      check_out_at: toLocalInput(row.check_out_at),
      notes: row.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      branch_uuid: [required(form.branch_uuid, 'Branch')],
      staff_user_uuid: [required(form.staff_user_uuid, 'Staff member')],
      attendance_date: [required(form.attendance_date, 'Date')],
      status: [required(form.status, 'Status')],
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
      staff_user_uuid: form.staff_user_uuid,
      attendance_date: form.attendance_date,
      status: form.status,
      check_in_at: fromLocalInput(form.check_in_at),
      check_out_at: fromLocalInput(form.check_out_at),
      notes: form.notes.trim() || null,
    }
    try {
      if (editing) {
        await api.put(`/staff/attendance/${editing.uuid}`, payload)
        setSuccess('Attendance record updated.')
      } else {
        await api.post('/staff/attendance', payload)
        setSuccess('Attendance recorded.')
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

  async function confirmDelete() {
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/attendance/${pendingDelete.uuid}`)
      setSuccess('Attendance record deleted.')
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  async function quickCheckOut(row: StaffAttendance) {
    if (!canManage) return
    setBusy(true)
    try {
      await api.put(`/staff/attendance/${row.uuid}`, {
        check_out_at: new Date().toISOString(),
        status: row.status === 'absent' ? 'present' : row.status,
      })
      setSuccess(`Checked out ${row.staff_user?.name || 'staff'}.`)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Check-out failed')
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
              <Badge tone="neutral">Time tracking</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Attendance
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Record daily check-in and check-out, mark absences and leave, and review attendance by branch and date.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/team" className="font-medium text-brand hover:underline">
                Employees
              </Link>
              {' · '}
              <Link to="/staff/shifts" className="font-medium text-brand hover:underline">
                Shift management
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canManage ? (
              <Button type="button" onClick={openCreate}>
                Record attendance
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Records" value={String(summary.total)} hint="In filter scope" />
        <Kpi label="Today" value={String(summary.today)} hint="Logged today" tone="warn" />
        <Kpi label="Present" value={String(summary.present)} hint="On site" tone="ok" />
        <Kpi label="Late" value={String(summary.late)} hint="Arrived late" tone="warn" />
        <Kpi label="Absent" value={String(summary.absent)} hint="Not present" />
        <Kpi label="On leave" value={String(summary.on_leave)} hint="Approved leave" />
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
            <h2 className="font-display text-lg font-semibold">Attendance log</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} record${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No attendance yet</p>
            <p className="mt-1 text-sm text-ink-muted">Record check-ins for today or adjust your filters.</p>
            {canManage ? (
              <Button className="mt-4" type="button" onClick={openCreate}>
                Record attendance
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Date', 'Staff', 'Branch', 'Status', 'Check-in', 'Check-out', '']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5 font-semibold">{row.attendance_date}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{row.staff_user?.name || '—'}</p>
                    <p className="text-xs text-ink-muted">{row.staff_user?.email}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm text-ink-muted">
                    {row.branch ? `${row.branch.code}` : '—'}
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-sm">{formatTime(row.check_in_at)}</td>
                  <td className="px-3 py-2.5 text-sm">{formatTime(row.check_out_at)}</td>
                  <td className="px-3 py-2.5 text-right">
                    {canManage ? (
                      <div className="flex flex-wrap justify-end gap-1">
                        {row.check_in_at && !row.check_out_at ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void quickCheckOut(row)}
                          >
                            Check out
                          </Button>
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
        title={editing ? 'Edit attendance' : 'Record attendance'}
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
          <Field label="Date" required error={fieldErrors.attendance_date}>
            <Input
              type="date"
              value={form.attendance_date}
              onChange={(e) => {
                setForm({ ...form, attendance_date: e.target.value })
                setFieldErrors((f) => ({ ...f, attendance_date: '' }))
              }}
            />
          </Field>
          <Field label="Status" required error={fieldErrors.status}>
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Check-in">
            <Input
              type="datetime-local"
              value={form.check_in_at}
              onChange={(e) => setForm({ ...form, check_in_at: e.target.value })}
            />
          </Field>
          <Field label="Check-out">
            <Input
              type="datetime-local"
              value={form.check_out_at}
              onChange={(e) => setForm({ ...form, check_out_at: e.target.value })}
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
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Save record'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete attendance record?"
        message={`Remove the ${pendingDelete?.attendance_date || ''} record for ${pendingDelete?.staff_user?.name || 'this staff member'}?`}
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
