import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { WorkOrder } from '../api/types'
import { useTenantAuth } from '../auth/AuthContext'
import { Badge, Button, statusTone } from '../components/ui'
import { money, statusLabel, when } from '../lib/format'

const FLOW = [
  { key: 'checked_in', label: 'Checked in' },
  { key: 'inspection', label: 'Inspection' },
  { key: 'estimate', label: 'Estimate' },
  { key: 'approved', label: 'Approved' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'qc', label: 'Quality check' },
  { key: 'ready', label: 'Ready' },
] as const

function flowIndex(status: string): number {
  switch (status) {
    case 'draft':
      return -1
    case 'checked_in':
      return 0
    case 'inspection':
      return 1
    case 'estimate_pending':
    case 'awaiting_approval':
      return 2
    case 'approved':
    case 'parts_pending':
      return 3
    case 'in_progress':
    case 'on_hold':
      return 4
    case 'qc':
      return 5
    case 'ready':
    case 'invoiced':
    case 'partially_paid':
    case 'paid':
    case 'delivered':
    case 'closed':
      return 6
    default:
      return 1
  }
}

function statusHint(status: string) {
  switch (status) {
    case 'checked_in':
      return 'Your vehicle has been received at the garage.'
    case 'inspection':
      return 'Technicians are inspecting the vehicle and diagnosing the issue.'
    case 'estimate_pending':
      return 'An estimate is being prepared for your review.'
    case 'awaiting_approval':
      return 'Waiting for your approval before work continues.'
    case 'approved':
      return 'Estimate approved — the garage can proceed.'
    case 'parts_pending':
      return 'Waiting for parts before work can finish.'
    case 'in_progress':
      return 'Repair or service work is underway.'
    case 'on_hold':
      return 'This job is temporarily on hold.'
    case 'qc':
      return 'Quality checks are in progress before release.'
    case 'ready':
      return 'Your vehicle is ready for pickup.'
    case 'delivered':
      return 'Vehicle has been delivered.'
    case 'cancelled':
      return 'This job was cancelled.'
    default:
      return 'Live workshop status for this work order.'
  }
}

