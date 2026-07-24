import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, Vehicle } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  ErrorBanner,
  Input,
  PaginationBar,
  Panel,
  Select,
  statusTone,
  SuccessBanner,
  Table,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { statusLabel } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type HistoryEvent = {
  id: string
  type: 'appointment' | 'work_order' | 'invoice' | 'registration' | string
  uuid: string
  reference?: string | null
  title: string
  subtitle?: string | null
  status: string
  occurred_at?: string | null
  customer_name?: string | null
  amount?: number | null
  odometer?: number | null
  href?: string | null
}

type HistoryPayload = {
  vehicle: {
    uuid: string
    plate_no: string
    vin?: string | null
    make?: string | null
    model?: string | null
    year?: number | null
    color?: string | null
    fuel_type?: string | null
    odometer_unit?: string | null
    last_odometer?: number | null
    label: string
    customer?: { uuid: string; display_name: string; phone?: string | null } | null
  }
  events: HistoryEvent[]
  summary: {
    appointments: number
    work_orders: number
    invoices: number
    registration: number
    total: number
  }
}

function typeLabel(type: string): string {
  switch (type) {
    case 'appointment':
      return 'Appointment'
    case 'work_order':
      return 'Work order'
    case 'invoice':
      return 'Invoice'
    case 'registration':
      return 'Registration'
    default:
      return type
  }
}

function typeTone(type: string): 'brand' | 'ok' | 'warn' | 'neutral' {
  switch (type) {
    case 'appointment':
      return 'brand'
    case 'work_order':
      return 'ok'
    case 'invoice':
      return 'warn'
    default:
      return 'neutral'
  }
}

