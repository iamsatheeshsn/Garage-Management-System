import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { WorkOrder } from '../api/types'
import { useTenantAuth } from '../auth/AuthContext'
import { Badge, Button, statusTone } from '../components/ui'
import { statusLabel, when } from '../lib/format'

type FilterKey = 'open' | 'ready' | 'closed' | 'all'

const OPEN = new Set([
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
])

const READY = new Set(['ready'])
const CLOSED = new Set(['delivered', 'invoiced', 'closed', 'cancelled', 'void'])

function bucket(status: string): Exclude<FilterKey, 'all'> {
  if (READY.has(status)) return 'ready'
  if (CLOSED.has(status)) return 'closed'
  if (OPEN.has(status)) return 'open'
  return 'open'
}

function statusHint(status: string) {
  switch (status) {
    case 'checked_in':
      return 'Vehicle received at the garage'
    case 'inspection':
      return 'Technicians are inspecting the vehicle'
    case 'estimate_pending':
      return 'Estimate being prepared'
    case 'awaiting_approval':
      return 'Waiting for your approval'
    case 'approved':
      return 'Approved — work can proceed'
    case 'parts_pending':
      return 'Waiting on parts'
    case 'in_progress':
      return 'Work in progress'
    case 'on_hold':
      return 'Temporarily on hold'
    case 'qc':
      return 'Quality check in progress'
    case 'ready':
      return 'Ready for pickup'
    case 'delivered':
      return 'Delivered to you'
    default:
      return statusLabel(status)
  }
}

function priorityTone(priority: string): 'neutral' | 'warn' | 'danger' | 'brand' {
  if (priority === 'high' || priority === 'urgent') return 'danger'
  if (priority === 'medium') return 'warn'
  return 'neutral'
}

export function JobsPage() {
  const { api, slug, tenant } = useTenantAuth()
  const base = `/${slug}`
  const brand = tenant?.trade_name || tenant?.legal_name || 'the garage'

  const [rows, setRows] = useState<WorkOrder[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<FilterKey>('open')
  const [query, setQuery] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api
      .get<WorkOrder[]>('/customer/work-orders')
      .then((w) => {
        if (cancelled) return
        setRows(Array.isArray(w) ? w : [])
        setError(null)
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof ApiError ? e.message : 'Failed to load jobs')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [api, reloadKey])

  const counts = useMemo(() => {
    const next = { open: 0, ready: 0, closed: 0, all: rows.length }
    for (const row of rows) next[bucket(row.status)] += 1
    return next
  }, [rows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((w) => {
      if (filter !== 'all' && bucket(w.status) !== filter) return false
      if (!q) return true
      const hay = [w.wo_number, w.vehicle?.plate_no, w.complaint, w.status, w.priority, w.payment_status]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [rows, filter, query])

  // Prefer ready/open jobs first when browsing "all"
  const sorted = useMemo(() => {
    const rank = (s: string) => {
      const b = bucket(s)
      if (b === 'ready') return 0
      if (b === 'open') return 1
      return 2
    }
    return [...filtered].sort((a, b) => rank(a.status) - rank(b.status) || a.wo_number.localeCompare(b.wo_number))
  }, [filtered])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Job status</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-muted">
            Open and recent work orders for your vehicles at {brand}
            {!loading ? ` · ${rows.length} shown` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to={`${base}/book`}
            className="inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-deep"
          >
            Book a service
          </Link>
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            className="inline-flex items-center justify-center rounded-xl border border-line bg-white/85 px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-white disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 backdrop-blur-sm">
          <p className="text-sm text-danger">{error}</p>
          <Button type="button" variant="ghost" className="border-red-200 bg-white/80" onClick={reload} disabled={loading}>
            Retry
          </Button>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="In workshop" value={loading ? '—' : String(counts.open)} hint="Active jobs" />
        <SummaryCard label="Ready" value={loading ? '—' : String(counts.ready)} hint="Ready for pickup" accent="ok" />
        <SummaryCard label="Closed" value={loading ? '—' : String(counts.closed)} hint="Delivered or closed" />
        <SummaryCard label="All jobs" value={loading ? '—' : String(counts.all)} hint="Recent history" />
      </section>

      {!loading && rows.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-line/80 bg-panel/80 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Job filters">
            {(
              [
                { key: 'open', label: `Open (${counts.open})` },
                { key: 'ready', label: `Ready (${counts.ready})` },
                { key: 'closed', label: `Closed (${counts.closed})` },
                { key: 'all', label: `All (${counts.all})` },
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
            <label className="sr-only" htmlFor="job-search">
              Search jobs
            </label>
            <input
              id="job-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search WO, plate, complaint…"
              className="w-full rounded-xl border border-line bg-white/90 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
            />
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl border border-line/70 bg-panel/60" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line/90 bg-panel/80 px-6 py-14 text-center backdrop-blur-md">
          <p className="font-display text-xl font-semibold text-ink">No jobs yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Jobs appear after check-in at the garage. Book a service to get started.
          </p>
          <Link
            to={`${base}/book`}
            className="mt-5 inline-flex rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-deep"
          >
            Book a service
          </Link>
        </div>
      ) : sorted.length === 0 ? (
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
            Show all jobs
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {sorted.map((w) => (
            <li key={w.uuid}>
              <Link
                to={`${base}/jobs/${w.uuid}`}
                className="block rounded-2xl border border-line/80 bg-panel/80 p-5 shadow-[0_1px_2px_rgba(18,26,31,0.04)] backdrop-blur-md transition hover:border-brand/40 hover:bg-panel/95"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-semibold text-ink">{w.wo_number}</h2>
                      {w.priority && w.priority !== 'normal' && w.priority !== 'low' ? (
                        <Badge tone={priorityTone(w.priority)}>{statusLabel(w.priority)} priority</Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 font-mono text-sm font-bold tracking-wide text-ink">
                      {w.vehicle?.plate_no || 'Vehicle pending'}
                    </p>
                    <p className="mt-1.5 text-sm text-ink-muted">{w.complaint || 'Service in progress'}</p>
                  </div>
                  <Badge tone={statusTone(w.status)}>{statusLabel(w.status)}</Badge>
                </div>

                <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                  <Meta label="Progress" value={statusHint(w.status)} />
                  <Meta label="Promised" value={w.promised_at ? when(w.promised_at) : 'Not set'} />
                  <Meta
                    label="Payment"
                    value={w.payment_status ? statusLabel(w.payment_status) : 'Not billed yet'}
                  />
                </dl>

                <p className="mt-4 text-sm font-semibold text-brand">View job details →</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SummaryCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string
  value: string
  hint: string
  accent?: 'ok'
}) {
  return (
    <div
      className={`rounded-2xl border border-line/80 bg-panel/80 px-4 py-4 backdrop-blur-md ${
        accent === 'ok' ? 'border-l-4 border-l-emerald-600' : ''
      }`}
    >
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
      <dd className="mt-0.5 text-sm font-semibold text-ink">{value}</dd>
    </div>
  )
}
