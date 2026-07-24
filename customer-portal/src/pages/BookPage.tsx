import type { FormEvent } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Branch, Vehicle } from '../api/types'
import { useTenantAuth } from '../auth/AuthContext'
import { Button, Field, Input, Select, TextArea } from '../components/ui'

function toLocalDateTimeValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultSlot() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setMinutes(0, 0, 0)
  if (d.getHours() < 9) d.setHours(10)
  if (d.getHours() >= 18) {
    d.setDate(d.getDate() + 1)
    d.setHours(10)
  }
  return toLocalDateTimeValue(d)
}

export function BookPage() {
  const { api, slug, tenant } = useTenantAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preferredVehicle = searchParams.get('vehicle') || ''
  const brand = tenant?.trade_name || tenant?.legal_name || 'the garage'
  const base = `/${slug}`

  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    branch_uuid: '',
    vehicle_uuid: '',
    scheduled_start: defaultSlot(),
    notes: '',
  })

  const minDateTime = useMemo(() => toLocalDateTimeValue(new Date()), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([api.get<Vehicle[]>('/customer/vehicles'), api.get<Branch[]>('/customer/branches')])
      .then(([v, b]) => {
        if (cancelled) return
        const list = Array.isArray(v) ? v : []
        const branchList = Array.isArray(b) ? b : []
        setVehicles(list)
        setBranches(branchList)
        const matched = preferredVehicle && list.some((item) => item.uuid === preferredVehicle)
        setForm((f) => ({
          ...f,
          vehicle_uuid: matched ? preferredVehicle : f.vehicle_uuid || list[0]?.uuid || '',
          branch_uuid: f.branch_uuid || branchList[0]?.uuid || '',
          scheduled_start: f.scheduled_start || defaultSlot(),
        }))
        setError(null)
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof ApiError ? e.message : 'Failed to load booking form')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [api, preferredVehicle])

  const selectedVehicle = vehicles.find((v) => v.uuid === form.vehicle_uuid)
  const selectedBranch = branches.find((b) => b.uuid === form.branch_uuid)

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function validate(): boolean {
    const next: Record<string, string> = {}
    if (!form.branch_uuid) next.branch_uuid = 'Choose a branch.'
    if (!form.vehicle_uuid) next.vehicle_uuid = 'Choose a vehicle.'
    if (!form.scheduled_start) next.scheduled_start = 'Pick a preferred date and time.'
    else if (new Date(form.scheduled_start).getTime() < Date.now() - 60_000) {
      next.scheduled_start = 'Preferred time must be in the future.'
    }
    setFieldErrors(next)
    return Object.keys(next).length === 0
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!validate()) return

    setBusy(true)
    try {
      await api.post('/customer/appointments', {
        branch_uuid: form.branch_uuid,
        vehicle_uuid: form.vehicle_uuid,
        scheduled_start: new Date(form.scheduled_start).toISOString(),
        notes: form.notes.trim() || undefined,
      })
      navigate(`${base}/appointments`, { replace: false })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Booking failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Book a service</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-muted">
            Requests are reviewed by {brand} before confirmation. You’ll see the booking under Appointments once submitted.
          </p>
        </div>
        <Link
          to={`${base}/appointments`}
          className="inline-flex items-center justify-center rounded-xl border border-line bg-white/85 px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-white"
        >
          View appointments
        </Link>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-sm text-danger backdrop-blur-sm">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="h-[28rem] animate-pulse rounded-2xl border border-line/70 bg-panel/60" />
          <div className="h-64 animate-pulse rounded-2xl border border-line/70 bg-panel/60" />
        </div>
      ) : vehicles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line/90 bg-panel/80 px-6 py-14 text-center backdrop-blur-md">
          <p className="font-display text-xl font-semibold text-ink">No vehicles on your account</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Ask {brand} to link your registration before booking. You can still review jobs and invoices once vehicles are added.
          </p>
          <Link to={`${base}/vehicles`} className="mt-4 inline-flex text-sm font-semibold text-brand hover:underline">
            Go to vehicles
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <form
            onSubmit={onSubmit}
            noValidate
            className="rounded-2xl border border-line/80 bg-panel/80 p-5 shadow-[0_1px_2px_rgba(18,26,31,0.04)] backdrop-blur-md md:p-6"
          >
            <h2 className="font-display text-lg font-semibold text-ink">Appointment details</h2>
            <p className="mt-1 text-sm text-ink-muted">Tell us where, when, and what needs attention.</p>

            <div className="mt-5 space-y-4">
              <Field label="Branch">
                <Select
                  required
                  value={form.branch_uuid}
                  onChange={(e) => update('branch_uuid', e.target.value)}
                  aria-invalid={Boolean(fieldErrors.branch_uuid)}
                >
                  <option value="">Select branch…</option>
                  {branches.map((b) => (
                    <option key={b.uuid} value={b.uuid}>
                      {b.name}
                      {b.city ? ` · ${b.city}` : ''}
                      {b.phone ? ` · ${b.phone}` : ''}
                    </option>
                  ))}
                </Select>
                {fieldErrors.branch_uuid ? <p className="mt-1.5 text-xs text-danger">{fieldErrors.branch_uuid}</p> : null}
              </Field>

              <Field label="Vehicle">
                <Select
                  required
                  value={form.vehicle_uuid}
                  onChange={(e) => update('vehicle_uuid', e.target.value)}
                  aria-invalid={Boolean(fieldErrors.vehicle_uuid)}
                >
                  <option value="">Select vehicle…</option>
                  {vehicles.map((v) => (
                    <option key={v.uuid} value={v.uuid}>
                      {v.plate_no}
                      {[v.make, v.model, v.year].filter(Boolean).length
                        ? ` · ${[v.make, v.model, v.year].filter(Boolean).join(' ')}`
                        : ''}
                    </option>
                  ))}
                </Select>
                {fieldErrors.vehicle_uuid ? <p className="mt-1.5 text-xs text-danger">{fieldErrors.vehicle_uuid}</p> : null}
              </Field>

              <Field label="Preferred date & time">
                <Input
                  type="datetime-local"
                  required
                  min={minDateTime}
                  value={form.scheduled_start}
                  onChange={(e) => update('scheduled_start', e.target.value)}
                  aria-invalid={Boolean(fieldErrors.scheduled_start)}
                />
                {fieldErrors.scheduled_start ? (
                  <p className="mt-1.5 text-xs text-danger">{fieldErrors.scheduled_start}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-ink-muted">We’ll confirm the nearest available slot.</p>
                )}
              </Field>

              <Field label="Service notes">
                <TextArea
                  rows={4}
                  value={form.notes}
                  onChange={(e) => update('notes', e.target.value)}
                  placeholder="e.g. Oil change, brake noise, AC not cooling…"
                  maxLength={1000}
                />
                <p className="mt-1.5 text-xs text-ink-muted">{form.notes.length}/1000</p>
              </Field>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line/70 pt-5">
              <Button type="submit" disabled={busy || !branches.length} className="min-w-[10rem]">
                {busy ? 'Submitting…' : 'Request appointment'}
              </Button>
              <Link to={`${base}/vehicles`} className="text-sm font-semibold text-ink-muted hover:text-ink">
                Manage vehicles
              </Link>
            </div>
            {!branches.length ? (
              <p className="mt-3 text-sm text-warn">No branches are available for booking right now. Contact the garage.</p>
            ) : null}
          </form>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
              <h2 className="font-display text-lg font-semibold text-ink">What happens next</h2>
              <ol className="mt-4 space-y-3 text-sm text-ink-muted">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-[11px] font-bold text-white">
                    1
                  </span>
                  <span>Your request is sent with status <strong className="text-ink">requested</strong>.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-[11px] font-bold text-white">
                    2
                  </span>
                  <span>The garage reviews availability and confirms or suggests another time.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-[11px] font-bold text-white">
                    3
                  </span>
                  <span>Track updates anytime under Appointments and Jobs.</span>
                </li>
              </ol>
            </div>

            <div className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
              <h2 className="font-display text-lg font-semibold text-ink">Booking summary</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-3 border-b border-line/60 pb-3">
                  <dt className="text-ink-muted">Branch</dt>
                  <dd className="text-right font-semibold text-ink">
                    {selectedBranch ? (
                      <>
                        {selectedBranch.name}
                        {selectedBranch.city ? (
                          <span className="block text-xs font-medium text-ink-muted">{selectedBranch.city}</span>
                        ) : null}
                      </>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-line/60 pb-3">
                  <dt className="text-ink-muted">Vehicle</dt>
                  <dd className="text-right font-semibold text-ink">
                    {selectedVehicle ? (
                      <>
                        <span className="font-mono">{selectedVehicle.plate_no}</span>
                        <span className="block text-xs font-medium text-ink-muted">
                          {[selectedVehicle.make, selectedVehicle.model, selectedVehicle.year]
                            .filter(Boolean)
                            .join(' ') || 'Details pending'}
                        </span>
                      </>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Preferred</dt>
                  <dd className="text-right font-semibold text-ink">
                    {form.scheduled_start
                      ? new Date(form.scheduled_start).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })
                      : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
