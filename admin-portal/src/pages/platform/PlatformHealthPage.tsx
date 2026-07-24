import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import { Badge, Button, ErrorBanner, Panel } from '../../components/ui'
import { when } from '../../lib/format'

type HealthComponent = {
  key: string
  label: string
  status: string
  detail: string
}

type HealthPayload = {
  overall: 'healthy' | 'degraded' | 'critical' | string
  checked_at: string
  latency_ms: number
  components: HealthComponent[]
  runtime: {
    php_version: string
    laravel_version: string
    app_env: string
    app_debug: boolean
    timezone: string
    queue_connection: string
    cache_store: string
  }
  platform: {
    garages_total: number
    garages_active: number
    garages_trial: number
    garages_suspended: number
    platform_users: number
  }
}

type CheckHistory = { at: string; overall: string; latency_ms: number }

function toneForStatus(status: string): 'ok' | 'warn' | 'danger' | 'neutral' {
  const s = status.toLowerCase()
  if (s === 'ok' || s === 'healthy') return 'ok'
  if (s === 'warn' || s === 'degraded') return 'warn'
  if (s === 'error' || s === 'critical') return 'danger'
  return 'neutral'
}

function overallLabel(overall: string) {
  if (overall === 'healthy') return 'All systems healthy'
  if (overall === 'degraded') return 'Degraded — review warnings'
  if (overall === 'critical') return 'Critical — action required'
  return overall
}

