import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { BranchRef } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  Panel,
  Select,
  SuccessBanner,
  Table,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'

type DayHours = {
  weekday: number
  label: string
  is_open: boolean
  opens_at: string | null
  closes_at: string | null
}

type HolidayRow = {
  uuid: string
  holiday_date: string
  name: string
  is_past?: boolean
}

type HoursPayload = {
  branch: BranchRef & { timezone?: string | null; status?: string }
  hours: DayHours[]
  holidays: HolidayRow[]
  configured: boolean
  summary: {
    open_days: number
    closed_days: number
    holidays_total: number
    holidays_upcoming: number
  }
}

const PRESET_WEEKDAY: DayHours[] = [
  { weekday: 1, label: 'Monday', is_open: true, opens_at: '09:00', closes_at: '18:00' },
  { weekday: 2, label: 'Tuesday', is_open: true, opens_at: '09:00', closes_at: '18:00' },
  { weekday: 3, label: 'Wednesday', is_open: true, opens_at: '09:00', closes_at: '18:00' },
  { weekday: 4, label: 'Thursday', is_open: true, opens_at: '09:00', closes_at: '18:00' },
  { weekday: 5, label: 'Friday', is_open: true, opens_at: '09:00', closes_at: '18:00' },
  { weekday: 6, label: 'Saturday', is_open: true, opens_at: '09:00', closes_at: '13:00' },
  { weekday: 0, label: 'Sunday', is_open: false, opens_at: null, closes_at: null },
]

function emptySummary() {
  return { open_days: 0, closed_days: 7, holidays_total: 0, holidays_upcoming: 0 }
}

