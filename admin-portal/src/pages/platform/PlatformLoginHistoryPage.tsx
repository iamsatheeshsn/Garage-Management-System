import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import type { PageMeta } from '../../api/types'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import {
  Badge,
  Button,
  ErrorBanner,
  Input,
  Modal,
  PaginationBar,
  Panel,
  Select,
  Table,
} from '../../components/ui'
import { statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE } from '../../lib/pagination'

type SessionRow = {
  id: number
  action: string
  event: 'login' | 'logout'
  event_label: string
  realm: string
  realm_label: string
  actor_type: string
  actor_id?: number | null
  actor_name?: string | null
  actor_email?: string | null
  tenant?: { uuid: string; slug: string; legal_name: string } | null
  ip_address?: string | null
  user_agent?: string | null
  client: string
  created_at?: string | null
}

type Payload = {
  filters: {
    from: string
    to: string
    event?: string | null
    realm?: string | null
    q?: string | null
    tenant_uuid?: string | null
  }
  scope?: {
    mode: 'platform' | 'tenant'
    uuid?: string | null
    slug?: string | null
    legal_name?: string | null
  }
  summary: {
    total: number
    today: number
    logins: number
    logouts: number
    platform: number
    staff: number
    customer: number
    unique_actors: number
    unique_ips: number
  }
  by_realm: { realm: string; label: string; logins: number; logouts: number }[]
  top_ips: { ip_address: string; events: number }[]
  realms: string[]
  events: string[]
  sessions: SessionRow[]
  generated_at?: string
}

function defaultFrom() {
  const d = new Date()
  d.setDate(d.getDate() - 30)
  return d.toISOString().slice(0, 10)
}

function defaultTo() {
  return new Date().toISOString().slice(0, 10)
}

function realmTone(realm: string): 'brand' | 'ok' | 'warn' | 'neutral' {
  if (realm === 'platform') return 'brand'
  if (realm === 'staff') return 'ok'
  if (realm === 'customer') return 'warn'
  return 'neutral'
}

function eventTone(event: string): 'ok' | 'neutral' {
  return event === 'login' ? 'ok' : 'neutral'
}

