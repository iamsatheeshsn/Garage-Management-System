import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Appointment } from '../api/types'
import { useTenantAuth } from '../auth/AuthContext'
import { Badge, Button, statusTone } from '../components/ui'
import { statusLabel, when } from '../lib/format'

type FilterKey = 'upcoming' | 'past' | 'all'

const CLOSED = new Set(['cancelled', 'no_show', 'completed'])

function isUpcoming(a: Appointment) {
  if (CLOSED.has(a.status)) return false
  const start = new Date(a.scheduled_start).getTime()
  if (Number.isNaN(start)) return true
  // Keep active statuses visible even if start just passed
  if (['checked_in', 'confirmed', 'in_progress'].includes(a.status)) return true
  return start >= Date.now() - 60 * 60 * 1000
}

export function AppointmentsPage() {
  const { api, slug, tenant } = useTenantAuth()
  const base = `/${slug}`
  const brand = tenant?.trade_name || tenant?.legal_name || 'the garage'

  const [rows, setRows] = useState<Appointment[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<FilterKey>('upcoming')
  const [query, setQuery] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api
      .get<Appointment[]>('/customer/appointments')
      .then((a) => {
        if (cancelled) return
        setRows(Array.isArray(a) ? a : [])
        setError(null)
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof ApiError ? e.message : 'Failed to load appointments')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [api, reloadKey])

  const sorted = useMemo(
    () =>
      [...rows].sort(
        (a, b) => new Date(b.scheduled_start).getTime() - new Date(a.scheduled_start).getTime(),
      ),
    [rows],
  )

  const upcomingCount = useMemo(() => sorted.filter(isUpcoming).length, [sorted])
  const pastCount = sorted.length - upcomingCount

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return sorted.filter((a) => {
      if (filter === 'upcoming' && !isUpcoming(a)) return false
      if (filter === 'past' && isUpcoming(a)) return false
      if (!q) return true
      const hay = [a.vehicle?.plate_no, a.status, a.notes, a.source, statusLabel(a.status)]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [sorted, filter, query])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Appointments</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-muted">
            Bookings you have requested with {brand}
            {!loading ? ` · ${rows.length} total` : ''}
          </p>
        </div>
        <Link
          to={`${base}/book`}
          className="inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-deep"
        >
          Book a service
        </Link>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 backdrop-blur-sm">
          <p className="text-sm text-danger">{error}</p>
          <Button type="button" variant="ghost" className="border-red-200 bg-white/80" onClick={reload} disabled={loading}>
            Retry
          </Button>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <SummaryCard label="Upcoming" value={loading ? '—' : String(upcomingCount)} hint="Active & scheduled" />
        <SummaryCard label="Past" value={loading ? '—' : String(pastCount)} hint="Completed or closed" />
        <SummaryCard label="All bookings" value={loading ? '—' : String(rows.length)} hint="Last 50 shown" />
      </section>

      {!loading && rows.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-line/80 bg-panel/80 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Appointment filters">
            {(
              [
                { key: 'upcoming', label: `Upcoming (${upcomingCount})` },
                { key: 'past', label: `Past (${pastCount})` },
                { key: 'all', label: `All (${rows.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  filter === tab.key
                    ? 'bg-forest text-white'
                    : 'text-ink-muted hover:bg-white/85 hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="sm:w-72">
            <label className="sr-only" htmlFor="appointment-search">
              Search appointments
            </label>
            <input
              id="appointment-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search plate, notes, status…"
              className="w-full rounded-xl border border-line bg-white/90 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
            />
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-line/70 bg-panel/60" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line/90 bg-panel/80 px-6 py-14 text-center backdrop-blur-md">
          <p className="font-display text-xl font-semibold text-ink">No appointments yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Request a service slot and the garage will review it before confirmation.
          </p>
          <Link
            to={`${base}/book`}
            className="mt-5 inline-flex rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-deep"
          >
            Book a service
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-line/80 bg-panel/80 px-6 py-12 text-center backdrop-blur-md">
          <p className="font-display text-lg font-semibold text-ink">No matches</p>
          <p className="mt-1 text-sm text-ink-muted">Try another filter or clear your search.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setFilter('all')
            }}
            className="mt-3 text-sm font-semibold text-brand hover:underline"
          >
            Show all appointments
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((a) => (
            <li key={a.uuid}>
              <article className="rounded-2xl border border-line/80 bg-panel/80 p-5 shadow-[0_1px_2px_rgba(18,26,31,0.04)] backdrop-blur-md">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-lg font-semibold text-ink">{when(a.scheduled_start)}</p>
                    <p className="mt-1 font-mono text-sm font-bold tracking-wide text-ink">
                      {a.vehicle?.plate_no || 'Vehicle pending'}
                    </p>
                  </div>
                  <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                </div>

                <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                  <Meta label="Status detail" value={statusHint(a.status)} />
                  <Meta
                    label="Source"
                    value={a.source ? statusLabel(String(a.source)) : '—'}
                  />
                  <Meta
                    label="Ends"
                    value={a.scheduled_end ? when(a.scheduled_end) : 'Not set'}
                  />
                </dl>

                {a.notes ? (
                  <p className="mt-4 rounded-xl bg-surface/55 px-3.5 py-3 text-sm leading-relaxed text-ink">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Notes · </span>
                    {a.notes}
                  </p>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-2 border-t border-line/70 pt-4">
                  {a.vehicle?.uuid ? (
                    <Link
                      to={`${base}/book?vehicle=${encodeURIComponent(a.vehicle.uuid)}`}
                      className="inline-flex rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-brand-deep"
                    >
                      Book again
                    </Link>
                  ) : (
                    <Link
                      to={`${base}/book`}
                      className="inline-flex rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-brand-deep"
                    >
                      Book a service
                    </Link>
                  )}
                  <Link
                    to={`${base}/jobs`}
                    className="inline-flex rounded-xl border border-line bg-white/80 px-3.5 py-2 text-sm font-semibold text-ink transition hover:bg-white"
                  >
                    View jobs
                  </Link>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function statusHint(status: string) {
  switch (status) {
    case 'requested':
      return 'Awaiting garage confirmation'
    case 'confirmed':
      return 'Confirmed — please arrive on time'
    case 'checked_in':
      return 'Vehicle checked in at the garage'
    case 'completed':
      return 'Visit completed'
    case 'cancelled':
      return 'Cancelled'
    case 'no_show':
      return 'Marked as no-show'
    default:
      return statusLabel(status)
  }
}

function SummaryCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-line/80 bg-panel/80 px-4 py-4 backdrop-blur-md">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface/55 px-3 py-2.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold capitalize text-ink">{value}</dd>
    </div>
  )
}