export function WorkingHoursPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canWrite = hasPermission('tenants.settings')
  const { success, setSuccess } = useSuccessMessage()

  const [branches, setBranches] = useState<BranchRef[]>([])
  const [branchUuid, setBranchUuid] = useState('')
  const [hours, setHours] = useState<DayHours[]>(PRESET_WEEKDAY)
  const [holidays, setHolidays] = useState<HolidayRow[]>([])
  const [summary, setSummary] = useState(emptySummary())
  const [configured, setConfigured] = useState(false)
  const [branchMeta, setBranchMeta] = useState<HoursPayload['branch'] | null>(null)
  const [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [holidayForm, setHolidayForm] = useState({ holiday_date: '', name: '' })
  const [pendingDelete, setPendingDelete] = useState<HolidayRow | null>(null)

  const loadBranches = useCallback(async () => {
    const res = await apiRef.current.getPage<BranchRef[]>('/staff/branches', { per_page: 100 })
    const list = Array.isArray(res.data) ? res.data : []
    setBranches(list)
    return list
  }, [])

  const loadHours = useCallback(async (uuid: string) => {
    setLoading(true)
    try {
      const data = await apiRef.current.get<HoursPayload>('/staff/working-hours', {
        branch_uuid: uuid || undefined,
      })
      setBranchUuid(data.branch.uuid)
      setBranchMeta(data.branch)
      setHours(data.hours)
      setHolidays(data.holidays)
      setSummary(data.summary ?? emptySummary())
      setConfigured(Boolean(data.configured))
      setDirty(false)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load working hours')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void (async () => {
      try {
        const list = await loadBranches()
        const first = list[0]?.uuid || ''
        if (first) await loadHours(first)
        else {
          setLoading(false)
          setError('Add a branch before configuring working hours.')
        }
      } catch (e) {
        setLoading(false)
        setError(e instanceof ApiError ? e.message : 'Failed to load branches')
      }
    })()
  }, [loadBranches, loadHours])

  function updateDay(weekday: number, patch: Partial<DayHours>) {
    setHours((prev) =>
      prev.map((d) => {
        if (d.weekday !== weekday) return d
        const next = { ...d, ...patch }
        if (patch.is_open === true && !next.opens_at) {
          next.opens_at = '09:00'
          next.closes_at = next.closes_at || '18:00'
        }
        if (patch.is_open === false) {
          next.opens_at = null
          next.closes_at = null
        }
        return next
      }),
    )
    setDirty(true)
  }

  function applyPreset(kind: 'standard' | 'weekdays' | 'closed') {
    if (kind === 'standard') {
      setHours(PRESET_WEEKDAY.map((d) => ({ ...d })))
    } else if (kind === 'weekdays') {
      setHours(
        PRESET_WEEKDAY.map((d) =>
          d.weekday >= 1 && d.weekday <= 5
            ? { ...d, is_open: true, opens_at: '09:00', closes_at: '18:00' }
            : { ...d, is_open: false, opens_at: null, closes_at: null },
        ),
      )
    } else {
      setHours(PRESET_WEEKDAY.map((d) => ({ ...d, is_open: false, opens_at: null, closes_at: null })))
    }
    setDirty(true)
  }

  function validateHours(): string | null {
    for (const d of hours) {
      if (!d.is_open) continue
      if (!d.opens_at || !d.closes_at) return `${d.label}: opening and closing times are required.`
      if (d.closes_at <= d.opens_at) return `${d.label}: closing time must be after opening time.`
    }
    return null
  }

  async function onSaveHours(e: FormEvent) {
    e.preventDefault()
    if (!canWrite || !branchUuid) return
    const invalid = validateHours()
    if (invalid) {
      setError(invalid)
      return
    }
    setBusy(true)
    try {
      const data = await api.put<HoursPayload>('/staff/working-hours', {
        branch_uuid: branchUuid,
        hours: hours.map((d) => ({
          weekday: d.weekday,
          is_open: d.is_open,
          opens_at: d.is_open ? d.opens_at : null,
          closes_at: d.is_open ? d.closes_at : null,
        })),
      })
      setHours(data.hours)
      setHolidays(data.holidays)
      setSummary(data.summary ?? emptySummary())
      setConfigured(Boolean(data.configured))
      setDirty(false)
      setError(null)
      setSuccess('Working hours saved for this branch.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save working hours')
    } finally {
      setBusy(false)
    }
  }

  async function onAddHoliday(e: FormEvent) {
    e.preventDefault()
    if (!canWrite || !branchUuid) return
    const errs = collectErrors({
      holiday_date: [required(holidayForm.holiday_date, 'Date')],
      name: [required(holidayForm.name, 'Name')],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const created = await api.post<HolidayRow>('/staff/working-hours/holidays', {
        branch_uuid: branchUuid,
        holiday_date: holidayForm.holiday_date,
        name: holidayForm.name.trim(),
      })
      setHolidays((prev) =>
        [...prev, created].sort((a, b) => a.holiday_date.localeCompare(b.holiday_date)),
      )
      setSummary((s) => ({
        ...s,
        holidays_total: s.holidays_total + 1,
        holidays_upcoming:
          holidayForm.holiday_date >= new Date().toISOString().slice(0, 10)
            ? s.holidays_upcoming + 1
            : s.holidays_upcoming,
      }))
      setHolidayForm({ holiday_date: '', name: '' })
      setFieldErrors({})
      setError(null)
      setSuccess('Holiday added.')
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Failed to add holiday')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDeleteHoliday() {
    if (!pendingDelete) return
    setBusy(true)
    try {
      await api.del(`/staff/working-hours/holidays/${pendingDelete.uuid}`)
      setHolidays((prev) => prev.filter((h) => h.uuid !== pendingDelete.uuid))
      setSummary((s) => ({
        ...s,
        holidays_total: Math.max(0, s.holidays_total - 1),
        holidays_upcoming:
          !pendingDelete.is_past && pendingDelete.holiday_date >= new Date().toISOString().slice(0, 10)
            ? Math.max(0, s.holidays_upcoming - 1)
            : s.holidays_upcoming,
      }))
      setPendingDelete(null)
      setSuccess('Holiday removed.')
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to remove holiday')
    } finally {
      setBusy(false)
    }
  }

  const openPreview = useMemo(() => {
    const open = hours.filter((d) => d.is_open)
    if (open.length === 0) return 'Closed all week'
    if (open.length === 7) {
      const same = open.every((d) => d.opens_at === open[0].opens_at && d.closes_at === open[0].closes_at)
      if (same) return `Daily ${open[0].opens_at}–${open[0].closes_at}`
    }
    return `${open.length} open day${open.length === 1 ? '' : 's'} this week`
  }, [hours])

  const liveOpenDays = hours.filter((d) => d.is_open).length
  const displaySummary = {
    open_days: liveOpenDays,
    closed_days: 7 - liveOpenDays,
    holidays_total: summary.holidays_total,
    holidays_upcoming: summary.holidays_upcoming,
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Business</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Schedule</Badge>
              {configured ? <Badge tone="ok">Configured</Badge> : <Badge tone="warn">Using defaults</Badge>}
              {dirty ? <Badge tone="warn">Unsaved</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Working Hours
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Set weekly open hours and holidays for each branch so appointment booking and capacity planning stay
              accurate.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/settings/branches"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Branches
            </Link>
            <Button
              type="button"
              variant="ghost"
              disabled={loading || busy || !branchUuid}
              onClick={() => void loadHours(branchUuid)}
            >
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canWrite ? (
              <Button type="submit" form="hours-form" disabled={busy || loading || !dirty || !branchUuid}>
                {busy ? 'Saving…' : 'Save hours'}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Open days" value={String(displaySummary.open_days)} hint="Days accepting appointments" tone="ok" />
        <Kpi label="Closed days" value={String(displaySummary.closed_days)} hint="Weekly rest days" />
        <Kpi label="Holidays" value={String(displaySummary.holidays_total)} hint="All marked closures" />
        <Kpi
          label="Upcoming"
          value={String(displaySummary.holidays_upcoming)}
          hint="Future holiday dates"
          tone="warn"
        />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Branch location
            </label>
            <Select
              value={branchUuid}
              disabled={loading || busy || branches.length === 0}
              onChange={(e) => {
                const next = e.target.value
                if (dirty && !window.confirm('You have unsaved hour changes. Switch branch anyway?')) return
                setBranchUuid(next)
                void loadHours(next)
              }}
            >
              {branches.length === 0 ? <option value="">No branches</option> : null}
              {branches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
          </div>
          {branchMeta ? (
            <div className="pb-2 text-sm text-ink-muted">
              <span className="font-semibold text-ink">{branchMeta.name}</span>
              {branchMeta.timezone ? <span className="ml-2">· {branchMeta.timezone}</span> : null}
              <span className="ml-2">· {openPreview}</span>
            </div>
          ) : null}
        </div>
      </Panel>

      <form id="hours-form" onSubmit={(e) => void onSaveHours(e)}>
        <Panel className="!p-0 overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold">Weekly schedule</h2>
              <p className="text-sm text-ink-muted">
                Toggle each day open or closed, then set opening and closing times.
              </p>
            </div>
            {canWrite ? (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="ghost" disabled={busy} onClick={() => applyPreset('standard')}>
                  Standard garage
                </Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => applyPreset('weekdays')}>
                  Weekdays only
                </Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => applyPreset('closed')}>
                  Close all
                </Button>
              </div>
            ) : (
              <p className="text-xs text-ink-muted">You need tenants.settings to edit hours.</p>
            )}
          </div>

          <div className="divide-y divide-line/70">
            {hours.map((day) => (
              <div
                key={day.weekday}
                className="grid grid-cols-1 items-center gap-3 px-5 py-3.5 sm:grid-cols-[140px_120px_1fr] md:grid-cols-[160px_140px_1fr_1fr]"
              >
                <div>
                  <p className="font-semibold text-ink">{day.label}</p>
                  <p className="text-[11px] text-ink-muted">{day.is_open ? 'Open for booking' : 'Closed'}</p>
                </div>
                <div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-line text-brand focus:ring-brand/30"
                      checked={day.is_open}
                      disabled={!canWrite || busy || loading}
                      onChange={(e) => updateDay(day.weekday, { is_open: e.target.checked })}
                    />
                    <span className="font-medium">{day.is_open ? 'Open' : 'Closed'}</span>
                  </label>
                </div>
                <Field label="Opens">
                  <Input
                    type="time"
                    disabled={!canWrite || busy || loading || !day.is_open}
                    value={day.opens_at || ''}
                    onChange={(e) => updateDay(day.weekday, { opens_at: e.target.value || null })}
                  />
                </Field>
                <Field label="Closes">
                  <Input
                    type="time"
                    disabled={!canWrite || busy || loading || !day.is_open}
                    value={day.closes_at || ''}
                    onChange={(e) => updateDay(day.weekday, { closes_at: e.target.value || null })}
                  />
                </Field>
              </div>
            ))}
          </div>

          {canWrite ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface/50 px-5 py-4">
              <p className="text-sm text-ink-muted">
                {dirty ? 'You have unsaved schedule changes.' : 'Schedule matches what is saved for this branch.'}
              </p>
              <Button type="submit" disabled={busy || loading || !dirty || !branchUuid}>
                {busy ? 'Saving…' : 'Save hours'}
              </Button>
            </div>
          ) : null}
        </Panel>
      </form>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-semibold">Branch holidays</h2>
          <p className="text-sm text-ink-muted">
            Mark full-day closures (festivals, maintenance days) that override the weekly schedule.
          </p>
        </div>

        {canWrite ? (
          <form
            className="grid gap-3 border-b border-line px-5 py-4 sm:grid-cols-[1fr_1.4fr_auto]"
            onSubmit={(e) => void onAddHoliday(e)}
          >
            <Field label="Date" error={fieldErrors.holiday_date}>
              <Input
                type="date"
                disabled={busy || !branchUuid}
                value={holidayForm.holiday_date}
                onChange={(e) => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })}
                invalid={Boolean(fieldErrors.holiday_date)}
              />
            </Field>
            <Field label="Holiday name" error={fieldErrors.name}>
              <Input
                disabled={busy || !branchUuid}
                placeholder="e.g. Diwali, Annual maintenance"
                value={holidayForm.name}
                onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
                invalid={Boolean(fieldErrors.name)}
              />
            </Field>
            <div className="flex items-end">
              <Button type="submit" disabled={busy || !branchUuid}>
                Add holiday
              </Button>
            </div>
          </form>
        ) : null}

        {holidays.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="font-display text-lg font-semibold text-ink">No holidays yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Add dates when this location is closed so appointments are not offered.
            </p>
          </div>
        ) : (
          <Table headers={['Date', 'Name', 'Status', '']}>
            {holidays.map((h) => (
              <tr key={h.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                <td className="px-3 py-3 font-mono text-xs font-semibold">{h.holiday_date}</td>
                <td className="px-3 py-3 text-sm font-semibold">{h.name}</td>
                <td className="px-3 py-3">
                  <Badge tone={h.is_past ? 'neutral' : 'warn'}>{h.is_past ? 'Past' : 'Upcoming'}</Badge>
                </td>
                <td className="px-3 py-3 text-right">
                  {canWrite ? (
                    <Button
                      type="button"
                      variant="danger"
                      className="!px-2.5 !py-1.5 !text-xs"
                      disabled={busy}
                      onClick={() => setPendingDelete(h)}
                    >
                      Remove
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove holiday"
        message={
          pendingDelete
            ? `Remove “${pendingDelete.name}” on ${pendingDelete.holiday_date}? The weekly schedule will apply again that day.`
            : ''
        }
        confirmLabel="Remove"
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDeleteHoliday()}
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