export function JobDetailPage() {
  const { uuid = '' } = useParams()
  const { api, slug, tenant } = useTenantAuth()
  const base = `/${slug}`
  const currency = tenant?.currency_code || 'INR'
  const brand = tenant?.trade_name || tenant?.legal_name || 'the garage'

  const [wo, setWo] = useState<WorkOrder | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api
      .get<WorkOrder>(`/customer/work-orders/${uuid}`)
      .then((data) => {
        if (cancelled) return
        setWo(data)
        setError(null)
      })
      .catch((e) => {
        if (cancelled) return
        setWo(null)
        setError(e instanceof ApiError ? e.message : 'Failed to load job')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [api, uuid, reloadKey])

  const step = wo ? flowIndex(wo.status) : -1
  const lines = wo?.lines || []
  const lineTotal = useMemo(
    () => lines.reduce((sum, line) => sum + Number(line.line_total || 0), 0),
    [lines],
  )
  const vehicleTitle = wo?.vehicle
    ? [wo.vehicle.make, wo.vehicle.model, wo.vehicle.year].filter(Boolean).join(' ') || 'Vehicle'
    : 'Vehicle'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted">Work order</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-ink">
            {loading ? 'Loading…' : wo?.wo_number || 'Job'}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {wo?.vehicle?.plate_no
              ? `${wo.vehicle.plate_no} · ${vehicleTitle}`
              : `Track live workshop progress at ${brand}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            className="inline-flex items-center justify-center rounded-xl border border-line bg-white/85 px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-white disabled:opacity-50"
          >
            Refresh
          </button>
          <Link
            to={`${base}/jobs`}
            className="inline-flex items-center justify-center rounded-xl border border-line bg-white/85 px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-white"
          >
            All jobs
          </Link>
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

      {loading && !wo ? (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="h-80 animate-pulse rounded-2xl border border-line/70 bg-panel/60" />
          <div className="h-80 animate-pulse rounded-2xl border border-line/70 bg-panel/60" />
        </div>
      ) : null}

      {!loading && !wo && !error ? (
        <div className="rounded-2xl border border-dashed border-line/90 bg-panel/80 px-6 py-14 text-center backdrop-blur-md">
          <p className="font-display text-xl font-semibold text-ink">Job not found</p>
          <p className="mt-2 text-sm text-ink-muted">This work order is not linked to your account.</p>
          <Link to={`${base}/jobs`} className="mt-4 inline-flex text-sm font-semibold text-brand hover:underline">
            Back to jobs
          </Link>
        </div>
      ) : null}

      {wo ? (
        <>
          <section className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone(wo.status)}>{statusLabel(wo.status)}</Badge>
                  {wo.priority && wo.priority !== 'normal' && wo.priority !== 'low' ? (
                    <Badge tone={wo.priority === 'high' || wo.priority === 'urgent' ? 'danger' : 'warn'}>
                      {statusLabel(wo.priority)} priority
                    </Badge>
                  ) : null}
                  {wo.payment_status ? <Badge>{statusLabel(wo.payment_status)}</Badge> : null}
                </div>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">{statusHint(wo.status)}</p>
              </div>
              {wo.vehicle?.uuid ? (
                <Link
                  to={`${base}/book?vehicle=${encodeURIComponent(wo.vehicle.uuid)}`}
                  className="inline-flex rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-deep"
                >
                  Book related service
                </Link>
              ) : null}
            </div>

            <ol className="mt-6 grid gap-2 sm:grid-cols-7">
              {FLOW.map((item, index) => {
                const done = step > index
                const current = step === index
                return (
                  <li
                    key={item.key}
                    className={`rounded-xl px-2.5 py-3 text-center ${
                      current
                        ? 'bg-forest text-white'
                        : done
                          ? 'bg-emerald-50 text-ok'
                          : 'bg-surface/70 text-ink-muted'
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wide opacity-80">{index + 1}</p>
                    <p className="mt-1 text-xs font-semibold leading-tight">{item.label}</p>
                  </li>
                )
              })}
            </ol>
          </section>

          <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="space-y-5">
              <section className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
                <h2 className="font-display text-lg font-semibold text-ink">Complaint / request</h2>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                  {wo.complaint || 'No complaint notes were recorded for this visit.'}
                </p>
                {wo.customer_notes ? (
                  <p className="mt-4 rounded-xl bg-surface/55 px-3.5 py-3 text-sm text-ink">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Your notes · </span>
                    {wo.customer_notes}
                  </p>
                ) : null}
              </section>

              <section className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-ink">Service lines</h2>
                    <p className="mt-1 text-sm text-ink-muted">Parts and labour shared for this job.</p>
                  </div>
                  {lines.length > 0 ? (
                    <p className="font-display text-lg font-bold tabular-nums text-ink">
                      {money(lineTotal, currency)}
                    </p>
                  ) : null}
                </div>

                {lines.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-line bg-surface/40 px-4 py-8 text-center">
                    <p className="text-sm font-semibold text-ink">No lines shared yet</p>
                    <p className="mt-1 text-sm text-ink-muted">
                      Estimate and billable items appear here once the garage adds them.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 overflow-hidden rounded-xl border border-line">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-surface/80 text-xs uppercase tracking-wide text-ink-muted">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">Description</th>
                          <th className="px-3 py-2.5 text-right font-semibold">Qty</th>
                          <th className="px-3 py-2.5 text-right font-semibold">Rate</th>
                          <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((line, i) => (
                          <tr key={i} className="border-t border-line">
                            <td className="px-3 py-2.5">
                              <p className="font-medium text-ink">{line.description}</p>
                              <p className="text-xs capitalize text-ink-muted">
                                {line.line_type ? statusLabel(line.line_type) : 'Line'}
                                {line.is_billable === false ? ' · estimate' : ''}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">{Number(line.qty)}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">
                              {money(line.unit_price, currency)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">
                              {money(line.line_total, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
                <h2 className="font-display text-lg font-semibold text-ink">Status timeline</h2>
                {(wo.timeline || []).length === 0 ? (
                  <p className="mt-3 text-sm text-ink-muted">No status history has been recorded yet.</p>
                ) : (
                  <ol className="mt-4 space-y-3">
                    {(wo.timeline || []).map((event, i) => (
                      <li key={`${event.to_status}-${event.at}-${i}`} className="flex gap-3">
                        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-forest" />
                        <div className="min-w-0 flex-1 rounded-xl border border-line/80 bg-white/55 px-3.5 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold capitalize text-ink">{statusLabel(event.to_status)}</p>
                            <p className="text-xs text-ink-muted">{when(event.at)}</p>
                          </div>
                          {event.from_status ? (
                            <p className="mt-0.5 text-xs capitalize text-ink-muted">
                              From {statusLabel(event.from_status)}
                            </p>
                          ) : null}
                          {event.note ? <p className="mt-1.5 text-sm text-ink">{event.note}</p> : null}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>

            <aside className="space-y-5">
              <section className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
                <h2 className="font-display text-lg font-semibold text-ink">Vehicle</h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <MetaRow label="Plate" value={wo.vehicle?.plate_no || '—'} mono />
                  <MetaRow label="Vehicle" value={vehicleTitle} />
                  <MetaRow label="Color" value={wo.vehicle?.color || '—'} />
                  <MetaRow
                    label="Odometer in"
                    value={
                      wo.odometer_in != null && wo.odometer_in !== ''
                        ? `${Number(wo.odometer_in).toLocaleString()} km`
                        : '—'
                    }
                  />
                </dl>
                {wo.vehicle?.uuid ? (
                  <Link
                    to={`${base}/vehicles`}
                    className="mt-4 inline-flex text-sm font-semibold text-brand hover:underline"
                  >
                    View my vehicles →
                  </Link>
                ) : null}
              </section>

              <section className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
                <h2 className="font-display text-lg font-semibold text-ink">Schedule</h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <MetaRow label="Checked in" value={when(wo.checked_in_at)} />
                  <MetaRow label="Service started" value={when(wo.service_started_at)} />
                  <MetaRow label="Promised" value={when(wo.promised_at)} />
                  <MetaRow label="Ready" value={when(wo.ready_at)} />
                  <MetaRow label="Delivered" value={when(wo.delivered_at)} />
                </dl>
              </section>

              <section className="rounded-2xl border border-line/80 bg-panel/80 p-5 backdrop-blur-md md:p-6">
                <h2 className="font-display text-lg font-semibold text-ink">Quick links</h2>
                <div className="mt-4 flex flex-col gap-2">
                  <Link
                    to={`${base}/appointments`}
                    className="rounded-xl border border-line bg-white/70 px-3.5 py-2.5 text-sm font-semibold text-ink transition hover:border-brand/40"
                  >
                    Appointments
                  </Link>
                  <Link
                    to={`${base}/invoices`}
                    className="rounded-xl border border-line bg-white/70 px-3.5 py-2.5 text-sm font-semibold text-ink transition hover:border-brand/40"
                  >
                    Invoices
                  </Link>
                  <Link
                    to={`${base}/book`}
                    className="rounded-xl border border-line bg-white/70 px-3.5 py-2.5 text-sm font-semibold text-ink transition hover:border-brand/40"
                  >
                    Book another service
                  </Link>
                </div>
              </section>
            </aside>
          </div>
        </>
      ) : null}
    </div>
  )
}

function MetaRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line/60 pb-3 last:border-0 last:pb-0">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={`text-right font-semibold text-ink ${mono ? 'font-mono tracking-wide' : ''}`}>{value}</dd>
    </div>
  )
}
