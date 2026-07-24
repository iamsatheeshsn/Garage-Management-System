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

type ActivityRow = {
  id: number
  action: string
  action_label: string
  category: string
  domain: string
  domain_label: string
  actor_type: string
  actor_id?: number | null
  actor_name?: string | null
  actor_email?: string | null
  tenant?: { uuid: string; slug: string; legal_name: string } | null
  entity_type?: string | null
  entity_id?: number | null
  entity_label?: string | null
  ip_address?: string | null
  user_agent?: string | null
  created_at?: string | null
  has_diff: boolean
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
}

type Payload = {
  filters: {
    from: string
    to: string
    action?: string | null
    domain?: string | null
    category?: string | null
    actor_type?: string | null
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
    with_diff: number
    permission_changes: number
    unique_actors: number
    platform_events: number
    tenant_events: number
  }
  by_domain: { domain: string; label: string; count: number }[]
  top_actions: { action: string; label: string; events: number }[]
  daily: { date: string; label: string; events: number }[]
  actions: string[]
  actor_types: string[]
  categories: string[]
  domains: string[]
  activities: ActivityRow[]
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

function actorTone(type: string): 'brand' | 'ok' | 'warn' | 'neutral' {
  if (type === 'platform_user') return 'brand'
  if (type === 'staff_user') return 'ok'
  if (type === 'customer_user') return 'warn'
  return 'neutral'
}

function domainTone(domain: string): 'brand' | 'ok' | 'warn' | 'neutral' {
  if (domain === 'platform') return 'brand'
  if (domain === 'staff') return 'ok'
  if (domain === 'customer') return 'warn'
  return 'neutral'
}

function categoryTone(category: string): 'ok' | 'warn' | 'danger' | 'brand' | 'neutral' {
  if (category === 'permissions') return 'brand'
  if (category === 'creates') return 'ok'
  if (category === 'updates') return 'warn'
  if (category === 'deletes') return 'danger'
  return 'neutral'
}

function actionTone(action: string): 'ok' | 'warn' | 'danger' | 'brand' | 'neutral' {
  if (action.includes('permission') || action.includes('role')) return 'brand'
  if (action.includes('delete') || action.includes('suspend') || action.includes('remove')) return 'danger'
  if (action.includes('create') || action.includes('provision')) return 'ok'
  if (action.includes('update') || action.includes('change')) return 'warn'
  return 'neutral'
}

export function PlatformActivityLogsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery

  const [from, setFrom] = useState(defaultFrom)
  const [to, setTo] = useState(defaultTo)
  const [actionFilter, setActionFilter] = useState('')
  const [domainFilter, setDomainFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [actorTypeFilter, setActorTypeFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [summary, setSummary] = useState<Payload['summary'] | null>(null)
  const [byDomain, setByDomain] = useState<Payload['by_domain']>([])
  const [topActions, setTopActions] = useState<Payload['top_actions']>([])
  const [daily, setDaily] = useState<Payload['daily']>([])
  const [actions, setActions] = useState<string[]>([])
  const [actorTypes, setActorTypes] = useState<string[]>([])
  const [rows, setRows] = useState<ActivityRow[]>([])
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
  const [viewing, setViewing] = useState<ActivityRow | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Payload>('/platform/audit/activity', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          from,
          to,
          ...(actionFilter ? { action: actionFilter } : {}),
          ...(domainFilter ? { domain: domainFilter } : {}),
          ...(categoryFilter ? { category: categoryFilter } : {}),
          ...(actorTypeFilter ? { actor_type: actorTypeFilter } : {}),
          ...(q ? { q } : {}),
          ...tenantQueryRef.current,
        })
        setSummary(res.data.summary)
        setByDomain(res.data.by_domain || [])
        setTopActions(res.data.top_actions || [])
        setDaily(res.data.daily || [])
        setActions(res.data.actions || [])
        setActorTypes(res.data.actor_types || [])
        setRows(Array.isArray(res.data.activities) ? res.data.activities : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setGeneratedAt(res.data.generated_at || null)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load activity logs')
      } finally {
        setLoading(false)
      }
    },
    [page, from, to, actionFilter, domainFilter, categoryFilter, actorTypeFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, from, to, actionFilter, domainFilter, categoryFilter, actorTypeFilter, selectedTenantUuid])

  useEffect(() => {
    setPage(1)
  }, [from, to, actionFilter, domainFilter, categoryFilter, actorTypeFilter, selectedTenantUuid])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const subtitle = useMemo(
    () =>
      selectedTenant
        ? `Operational change history for ${selectedTenant.legal_name} — permission updates, entity mutations, and admin actions with actor and before/after detail.`
        : 'Operational activity across the platform — permission changes, configuration updates, and entity mutations (sign-ins are tracked separately under Login History).',
    [selectedTenant],
  )

  const domainMax = useMemo(() => Math.max(1, ...byDomain.map((d) => d.count)), [byDomain])
  const actionMax = useMemo(() => Math.max(1, ...topActions.map((a) => a.events)), [topActions])
  const dailyMax = useMemo(() => Math.max(1, ...daily.map((d) => d.events)), [daily])

  async function openDetail(row: ActivityRow) {
    setDetailLoading(true)
    setViewing(row)
    try {
      const detail = await api.get<ActivityRow>(`/platform/audit/activity/${row.id}`)
      setViewing(detail)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load activity detail')
    } finally {
      setDetailLoading(false)
    }
  }

  function resetFilters() {
    setFrom(defaultFrom())
    setTo(defaultTo())
    setActionFilter('')
    setDomainFilter('')
    setCategoryFilter('')
    setActorTypeFilter('')
    setQDraft('')
    setQ('')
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
                <Badge tone="neutral">All scopes</Badge>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Activity Logs
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/audit/logins"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Login history
            </Link>
            <Link
              to="/platform/audit/logs"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Full audit trail
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page)}>
              Refresh
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Activities in range" value={String(summary?.total ?? 0)} hint="Excludes sign-in events" />
        <Kpi label="Today" value={String(summary?.today ?? 0)} hint="Since midnight" tone="ok" />
        <Kpi
          label="Permission changes"
          value={String(summary?.permission_changes ?? 0)}
          hint={`${summary?.unique_actors ?? 0} unique actors`}
          tone="brand"
        />
        <Kpi
          label="With change detail"
          value={String(summary?.with_diff ?? 0)}
          hint={`${summary?.platform_events ?? 0} platform · ${summary?.tenant_events ?? 0} garage`}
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
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Domain</label>
            <Select className="w-36" value={domainFilter} onChange={(e) => setDomainFilter(e.target.value)}>
              <option value="">All domains</option>
              <option value="platform">Platform</option>
              <option value="staff">Staff</option>
              <option value="customer">Customer</option>
              <option value="other">Other</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Category</label>
            <Select className="w-40" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All categories</option>
              <option value="permissions">Permissions</option>
              <option value="updates">Updates</option>
              <option value="creates">Creates</option>
              <option value="deletes">Deletes</option>
              <option value="other">Other</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Action</label>
            <Select className="w-52" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
              <option value="">All actions</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {statusLabel(a.replace(/\./g, ' '))}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Actor</label>
            <Select className="w-40" value={actorTypeFilter} onChange={(e) => setActorTypeFilter(e.target.value)}>
              <option value="">All actors</option>
              {actorTypes.map((t) => (
                <option key={t} value={t}>
                  {statusLabel(t)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-48"
              placeholder="User, action, IP…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(1)}>
            {loading ? 'Loading…' : 'Apply'}
          </Button>
          <Button type="button" variant="ghost" onClick={resetFilters}>
            Reset
          </Button>
        </div>
      </Panel>

      <section className="grid gap-4 xl:grid-cols-3">
        <Panel>
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold">By domain</h2>
            <p className="mt-0.5 text-sm text-ink-muted">Where activity originated</p>
          </div>
          {byDomain.every((d) => d.count === 0) ? (
            <p className="py-8 text-center text-sm text-ink-muted">No activity in this window.</p>
          ) : (
            <ul className="space-y-4">
              {byDomain.map((d) => (
                <li key={d.domain}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                    <Badge tone={domainTone(d.domain)}>{d.label}</Badge>
                    <span className="tabular-nums text-ink-muted">{d.count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${(d.count / domainMax) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold">Top actions</h2>
            <p className="mt-0.5 text-sm text-ink-muted">Most frequent operations</p>
          </div>
          {topActions.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">No actions recorded.</p>
          ) : (
            <ul className="space-y-3">
              {topActions.map((a) => (
                <li key={a.action}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-semibold" title={a.action}>
                      {a.label}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-muted">{a.events}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${(a.events / actionMax) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold">Daily volume</h2>
            <p className="mt-0.5 text-sm text-ink-muted">Activity trend in range</p>
          </div>
          {daily.every((d) => d.events === 0) ? (
            <p className="py-8 text-center text-sm text-ink-muted">No daily activity.</p>
          ) : (
            <div className="flex h-40 items-end gap-1">
              {daily.map((d) => (
                <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t bg-emerald-500/80 transition-all"
                    style={{ height: `${Math.max(4, (d.events / dailyMax) * 100)}%` }}
                    title={`${d.label}: ${d.events}`}
                  />
                  <span className="hidden text-[9px] text-ink-muted sm:block">
                    {daily.length <= 14 ? d.label.split(' ')[1] : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Activity timeline</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} activit${meta.total === 1 ? 'y' : 'ies'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No operational activity</p>
            <p className="mt-1 text-sm text-ink-muted">
              Adjust filters, or check Login History for authentication events.
            </p>
          </div>
        ) : (
          <>
            <Table headers={['When', 'Action', 'Category', 'Actor', 'Scope', 'Entity', '']}>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm text-ink-muted whitespace-nowrap">
                    {row.created_at ? when(row.created_at) : '—'}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={actionTone(row.action)}>{row.action_label}</Badge>
                    <p className="mt-1 font-mono text-[11px] text-ink-muted">{row.action}</p>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={categoryTone(row.category)}>{statusLabel(row.category)}</Badge>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{row.actor_name || '—'}</p>
                    <div className="mt-1">
                      <Badge tone={actorTone(row.actor_type)}>{statusLabel(row.actor_type)}</Badge>
                    </div>
                    {row.actor_email ? <p className="mt-1 text-[11px] text-ink-muted">{row.actor_email}</p> : null}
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
                  <td className="px-3 py-3 text-sm text-ink-muted">
                    {row.entity_label || '—'}
                    {row.has_diff ? (
                      <span className="mt-1 block">
                        <Badge tone="warn">Diff</Badge>
                      </span>
                    ) : null}
                  </td>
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
        title={viewing ? `Activity #${viewing.id}` : 'Activity'}
        wide
      >
        {viewing ? (
          <div className="space-y-4">
            {detailLoading ? <p className="text-sm text-ink-muted">Loading detail…</p> : null}
            <div className="flex flex-wrap gap-2">
              <Badge tone={actionTone(viewing.action)}>{viewing.action_label}</Badge>
              <Badge tone={categoryTone(viewing.category)}>{statusLabel(viewing.category)}</Badge>
              <Badge tone={domainTone(viewing.domain)}>{viewing.domain_label}</Badge>
              {viewing.has_diff ? <Badge tone="warn">Has diff</Badge> : null}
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
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Actor</dt>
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
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Entity</dt>
                <dd className="mt-0.5">{viewing.entity_label || '—'}</dd>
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

            {(viewing.before || viewing.after) && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line bg-surface/60 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Before</p>
                  <pre className="mt-2 max-h-56 overflow-auto text-[11px] leading-relaxed text-ink">
                    {viewing.before ? JSON.stringify(viewing.before, null, 2) : '—'}
                  </pre>
                </div>
                <div className="rounded-xl border border-line bg-surface/60 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">After</p>
                  <pre className="mt-2 max-h-56 overflow-auto text-[11px] leading-relaxed text-ink">
                    {viewing.after ? JSON.stringify(viewing.after, null, 2) : '—'}
                  </pre>
                </div>
              </div>
            )}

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
