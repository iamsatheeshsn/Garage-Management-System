import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Customer, PageMeta } from '../api/types'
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
  type: 'appointment' | 'work_order' | 'invoice' | 'vehicle' | string
  uuid: string
  reference?: string | null
  title: string
  subtitle?: string | null
  status: string
  occurred_at?: string | null
  vehicle_plate?: string | null
  amount?: number | null
  href?: string | null
}

type HistoryPayload = {
  customer: {
    uuid: string
    display_name: string
    customer_type?: string
    phone?: string | null
    email?: string | null
  }
  events: HistoryEvent[]
  summary: {
    appointments: number
    work_orders: number
    invoices: number
    vehicles: number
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
    case 'vehicle':
      return 'Vehicle'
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

export function CustomerHistoryPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { tenant } = useAuth()
  const { success } = useSuccessMessage()
  const [searchParams, setSearchParams] = useSearchParams()

  const [customers, setCustomers] = useState<Customer[]>([])
  const [customerUuid, setCustomerUuid] = useState(searchParams.get('customer') || '')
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
  const [loadingCustomers, setLoadingCustomers] = useState(true)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      setLoadingCustomers(true)
      try {
        const res = await apiRef.current.getPage<Customer[]>('/staff/customers', { per_page: 100 })
        setCustomers(Array.isArray(res.data) ? res.data : [])
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load customers')
      } finally {
        setLoadingCustomers(false)
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      if (!customerUuid) {
        setPayload(null)
        setMeta({ current_page: 1, last_page: 1, total: 0, per_page: DEFAULT_PAGE_SIZE })
        return
      }
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<HistoryPayload>('/staff/customer-history', {
          customer_uuid: customerUuid,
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
        setError(e instanceof ApiError ? e.message : 'Failed to load customer history')
      } finally {
        setLoading(false)
      }
    },
    [customerUuid, page, typeFilter, from, to, q],
  )

  useEffect(() => {
    if (!customerUuid) {
      setPayload(null)
      return
    }
    void load(page)
  }, [customerUuid, page, typeFilter, from, to])

  useEffect(() => {
    setPage(1)
  }, [customerUuid, typeFilter, from, to])

  useEffect(() => {
    if (!customerUuid) return
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function onSelectCustomer(uuid: string) {
    setCustomerUuid(uuid)
    if (uuid) setSearchParams({ customer: uuid })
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
    vehicles: 0,
    total: 0,
  }
  const events = payload?.events ?? []
  const selected = payload?.customer || customers.find((c) => c.uuid === customerUuid) || null

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">CRM</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Timeline</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Customer History
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Unified service timeline for each customer — appointments, job cards, invoices, and vehicles in one
              place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/customers"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Customers
            </Link>
            <Link
              to="/customers/groups"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Groups
            </Link>
            <Button
              type="button"
              variant="ghost"
              disabled={loading || !customerUuid}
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
          <div className="min-w-[240px] flex-1">
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Customer
            </label>
            <Select
              value={customerUuid}
              disabled={loadingCustomers}
              onChange={(e) => onSelectCustomer(e.target.value)}
            >
              <option value="">{loadingCustomers ? 'Loading customers…' : 'Select a customer…'}</option>
              {customers.map((c) => (
                <option key={c.uuid} value={c.uuid}>
                  {c.display_name}
                  {c.phone ? ` · ${c.phone}` : ''}
                </option>
              ))}
            </Select>
          </div>
          {selected ? (
            <div className="pb-2 text-sm text-ink-muted">
              <span className="font-semibold text-ink">{selected.display_name}</span>
              {'phone' in selected && selected.phone ? <span className="ml-2">· {selected.phone}</span> : null}
              {'email' in selected && selected.email ? <span className="ml-2">· {selected.email}</span> : null}
            </div>
          ) : null}
        </div>
      </Panel>

      {customerUuid ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Kpi label="Events" value={String(summary.total)} hint="All linked records" />
            <Kpi label="Appointments" value={String(summary.appointments)} hint="Bookings" tone="ok" />
            <Kpi label="Work orders" value={String(summary.work_orders)} hint="Job cards" />
            <Kpi label="Invoices" value={String(summary.invoices)} hint="Billing history" tone="warn" />
            <Kpi label="Vehicles" value={String(summary.vehicles)} hint="Registered units" />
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
                  <option value="vehicle">Vehicles</option>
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
                  placeholder="Title, plate, status…"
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
                <h2 className="font-display text-lg font-semibold">Activity timeline</h2>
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
                    : 'This customer has no appointments, job cards, invoices, or vehicles on record.'}
                </p>
              </div>
            ) : (
              <>
                <Table headers={['When', 'Type', 'Details', 'Vehicle', 'Status', '']}>
                  {events.map((ev) => (
                    <tr key={ev.id} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                      <td className="px-3 py-3 text-sm text-ink-muted whitespace-nowrap">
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
                        {ev.reference && ev.type !== 'vehicle' ? (
                          <p className="mt-0.5 font-mono text-[11px] text-ink-muted">{ev.reference}</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs font-semibold">
                        {ev.vehicle_plate || '—'}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={statusTone(ev.status)}>{statusLabel(ev.status)}</Badge>
                      </td>
                      <td className="px-3 py-3 text-right">
                        {ev.href ? (
                          <Link
                            to={ev.href}
                            className="text-xs font-semibold text-brand hover:underline"
                          >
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
            <p className="font-display text-lg font-semibold text-ink">Select a customer</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">
              Choose an account above to review their appointments, work orders, invoices, and registered vehicles.
            </p>
            <Link
              to="/customers"
              className="mt-4 inline-flex items-center justify-center rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
            >
              Browse customers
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
