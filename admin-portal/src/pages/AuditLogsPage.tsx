import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { exportRowsAsExcel, exportRowsAsPdf } from '../lib/export'
import { statusLabel, when } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  PaginationBar,
  Panel,
  Select,
  SuccessBanner,
  Table,
} from '../components/ui'

type AuditRow = {
  id: number
  action: string
  action_label: string
  actor_type: string
  actor_id?: number | null
  actor_name?: string | null
  actor_email?: string | null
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

type LogsPayload = {
  filters: {
    from: string
    to: string
    action?: string | null
    actor_type?: string | null
    q?: string | null
  }
  summary: {
    total: number
    today: number
    logins: number
    logouts: number
    permission_changes: number
    unique_actors: number
    staff_events: number
    system_events: number
  }
  actions: string[]
  actor_types: string[]
  logs: AuditRow[]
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
  if (type === 'staff_user') return 'ok'
  if (type === 'customer_user') return 'warn'
  if (type === 'system') return 'brand'
  return 'neutral'
}

function actionTone(action: string): 'ok' | 'warn' | 'danger' | 'brand' | 'neutral' {
  if (action.includes('login')) return 'ok'
  if (action.includes('logout')) return 'neutral'
  if (action.includes('permission') || action.includes('role')) return 'brand'
  if (action.includes('delete') || action.includes('suspend') || action.includes('void')) return 'danger'
  if (action.includes('update') || action.includes('change') || action.includes('adjust')) return 'warn'
  return 'neutral'
}

export function AuditLogsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { tenant, hasPermission } = useAuth()
  const canView = hasPermission('audit.view')
  const { success, setSuccess } = useSuccessMessage()

  const [from, setFrom] = useState(defaultFrom)
  const [to, setTo] = useState(defaultTo)
  const [actionFilter, setActionFilter] = useState('')
  const [actorTypeFilter, setActorTypeFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [summary, setSummary] = useState<LogsPayload['summary'] | null>(null)
  const [actions, setActions] = useState<string[]>([])
  const [actorTypes, setActorTypes] = useState<string[]>([])
  const [rows, setRows] = useState<AuditRow[]>([])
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
  const [viewing, setViewing] = useState<AuditRow | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(
    async (pageNum = page) => {
      if (!canView) return
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<LogsPayload>('/staff/audit/logs', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          from,
          to,
          ...(actionFilter ? { action: actionFilter } : {}),
          ...(actorTypeFilter ? { actor_type: actorTypeFilter } : {}),
          ...(q ? { q } : {}),
        })
        setSummary(res.data.summary)
        setActions(res.data.actions || [])
        setActorTypes(res.data.actor_types || [])
        setRows(Array.isArray(res.data.logs) ? res.data.logs : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setGeneratedAt(res.data.generated_at || null)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load audit logs')
      } finally {
        setLoading(false)
      }
    },
    [canView, page, from, to, actionFilter, actorTypeFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, from, to, actionFilter, actorTypeFilter])

  useEffect(() => {
    setPage(1)
  }, [from, to, actionFilter, actorTypeFilter])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  async function openDetail(row: AuditRow) {
    setDetailLoading(true)
    setViewing(row)
    try {
      const detail = await api.get<AuditRow>(`/staff/audit/logs/${row.id}`)
      setViewing(detail)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load audit detail')
    } finally {
      setDetailLoading(false)
    }
  }

  function exportExcel() {
    if (!rows.length) {
      setError('Load audit events before exporting.')
      return
    }
    exportRowsAsExcel(
      `gms-audit-logs-${from}-${to}.csv`,
      ['When', 'Action', 'Actor', 'Actor type', 'Entity', 'IP', 'Has diff'],
      rows.map((r) => [
        r.created_at || '',
        r.action,
        r.actor_name || '',
        r.actor_type,
        r.entity_label || '',
        r.ip_address || '',
        r.has_diff ? 'Yes' : 'No',
      ]),
    )
    setSuccess('Excel export downloaded (current page).')
  }

  function exportPdf() {
    if (!rows.length) {
      setError('Load audit events before exporting.')
      return
    }
    exportRowsAsPdf(
      `Audit Logs ${from} – ${to}`,
      ['When', 'Action', 'Actor', 'Entity', 'IP'],
      rows.map((r) => [
        r.created_at ? when(r.created_at) : '',
        r.action_label,
        r.actor_name || r.actor_type,
        r.entity_label || '',
        r.ip_address || '',
      ]),
    )
    setSuccess('PDF export opened for printing (current page).')
  }

  if (!canView) {
    return (
      <div className="space-y-4">
        <Panel>
          <EmptyState
            title="Access denied"
            hint="You need the audit.view permission to open garage audit logs."
          />
        </Panel>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Security</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Tenant scope</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Audit logs
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Garage security and change history — staff sign-ins, role and permission updates, and recorded entity
              changes with actor, IP, and before/after detail for this tenant.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/roles" className="font-medium text-brand hover:underline">
                Roles &amp; permissions
              </Link>
              {' · '}
              <Link to="/team" className="font-medium text-brand hover:underline">
                Team
              </Link>
              {' · '}
              <Link to="/reports?tab=sales" className="font-medium text-brand hover:underline">
                Revenue report
              </Link>
            </p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Button type="button" variant="secondary" disabled={!rows.length || loading} onClick={exportExcel}>
              Export Excel
            </Button>
            <Button type="button" disabled={!rows.length || loading} onClick={exportPdf}>
              Export PDF
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Events in range" value={String(summary?.total ?? 0)} hint="Matching current filters" />
        <Kpi label="Today" value={String(summary?.today ?? 0)} hint="Since midnight" tone="ok" />
        <Kpi
          label="Logins"
          value={String(summary?.logins ?? 0)}
          hint={`${summary?.unique_actors ?? 0} unique actors`}
          tone="brand"
        />
        <Kpi
          label="Access changes"
          value={String(summary?.permission_changes ?? 0)}
          hint={`${summary?.staff_events ?? 0} staff · ${summary?.system_events ?? 0} system`}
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
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Action</label>
            <Select className="w-56" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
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
            <Select className="w-44" value={actorTypeFilter} onChange={(e) => setActorTypeFilter(e.target.value)}>
              <option value="">All actor types</option>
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
              className="w-52"
              placeholder="Action, IP, agent…"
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
              setActionFilter('')
              setActorTypeFilter('')
              setQDraft('')
              setQ('')
            }}
          >
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Event timeline</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} event${meta.total === 1 ? '' : 's'} in this garage`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12">
            <EmptyState
              title="No audit events"
              hint="Adjust the date range or filters. Sign-ins and permission changes appear here automatically."
            />
          </div>
        ) : (
          <>
            <Table headers={['When', 'Action', 'Actor', 'Entity', 'IP', '']}>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="whitespace-nowrap px-3 py-3 text-sm text-ink-muted">
                    {row.created_at ? when(row.created_at) : '—'}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={actionTone(row.action)}>{row.action_label}</Badge>
                    <p className="mt-1 font-mono text-[11px] text-ink-muted">{row.action}</p>
                    {row.has_diff ? (
                      <Badge tone="warn" className="mt-1">
                        Has diff
                      </Badge>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{row.actor_name || '—'}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <Badge tone={actorTone(row.actor_type)}>{statusLabel(row.actor_type)}</Badge>
                    </div>
                    {row.actor_email ? <p className="mt-1 text-[11px] text-ink-muted">{row.actor_email}</p> : null}
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">{row.entity_label || '—'}</td>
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
        title={viewing ? `Event #${viewing.id}` : 'Audit event'}
        wide
      >
        {viewing ? (
          <div className="space-y-4">
            {detailLoading ? <p className="text-sm text-ink-muted">Loading detail…</p> : null}
            <div className="flex flex-wrap gap-2">
              <Badge tone={actionTone(viewing.action)}>{viewing.action_label}</Badge>
              <Badge tone={actorTone(viewing.actor_type)}>{statusLabel(viewing.actor_type)}</Badge>
              {viewing.has_diff ? <Badge tone="warn">Has diff</Badge> : null}
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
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
