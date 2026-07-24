import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Appointment, Invoice, Vehicle, WorkOrder } from '../api/types'
import { useTenantAuth } from '../auth/AuthContext'
import { Badge, Button, statusTone } from '../components/ui'
import { money, statusLabel, when } from '../lib/format'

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

export function HomePage() {
  const { slug, tenant, user, api } = useTenantAuth()
  const base = `/${slug}`
  const brand = tenant?.trade_name || tenant?.legal_name || 'Your garage'
  const displayName = user?.customer?.display_name || user?.name || 'there'
  const firstName = displayName.trim().split(/\s+/)[0] || 'there'

  const [error, setError] = useState<string | null>(null)
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [jobs, setJobs] = useState<WorkOrder[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([
      api.get<Vehicle[]>('/customer/vehicles'),
      api.get<Appointment[]>('/customer/appointments'),
      api.get<WorkOrder[]>('/customer/work-orders'),
      api.get<Invoice[]>('/customer/invoices'),
    ])
      .then(([v, a, j, i]) => {
        if (cancelled) return
        setVehicles(Array.isArray(v) ? v : [])
        setAppointments(Array.isArray(a) ? a : [])
        setJobs(Array.isArray(j) ? j : [])
        setInvoices(Array.isArray(i) ? i : [])
        setError(null)
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof ApiError ? e.message : 'Failed to load your garage overview')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [api, reloadKey])

  const openJobs = jobs
    .filter((j) => OPEN_JOB.has(j.status))
    .sort((a, b) => statusRank(a.status) - statusRank(b.status))
  const upcoming = [...appointments]
    .filter((a) => !['cancelled', 'no_show', 'completed'].includes(a.status))
    .sort((a, b) => new Date(a.scheduled_start).getTime() - new Date(b.scheduled_start).getTime())
  const nextAppointments = upcoming.slice(0, 4)
  const dueInvoices = invoices.filter((inv) => Number(inv.amount_due || 0) > 0)
  const dueTotal = dueInvoices.reduce((s, inv) => s + Number(inv.amount_due || 0), 0)
  const currency = tenant?.currency_code || 'INR'

  return (
    <div className="space-y-6 md:space-y-8">
      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 backdrop-blur-sm">
          <p className="text-sm text-danger">{error}</p>
          <Button type="button" variant="ghost" className="border-red-200 bg-white/80" onClick={reload} disabled={loading}>
            Retry
          </Button>
        </div>
      ) : null}

      <section className="garage-hero anim-rise rounded-3xl px-6 py-9 text-white md:px-10 md:py-12">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/65">
              {brand} · Customer portal
            </p>
            <h1 className="mt-3 font-display text-3xl font-semibold leading-[1.12] tracking-tight md:text-4xl lg:text-[2.75rem]">
              Welcome back, {firstName}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/80 md:text-base">
              Book service, follow workshop progress, and review invoices for your vehicles — all in one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to={`${base}/book`}
              className="inline-flex items-center justify-center rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-deep"
            >
              Book a service
            </Link>
            <Link
              to={`${base}/jobs`}
              className="inline-flex items-center justify-center rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/18"
            >
              Track jobs
            </Link>
          </div>
        </div>
      </section>

      <section className="anim-rise-delay grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Vehicles"
          value={loading ? '—' : String(vehicles.length)}
          hint="On your account"
          to={`${base}/vehicles`}
        />
        <Stat
          label="Open jobs"
          value={loading ? '—' : String(openJobs.length)}
          hint="In the workshop"
          to={`${base}/jobs`}
          tone="brand"
        />
        <Stat
          label="Upcoming"
          value={loading ? '—' : String(upcoming.length)}
          hint="Active appointments"
          to={`${base}/appointments`}
          tone="ok"
        />
        <Stat
          label="Amount due"
          value={loading ? '—' : money(dueTotal, currency)}
          hint={dueInvoices.length ? `${dueInvoices.length} open invoice${dueInvoices.length === 1 ? '' : 's'}` : 'All settled'}
          to={`${base}/invoices`}
          tone={dueTotal > 0 ? 'warn' : 'neutral'}
        />
      </section>

      {dueTotal > 0 && !loading ? (
        <Link
          to={`${base}/invoices`}
          className="anim-fade flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/85 px-5 py-4 backdrop-blur-md transition hover:border-amber-300"
        >
          <div>
            <p className="text-sm font-semibold text-warn">Balance outstanding</p>
            <p className="mt-0.5 text-sm text-ink-muted">
              {money(dueTotal, currency)} across {dueInvoices.length} invoice
              {dueInvoices.length === 1 ? '' : 's'}. Review details and pay at the garage if needed.
            </p>
          </div>
          <span className="text-sm font-semibold text-brand">View invoices →</span>
        </Link>
      ) : null}

      <section className="anim-fade grid gap-5 lg:grid-cols-2">
        <PanelSection
          title="Open jobs"
          action={
            <Link to={`${base}/jobs`} className="text-xs font-semibold text-brand hover:underline">
              View all
            </Link>
          }
        >
          {loading ? (
            <SkeletonRows />
          ) : openJobs.length === 0 ? (
            <EmptyBlock
              title="No open jobs"
              hint="Jobs appear after check-in. Book a service to get started."
              cta={{ to: `${base}/book`, label: 'Book a service' }}
            />
          ) : (
            <ul className="space-y-2.5">
              {openJobs.slice(0, 5).map((j) => (
                <li key={j.uuid}>
                  <Link
                    to={`${base}/jobs/${j.uuid}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/90 bg-white/55 px-3.5 py-3 transition hover:border-brand/40 hover:bg-white/90"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{j.wo_number}</p>
                      <p className="mt-0.5 truncate text-sm text-ink-muted">
                        {j.vehicle?.plate_no || 'Vehicle'} · {j.complaint || 'Service in progress'}
                      </p>
                      {j.promised_at ? (
                        <p className="mt-1 text-xs text-ink-muted">Promised {when(j.promised_at)}</p>
                      ) : null}
                    </div>
                    <Badge tone={statusTone(j.status)}>{statusLabel(j.status)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PanelSection>

        <PanelSection
          title="Upcoming appointments"
          action={
            <Link to={`${base}/appointments`} className="text-xs font-semibold text-brand hover:underline">
              View all
            </Link>
          }
        >
          {loading ? (
            <SkeletonRows />
          ) : nextAppointments.length === 0 ? (
            <EmptyBlock
              title="Nothing scheduled"
              hint="Request an appointment when you are ready for service."
              cta={{ to: `${base}/book`, label: 'Book a service' }}
            />
          ) : (
            <ul className="space-y-2.5">
              {nextAppointments.map((a) => (
                <li key={a.uuid}>
                  <Link
                    to={`${base}/appointments`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/90 bg-white/55 px-3.5 py-3 transition hover:border-brand/40 hover:bg-white/90"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{a.vehicle?.plate_no || 'Vehicle'}</p>
                      <p className="mt-0.5 text-sm text-ink-muted">{when(a.scheduled_start)}</p>
                      {a.notes ? <p className="mt-1 truncate text-xs text-ink-muted">{a.notes}</p> : null}
                    </div>
                    <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PanelSection>
      </section>

      <section className="anim-fade grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <PanelSection
          title="Your vehicles"
          action={
            <Link to={`${base}/vehicles`} className="text-xs font-semibold text-brand hover:underline">
              Manage
            </Link>
          }
        >
          {loading ? (
            <SkeletonRows count={3} />
          ) : vehicles.length === 0 ? (
            <EmptyBlock
              title="No vehicles on file"
              hint="Ask the garage to link your registration to this account."
            />
          ) : (
            <ul className="space-y-2">
              {vehicles.slice(0, 5).map((v) => (
                <li key={v.uuid}>
                  <Link
                    to={`${base}/vehicles`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line/90 bg-white/55 px-3.5 py-2.5 transition hover:border-brand/35 hover:bg-white/90"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-bold tracking-wide text-ink">{v.plate_no}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {[v.make, v.model, v.year].filter(Boolean).join(' · ') || 'Details pending'}
                        {v.color ? ` · ${v.color}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-brand">Details →</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PanelSection>

        <PanelSection title="Quick actions">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {(
              [
                {
                  to: `${base}/book`,
                  title: 'Book a service',
                  body: 'Request oil change, inspection, or repairs.',
                },
                {
                  to: `${base}/jobs`,
                  title: 'Track jobs',
                  body: 'Follow status from check-in to ready.',
                },
                {
                  to: `${base}/appointments`,
                  title: 'Appointments',
                  body: 'Review upcoming visits and history.',
                },
                {
                  to: `${base}/invoices`,
                  title: 'Invoices',
                  body: 'View bills and remaining balances.',
                },
              ] as const
            ).map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-xl border border-line/90 bg-white/55 px-4 py-3.5 transition hover:border-brand/40 hover:bg-white/90"
              >
                <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{item.body}</p>
              </Link>
            ))}
          </div>
        </PanelSection>
      </section>
    </div>
  )
}

function statusRank(status: string) {
  const order = [
    'ready',
    'qc',
    'awaiting_approval',
    'in_progress',
    'parts_pending',
    'approved',
    'estimate_pending',
    'inspection',
    'checked_in',
    'on_hold',
    'draft',
  ]
  const i = order.indexOf(status)
  return i === -1 ? 99 : i
}

function PanelSection({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-line/80 bg-panel/80 p-5 shadow-[0_1px_2px_rgba(18,26,31,0.04)] backdrop-blur-md md:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  )
}

function EmptyBlock({
  title,
  hint,
  cta,
}: {
  title: string
  hint: string
  cta?: { to: string; label: string }
}) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white/40 px-4 py-8 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm text-ink-muted">{hint}</p>
      {cta ? (
        <Link to={cta.to} className="mt-3 inline-flex text-sm font-semibold text-brand hover:underline">
          {cta.label}
        </Link>
      ) : null}
    </div>
  )
}

function SkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-2.5" aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-xl bg-surface/80" />
      ))}
    </div>
  )
}

function Stat({
  label,
  value,
  hint,
  to,
  tone = 'neutral',
}: {
  label: string
  value: string
  hint: string
  to: string
  tone?: 'neutral' | 'ok' | 'warn' | 'brand'
}) {
  const bar =
    tone === 'ok'
      ? 'border-l-emerald-600'
      : tone === 'warn'
        ? 'border-l-amber-500'
        : tone === 'brand'
          ? 'border-l-brand'
          : 'border-l-steel/40'

  return (
    <Link
      to={to}
      className={`block rounded-2xl border border-line/80 border-l-4 ${bar} bg-panel/80 px-4 py-4 shadow-[0_1px_2px_rgba(18,26,31,0.04)] backdrop-blur-md transition hover:border-brand/30 hover:bg-panel/95`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </Link>
  )
}