export function PlatformLoginHistoryPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery

  const [from, setFrom] = useState(defaultFrom)
  const [to, setTo] = useState(defaultTo)
  const [eventFilter, setEventFilter] = useState('')
  const [realmFilter, setRealmFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [summary, setSummary] = useState<Payload['summary'] | null>(null)
  const [byRealm, setByRealm] = useState<Payload['by_realm']>([])
  const [topIps, setTopIps] = useState<Payload['top_ips']>([])
  const [rows, setRows] = useState<SessionRow[]>([])
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [viewing, setViewing] = useState<SessionRow | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Payload>('/platform/audit/logins', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          from,
          to,
          ...(eventFilter ? { event: eventFilter } : {}),
          ...(realmFilter ? { realm: realmFilter } : {}),
          ...(q ? { q } : {}),
          ...tenantQueryRef.current,
        })
        setSummary(res.data.summary)
        setByRealm(res.data.by_realm || [])
        setTopIps(res.data.top_ips || [])
        setRows(Array.isArray(res.data.sessions) ? res.data.sessions : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setGeneratedAt(res.data.generated_at || null)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load login history')
      } finally {
        setLoading(false)
      }
    },
    [page, from, to, eventFilter, realmFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, from, to, eventFilter, realmFilter, selectedTenantUuid])

  useEffect(() => {
    setPage(1)
  }, [from, to, eventFilter, realmFilter, selectedTenantUuid])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const subtitle = useMemo(
    () =>
      selectedTenant
        ? `Sign-in and sign-out history for ${selectedTenant.legal_name} — staff and customer sessions with IP, client, and realm context.`
        : 'Authentication history across platform, staff, and customer portals — successful sessions, unique actors and IPs, with client fingerprint detail.',
    [selectedTenant],
  )

  const realmMax = useMemo(
    () => Math.max(1, ...byRealm.map((r) => r.logins + r.logouts)),
    [byRealm],
  )

  async function openDetail(row: SessionRow) {
    setDetailLoading(true)
    setViewing(row)
    try {
      const detail = await api.get<SessionRow>(`/platform/audit/logins/${row.id}`)
      setViewing(detail)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load session detail')
    } finally {
      setDetailLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Audit</p>
              {selectedTenant ? (
                <Badge tone="brand">{selectedTenant.slug}</Badge>
              ) : (
                <Badge tone="neutral">All realms</Badge>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Login History
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/audit/logs"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Full audit logs
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page)}>
              Refresh
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Sessions in range" value={String(summary?.total ?? 0)} hint="Logins + logouts" />
        <Kpi label="Today" value={String(summary?.today ?? 0)} hint="Since midnight" tone="ok" />
        <Kpi
          label="Successful logins"
          value={String(summary?.logins ?? 0)}
          hint={`${summary?.unique_actors ?? 0} unique users`}
          tone="brand"
        />
        <Kpi
          label="Unique IPs"
          value={String(summary?.unique_ips ?? 0)}
          hint={`${summary?.logouts ?? 0} logouts recorded`}
          tone="warn"
        />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">From</label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">To</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Event</label>
            <Select className="w-36" value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}>
              <option value="">All events</option>
              <option value="login">Logins</option>
              <option value="logout">Logouts</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Realm</label>
            <Select className="w-40" value={realmFilter} onChange={(e) => setRealmFilter(e.target.value)}>
              <option value="">All realms</option>
              <option value="platform">Platform</option>
              <option value="staff">Staff</option>
              <option value="customer">Customer</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-48"
              placeholder="Email, IP, agent…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(1)}>
            {loading ? 'Loading…' : 'Apply'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setFrom(defaultFrom())
              setTo(defaultTo())
              setEventFilter('')
              setRealmFilter('')
              setQDraft('')
              setQ('')
            }}
          >
            Reset
          </Button>
        </div>
      </Panel>

      <section className="grid gap-4 xl:grid-cols-3">
        <Panel className="xl:col-span-2">
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold">Activity by realm</h2>
            <p className="mt-0.5 text-sm text-ink-muted">Login vs logout volume in the selected period</p>
          </div>
          {byRealm.every((r) => r.logins + r.logouts === 0) ? (
            <p className="py-8 text-center text-sm text-ink-muted">No authentication events in this window.</p>
          ) : (
            <ul className="space-y-4">
              {byRealm.map((r) => {
                const total = r.logins + r.logouts
                return (
                  <li key={r.realm}>
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2 font-semibold">
                        <Badge tone={realmTone(r.realm)}>{r.label}</Badge>
                      </span>
                      <span className="tabular-nums text-ink-muted">
                        {r.logins} in · {r.logouts} out
                      </span>
                    </div>
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-surface">
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${total ? (r.logins / realmMax) * 100 : 0}%` }}
                        title={`${r.logins} logins`}
                      />
                      <div
                        className="h-full bg-slate-400"
                        style={{ width: `${total ? (r.logouts / realmMax) * 100 : 0}%` }}
                        title={`${r.logouts} logouts`}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="mt-4 flex gap-4 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Logins
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-slate-400" /> Logouts
            </span>
          </div>
        </Panel>

        <Panel>
          <h2 className="font-display text-lg font-semibold">Top IP addresses</h2>
          <p className="mt-0.5 mb-4 text-sm text-ink-muted">Most frequent sources</p>
          {topIps.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">No IP data.</p>
          ) : (
            <ul className="divide-y divide-line">
              {topIps.map((ip) => (
                <li key={ip.ip_address} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="font-mono text-xs font-semibold">{ip.ip_address}</span>
                  <span className="tabular-nums text-ink-muted">{ip.events}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Session timeline</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} session event${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No login activity</p>
            <p className="mt-1 text-sm text-ink-muted">Adjust the date range or filters to see authentication events.</p>
          </div>
        ) : (
          <>
            <Table headers={['When', 'Event', 'Realm', 'User', 'Scope', 'Client', 'IP', '']}>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm text-ink-muted whitespace-nowrap">
                    {row.created_at ? when(row.created_at) : '—'}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={eventTone(row.event)}>{row.event_label}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={realmTone(row.realm)}>{row.realm_label}</Badge>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{row.actor_name || '—'}</p>
                    {row.actor_email ? <p className="text-[11px] text-ink-muted">{row.actor_email}</p> : null}
                  </td>
                  <td className="px-3 py-3 text-sm">
                    {row.tenant ? (
                      <>
                        <p className="font-semibold">{row.tenant.legal_name}</p>
                        <p className="font-mono text-[11px] text-ink-muted">{row.tenant.slug}</p>
                      </>
                    ) : (
                      <Badge tone="neutral">Platform</Badge>
                    )}
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">{row.client}</td>
                  <td className="px-3 py-3 font-mono text-xs text-ink-muted">{row.ip_address || '—'}</td>
                  <td className="px-3 py-3">
                    <Button
                      type="button"
                      variant="ghost"
                      className="!px-2.5 !py-1.5 !text-xs"
                      onClick={() => void openDetail(row)}
                    >
                      View
                    </Button>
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

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? `Session #${viewing.id}` : 'Session'}
        wide
      >
        {viewing ? (
          <div className="space-y-4">
            {detailLoading ? <p className="text-sm text-ink-muted">Loading detail…</p> : null}
            <div className="flex flex-wrap gap-2">
              <Badge tone={eventTone(viewing.event)}>{viewing.event_label}</Badge>
              <Badge tone={realmTone(viewing.realm)}>{viewing.realm_label}</Badge>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">When</dt>
                <dd className="mt-0.5">{viewing.created_at ? when(viewing.created_at) : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Action</dt>
                <dd className="mt-0.5 font-mono text-xs">{viewing.action}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">User</dt>
                <dd className="mt-0.5">
                  {viewing.actor_name || '—'}
                  {viewing.actor_email ? (
                    <span className="block text-xs text-ink-muted">{viewing.actor_email}</span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Scope</dt>
                <dd className="mt-0.5">
                  {viewing.tenant
                    ? `${viewing.tenant.legal_name} (${viewing.tenant.slug})`
                    : 'Platform'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Client</dt>
                <dd className="mt-0.5">{viewing.client}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">IP address</dt>
                <dd className="mt-0.5 font-mono text-xs">{viewing.ip_address || '—'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">User agent</dt>
                <dd className="mt-0.5 break-all text-xs text-ink-muted">{viewing.user_agent || '—'}</dd>
              </div>
            </dl>
            <div className="flex justify-end border-t border-line pt-4">
              <Button type="button" onClick={() => setViewing(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string
  value: string
  hint: string
  tone?: 'ok' | 'warn' | 'danger' | 'brand'
}) {
  const bar =
    tone === 'ok'
      ? 'border-l-emerald-500'
      : tone === 'warn'
        ? 'border-l-amber-500'
        : tone === 'danger'
          ? 'border-l-rose-500'
          : tone === 'brand'
            ? 'border-l-brand'
            : 'border-l-line'
  return (
    <div
      className={`rounded-2xl border border-line border-l-4 ${bar} bg-panel px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
