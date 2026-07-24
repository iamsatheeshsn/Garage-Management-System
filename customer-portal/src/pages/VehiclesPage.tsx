import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Vehicle, WorkOrder } from '../api/types'
import { useTenantAuth } from '../auth/AuthContext'
import { Badge, Button, statusTone } from '../components/ui'
import { statusLabel } from '../lib/format'

const OPEN_JOB = new Set([
  'draft',
  'checked_in',
  'inspection',
  'estimate_pending',
  'awaiting_approval',
  'approved',
  'parts_pending',
  'in_progress',
  'on_hold',
  'qc',
  'ready',
])

export function VehiclesPage() {
  const { api, slug } = useTenantAuth()
  const base = `/${slug}`

  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [jobs, setJobs] = useState<WorkOrder[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([
      api.get<Vehicle[]>('/customer/vehicles'),
      api.get<WorkOrder[]>('/customer/work-orders'),
    ])
      .then(([v, j]) => {
        if (cancelled) return
        setVehicles(Array.isArray(v) ? v : [])
        setJobs(Array.isArray(j) ? j : [])
        setError(null)
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof ApiError ? e.message : 'Failed to load vehicles')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [api, reloadKey])

  const openJobsByVehicle = useMemo(() => {
    const map = new Map<string, WorkOrder[]>()
    for (const job of jobs) {
      if (!OPEN_JOB.has(job.status) || !job.vehicle?.uuid) continue
      const list = map.get(job.vehicle.uuid) || []
      list.push(job)
      map.set(job.vehicle.uuid, list)
    }
    return map
  }, [jobs])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return vehicles
    return vehicles.filter((v) => {
      const hay = [v.plate_no, v.make, v.model, v.year, v.color, v.fuel_type]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [vehicles, query])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">My vehicles</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Vehicles linked to your account
            {!loading ? ` · ${vehicles.length} on file` : ''}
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

      {!loading && vehicles.length > 0 ? (
        <div className="rounded-2xl border border-line/80 bg-panel/80 p-4 backdrop-blur-md sm:px-5">
          <label className="sr-only" htmlFor="vehicle-search">
            Search vehicles
          </label>
          <input
            id="vehicle-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by plate, make, model…"
            className="w-full rounded-xl border border-line bg-white/90 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
          />
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-52 animate-pulse rounded-2xl border border-line/70 bg-panel/60" />
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line/90 bg-panel/80 px-6 py-14 text-center backdrop-blur-md">
          <p className="font-display text-xl font-semibold text-ink">No vehicles yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Ask the garage to register your vehicle on this customer account. Once linked, you can book service and track jobs here.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-line/80 bg-panel/80 px-6 py-12 text-center backdrop-blur-md">
          <p className="font-display text-lg font-semibold text-ink">No matches</p>
          <p className="mt-1 text-sm text-ink-muted">Try a different plate number, make, or model.</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-3 text-sm font-semibold text-brand hover:underline"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((v) => {
            const related = openJobsByVehicle.get(v.uuid) || []
            const title = [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'
            const odometer =
              v.last_odometer != null && v.last_odometer !== ''
                ? `${Number(v.last_odometer).toLocaleString()} km`
                : null

            return (
              <article
                key={v.uuid}
                className="flex flex-col rounded-2xl border border-line/80 bg-panel/80 p-5 shadow-[0_1px_2px_rgba(18,26,31,0.04)] backdrop-blur-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-lg font-bold tracking-wide text-ink">{v.plate_no}</p>
                    <h2 className="mt-1 font-display text-xl font-semibold text-ink">
                      {title}
                      {v.year ? <span className="font-sans text-base font-medium text-ink-muted"> · {v.year}</span> : null}
                    </h2>
                  </div>
                  <span
                    aria-hidden
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-forest/90 text-xs font-bold tracking-wide text-white"
                  >
                    {(v.make || v.plate_no).slice(0, 2).toUpperCase()}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <Detail label="Color" value={v.color || '—'} />
                  <Detail label="Fuel" value={v.fuel_type ? statusLabel(String(v.fuel_type)) : '—'} />
                  <Detail label="Odometer" value={odometer || '—'} />
                  <Detail
                    label="Open jobs"
                    value={related.length ? String(related.length) : 'None'}
                  />
                </dl>

                {related.length > 0 ? (
                  <div className="mt-4 space-y-2 border-t border-line/70 pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">In workshop</p>
                    {related.slice(0, 2).map((j) => (
                      <Link
                        key={j.uuid}
                        to={`${base}/jobs/${j.uuid}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-line/80 bg-white/60 px-3 py-2 transition hover:border-brand/40"
                      >
                        <span className="truncate text-sm font-semibold text-ink">{j.wo_number}</span>
                        <Badge tone={statusTone(j.status)}>{statusLabel(j.status)}</Badge>
                      </Link>
                    ))}
                  </div>
                ) : null}

                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  <Link
                    to={`${base}/book?vehicle=${encodeURIComponent(v.uuid)}`}
                    className="inline-flex flex-1 items-center justify-center rounded-xl bg-brand px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-deep sm:flex-none"
                  >
                    Book service
                  </Link>
                  <Link
                    to={`${base}/jobs`}
                    className="inline-flex flex-1 items-center justify-center rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-sm font-semibold text-ink transition hover:bg-white sm:flex-none"
                  >
                    View jobs
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface/55 px-3 py-2.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold capitalize text-ink">{value}</dd>
    </div>
  )
}