export function PlatformHealthPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const [data, setData] = useState<HealthPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [history, setHistory] = useState<CheckHistory[]>([])
  const [autoRefresh, setAutoRefresh] = useState(true)

  const load = useCallback(async (soft = false) => {
    if (soft) setBusy(true)
    else setLoading(true)
    try {
      const d = await apiRef.current.get<HealthPayload>('/platform/health')
      setData(d)
      setError(null)
      setHistory((prev) =>
        [{ at: d.checked_at, overall: d.overall, latency_ms: d.latency_ms }, ...prev].slice(0, 8),
      )
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Health check failed')
    } finally {
      setLoading(false)
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!autoRefresh) return
    const id = window.setInterval(() => void load(true), 60_000)
    return () => window.clearInterval(id)
  }, [autoRefresh, load])

  const overall = data?.overall || '…'
  const healthy = overall === 'healthy'
  const okCount = useMemo(
    () => (data?.components || []).filter((c) => c.status === 'ok').length,
    [data?.components],
  )
  const warnCount = useMemo(
    () => (data?.components || []).filter((c) => c.status === 'warn').length,
    [data?.components],
  )
  const errCount = useMemo(
    () => (data?.components || []).filter((c) => c.status === 'error').length,
    [data?.components],
  )

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Dashboard</p>
              <Badge tone={toneForStatus(overall)}>{overallLabel(overall)}</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              System Health
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Live status of the SaaS control plane — API, database, cache, storage, and queue — plus runtime
              configuration and platform occupancy.
            </p>
            {data?.checked_at ? (
              <p className="mt-2 text-xs text-ink-muted">
                Last check {when(data.checked_at)}
                {typeof data.latency_ms === 'number' ? ` · Probe ${data.latency_ms} ms` : ''}
                {autoRefresh ? ' · Auto-refresh every 60s' : ''}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setAutoRefresh((v) => !v)}
            >
              {autoRefresh ? 'Pause auto-refresh' : 'Enable auto-refresh'}
            </Button>
            <Button type="button" variant="secondary" disabled={busy || loading} onClick={() => void load(true)}>
              {busy ? 'Checking…' : 'Run check'}
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-line bg-panel" />
          ))}
        </div>
      ) : (
        <>
          <section
            className={`rounded-2xl border p-5 md:p-6 ${
              healthy
                ? 'border-emerald-200 bg-emerald-50/60'
                : overall === 'degraded'
                  ? 'border-amber-200 bg-amber-50/60'
                  : 'border-rose-200 bg-rose-50/60'
            }`}
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">Overall status</p>
                <p className="mt-1 font-display text-2xl font-bold text-ink">{overallLabel(overall)}</p>
                <p className="mt-1 text-sm text-ink-muted">
                  {okCount} ok · {warnCount} warning · {errCount} error
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Probe latency</p>
                <p className="mt-1 font-display text-3xl font-bold tabular-nums text-ink">
                  {data?.latency_ms ?? '—'}
                  <span className="ml-1 text-base font-semibold text-ink-muted">ms</span>
                </p>
              </div>
            </div>
          </section>

          <section>
            <SectionLabel>Components</SectionLabel>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {(data?.components || []).map((c) => (
                <ComponentCard key={c.key} component={c} />
              ))}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <Panel>
              <h2 className="font-display text-lg font-semibold">Runtime</h2>
              <p className="mt-0.5 text-sm text-ink-muted">Application environment for this control plane</p>
              <dl className="mt-4 space-y-2.5">
                <RuntimeRow label="PHP" value={data?.runtime.php_version} />
                <RuntimeRow label="Laravel" value={data?.runtime.laravel_version} />
                <RuntimeRow label="Environment" value={data?.runtime.app_env} />
                <RuntimeRow
                  label="Debug mode"
                  value={
                    <Badge tone={data?.runtime.app_debug ? 'warn' : 'ok'}>
                      {data?.runtime.app_debug ? 'On' : 'Off'}
                    </Badge>
                  }
                />
                <RuntimeRow label="Timezone" value={data?.runtime.timezone} />
                <RuntimeRow label="Queue connection" value={data?.runtime.queue_connection} />
                <RuntimeRow label="Cache store" value={data?.runtime.cache_store} />
              </dl>
            </Panel>

            <Panel>
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">Platform occupancy</h2>
                  <p className="mt-0.5 text-sm text-ink-muted">Garage footprint on this instance</p>
                </div>
                <Link to="/platform" className="text-sm font-semibold text-brand hover:underline">
                  Dashboard
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <OccupancyTile label="Garages" value={data?.platform.garages_total} />
                <OccupancyTile label="Active" value={data?.platform.garages_active} tone="ok" />
                <OccupancyTile label="Trial" value={data?.platform.garages_trial} tone="brand" />
                <OccupancyTile label="Suspended" value={data?.platform.garages_suspended} tone="danger" />
              </div>
              <p className="mt-4 text-sm text-ink-muted">
                Platform users:{' '}
                <span className="font-semibold text-ink">{data?.platform.platform_users ?? '—'}</span>
              </p>
            </Panel>
          </section>

          <section className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <Panel className="!p-0 overflow-hidden">
              <div className="border-b border-line px-5 py-4">
                <h2 className="font-display text-lg font-semibold">Recent checks</h2>
                <p className="text-sm text-ink-muted">Session history from this browser</p>
              </div>
              {history.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-ink-muted">No checks yet.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {history.map((h, i) => (
                    <li key={`${h.at}-${i}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{when(h.at)}</p>
                        <p className="text-xs text-ink-muted">{h.latency_ms} ms probe</p>
                      </div>
                      <Badge tone={toneForStatus(h.overall)}>{h.overall}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <div className="space-y-3">
              <SectionLabel>Related</SectionLabel>
              <QuickLink to="/platform" title="Platform dashboard" desc="KPIs & trial watchlist" />
              <QuickLink to="/platform/analytics" title="SaaS Analytics" desc="Growth & activation" />
              <QuickLink to="/platform/tenants" title="Garages" desc="Tenant management" />
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">{children}</p>
}

function ComponentCard({ component }: { component: HealthComponent }) {
  const tone = toneForStatus(component.status)
  const border =
    tone === 'ok'
      ? 'border-l-emerald-500'
      : tone === 'warn'
        ? 'border-l-amber-500'
        : tone === 'danger'
          ? 'border-l-rose-500'
          : 'border-l-slate-300'

  return (
    <div
      className={`rounded-2xl border border-line border-l-4 bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${border}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">{component.label}</p>
        <Badge tone={tone}>{component.status}</Badge>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink">{component.detail}</p>
    </div>
  )
}

function RuntimeRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface/70 px-3 py-2.5">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="text-sm font-semibold text-ink">{value ?? '—'}</dd>
    </div>
  )
}

function OccupancyTile({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value?: number
  tone?: 'neutral' | 'ok' | 'brand' | 'danger'
}) {
  const bar =
    tone === 'ok'
      ? 'from-emerald-500 to-emerald-700'
      : tone === 'brand'
        ? 'from-brand to-brand-deep'
        : tone === 'danger'
          ? 'from-rose-500 to-rose-700'
          : 'from-brand to-brand-deep'

  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-surface/50 p-4">
      <div className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${bar}`} />
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums">{value ?? '—'}</p>
    </div>
  )
}

function QuickLink({ to, title, desc }: { to: string; title: string; desc: string }) {
  return (
    <Link
      to={to}
      className="group block rounded-2xl border border-line bg-panel p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-brand/30 hover:shadow-md"
    >
      <p className="font-display text-base font-semibold text-ink group-hover:text-brand">{title}</p>
      <p className="mt-1 text-sm text-ink-muted">{desc}</p>
    </Link>
  )
}