function formatWhen(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function VehicleHistoryPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { tenant, hasPermission } = useAuth()
  const canCustomers = hasPermission('customers.read')
  const { success } = useSuccessMessage()
  const [searchParams, setSearchParams] = useSearchParams()

  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [vehicleUuid, setVehicleUuid] = useState(searchParams.get('vehicle') || '')
  const [typeFilter, setTypeFilter] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [payload, setPayload] = useState<HistoryPayload | null>(null)
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingVehicles, setLoadingVehicles] = useState(true)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      setLoadingVehicles(true)
      try {
        const res = await apiRef.current.getPage<Vehicle[]>('/staff/vehicles', { per_page: 100 })
        setVehicles(Array.isArray(res.data) ? res.data : [])
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load vehicles')
      } finally {
        setLoadingVehicles(false)
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      if (!vehicleUuid) {
        setPayload(null)
        setMeta({ current_page: 1, last_page: 1, total: 0, per_page: DEFAULT_PAGE_SIZE })
        return
      }
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<HistoryPayload>('/staff/vehicle-history', {
          vehicle_uuid: vehicleUuid,
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(typeFilter ? { type: typeFilter } : {}),
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          ...(q ? { q } : {}),
        })
        setPayload(res.data)
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setError(null)
      } catch (e) {
        setPayload(null)
        setError(e instanceof ApiError ? e.message : 'Failed to load vehicle history')
      } finally {
        setLoading(false)
      }
    },
    [vehicleUuid, page, typeFilter, from, to, q],
  )

  useEffect(() => {
    if (!vehicleUuid) {
      setPayload(null)
      return
    }
    void load(page)
  }, [vehicleUuid, page, typeFilter, from, to])

  useEffect(() => {
    setPage(1)
  }, [vehicleUuid, typeFilter, from, to])

  useEffect(() => {
    if (!vehicleUuid) return
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function onSelectVehicle(uuid: string) {
    setVehicleUuid(uuid)
    if (uuid) setSearchParams({ vehicle: uuid })
    else setSearchParams({})
  }

  function resetFilters() {
    setTypeFilter('')
    setFrom('')
    setTo('')
    setQDraft('')
    setQ('')
    setPage(1)
  }

  const summary = payload?.summary ?? {
    appointments: 0,
    work_orders: 0,
    invoices: 0,
    registration: 0,
    total: 0,
  }
  const events = payload?.events ?? []
  const selected = payload?.vehicle || vehicles.find((v) => v.uuid === vehicleUuid) || null

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Vehicles</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Service timeline</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Vehicle History
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Full service timeline for each plate — appointments, job cards, invoices, and registration across this
              garage.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/vehicles"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Vehicles
            </Link>
            <Button
              type="button"
              variant="ghost"
              disabled={loading || !vehicleUuid}
              onClick={() => void load(page)}
            >
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[260px] flex-1">
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Vehicle
            </label>
            <Select
              value={vehicleUuid}
              disabled={loadingVehicles}
              onChange={(e) => onSelectVehicle(e.target.value)}
            >
              <option value="">{loadingVehicles ? 'Loading vehicles…' : 'Select a vehicle…'}</option>
              {vehicles.map((v) => (
                <option key={v.uuid} value={v.uuid}>
                  {v.plate_no}
                  {[v.make, v.model].filter(Boolean).length
                    ? ` — ${[v.make, v.model].filter(Boolean).join(' ')}`
                    : ''}
                  {v.customer?.display_name ? ` · ${v.customer.display_name}` : ''}
                </option>
              ))}
            </Select>
          </div>
          {selected ? (
            <div className="pb-2 text-sm text-ink-muted">
              <span className="font-mono font-semibold text-ink">
                {'plate_no' in selected ? selected.plate_no : ''}
              </span>
              {'label' in selected && selected.label ? (
                <span className="ml-2">{selected.label}</span>
              ) : (
                <span className="ml-2">
                  {[selected.make, selected.model].filter(Boolean).join(' ')}
                </span>
              )}
              {selected.customer ? (
                canCustomers ? (
                  <Link
                    to={`/customers/history?customer=${selected.customer.uuid}`}
                    className="ml-2 font-semibold text-brand hover:underline"
                  >
                    {selected.customer.display_name}
                  </Link>
                ) : (
                  <span className="ml-2 font-semibold text-ink">{selected.customer.display_name}</span>
                )
              ) : null}
            </div>
          ) : null}
        </div>
      </Panel>

      {vehicleUuid ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Kpi label="Events" value={String(summary.total)} hint="All linked records" />
            <Kpi label="Appointments" value={String(summary.appointments)} hint="Bookings" tone="ok" />
            <Kpi label="Work orders" value={String(summary.work_orders)} hint="Job cards" />
            <Kpi label="Invoices" value={String(summary.invoices)} hint="Billing history" tone="warn" />
            <Kpi label="Registration" value={String(summary.registration)} hint="On register" />
          </section>

          <Panel>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Type
                </label>
                <Select className="w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="">All types</option>
                  <option value="appointment">Appointments</option>
                  <option value="work_order">Work orders</option>
                  <option value="invoice">Invoices</option>
                  <option value="registration">Registration</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  From
                </label>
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
                  className="w-52"
                  placeholder="Title, status, customer…"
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
                <h2 className="font-display text-lg font-semibold">Service timeline</h2>
                <p className="text-sm text-ink-muted">
                  {loading
                    ? 'Loading…'
                    : `${meta.total} event${meta.total === 1 ? '' : 's'} matching filters`}
                </p>
              </div>
            </div>

            {!loading && events.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <p className="font-display text-lg font-semibold text-ink">No history yet</p>
                <p className="mt-1 text-sm text-ink-muted">
                  {typeFilter || from || to || q
                    ? 'Try adjusting filters to see more activity.'
                    : 'This vehicle has no appointments, job cards, or invoices on record yet.'}
                </p>
              </div>
            ) : (
              <>
                <Table headers={['When', 'Type', 'Details', 'Customer', 'Status', '']}>
                  {events.map((ev) => (
                    <tr key={ev.id} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                      <td className="whitespace-nowrap px-3 py-3 text-sm text-ink-muted">
                        {formatWhen(ev.occurred_at)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={typeTone(ev.type)}>{typeLabel(ev.type)}</Badge>
                      </td>
                      <td className="px-3 py-3 text-sm">
                        <p className="font-semibold text-ink">{ev.title}</p>
                        {ev.subtitle ? (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">{ev.subtitle}</p>
                        ) : null}
                        {ev.odometer != null ? (
                          <p className="mt-0.5 text-[11px] text-ink-muted">
                            Odo · {Number(ev.odometer).toLocaleString()}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-sm text-ink-muted">{ev.customer_name || '—'}</td>
                      <td className="px-3 py-3">
                        <Badge tone={statusTone(ev.status)}>{statusLabel(ev.status)}</Badge>
                      </td>
                      <td className="px-3 py-3 text-right">
                        {ev.href ? (
                          <Link to={ev.href} className="text-xs font-semibold text-brand hover:underline">
                            Open
                          </Link>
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
        </>
      ) : (
        <Panel>
          <div className="px-2 py-10 text-center">
            <p className="font-display text-lg font-semibold text-ink">Select a vehicle</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">
              Choose a plate above to review its appointments, work orders, invoices, and registration event.
            </p>
            <Link
              to="/vehicles"
              className="mt-4 inline-flex items-center justify-center rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
            >
              Browse vehicles
            </Link>
          </div>
        </Panel>
      )}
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
