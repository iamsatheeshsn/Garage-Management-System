import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PaginationBar,
  Panel,
  Select,
  SuccessBanner,
  Table,
} from '../../components/ui'
import { money, statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE, paginateLocal } from '../../lib/pagination'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'

type TrialRow = {
  uuid: string
  slug: string
  legal_name: string
  trade_name?: string | null
  status: string
  currency: string
  plan?: { code: string; name: string; monthly_price: number } | null
  monthly_price: number
  trial_ends_at?: string | null
  started_at?: string | null
}

type TrialsPayload = {
  summary: {
    trial: number
    pipeline_mrr: number
  }
  subscriptions: TrialRow[]
  generated_at?: string
}

type Urgency = { label: string; tone: 'ok' | 'warn' | 'danger' | 'neutral'; days: number | null }

function trialUrgency(iso?: string | null): Urgency {
  if (!iso) return { label: 'No end date', tone: 'neutral', days: null }
  const end = new Date(iso).getTime()
  if (Number.isNaN(end)) return { label: when(iso), tone: 'neutral', days: null }
  const days = Math.ceil((end - Date.now()) / 86_400_000)
  if (days < 0) return { label: `Expired ${Math.abs(days)}d ago`, tone: 'danger', days }
  if (days === 0) return { label: 'Ends today', tone: 'danger', days }
  if (days <= 3) return { label: `${days}d left`, tone: 'danger', days }
  if (days <= 7) return { label: `${days}d left`, tone: 'warn', days }
  return { label: `${days}d left`, tone: 'ok', days }
}

const EXTEND_OPTIONS = [7, 14, 30] as const

export function PlatformTrialsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, setSelectedTenantUuid, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<TrialRow[]>([])
  const [pipelineMrr, setPipelineMrr] = useState(0)
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 'ending_soon' | 'expired'>('all')
  const [page, setPage] = useState(1)
  const [pendingActivate, setPendingActivate] = useState<TrialRow | null>(null)
  const [pendingExtend, setPendingExtend] = useState<TrialRow | null>(null)
  const [extendDays, setExtendDays] = useState<number>(14)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const d = await apiRef.current.get<TrialsPayload>('/platform/subscriptions', {
        ...tenantQueryRef.current,
        status: 'trial',
      })
      setRows(Array.isArray(d?.subscriptions) ? d.subscriptions : [])
      setPipelineMrr(Number(d?.summary?.pipeline_mrr ?? 0))
      setGeneratedAt(d?.generated_at || null)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load trial accounts')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  useEffect(() => {
    setPage(1)
  }, [selectedTenantUuid, q, urgencyFilter])

  const scoped = Boolean(selectedTenant)
  const currency = selectedTenant?.currency_code || rows[0]?.currency || 'INR'

  const enriched = useMemo(
    () =>
      rows.map((r) => ({
        ...r,
        urgency: trialUrgency(r.trial_ends_at),
      })),
    [rows],
  )

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return enriched.filter((r) => {
      if (urgencyFilter === 'ending_soon') {
        if (r.urgency.days == null || r.urgency.days < 0 || r.urgency.days > 7) return false
      }
      if (urgencyFilter === 'expired') {
        if (r.urgency.days == null || r.urgency.days >= 0) return false
      }
      if (!needle) return true
      return (
        r.legal_name.toLowerCase().includes(needle) ||
        r.slug.toLowerCase().includes(needle) ||
        (r.plan?.name || '').toLowerCase().includes(needle) ||
        (r.plan?.code || '').toLowerCase().includes(needle)
      )
    })
  }, [enriched, q, urgencyFilter])

  const { rows: pageRows, meta } = useMemo(
    () => paginateLocal(filtered, page, DEFAULT_PAGE_SIZE),
    [filtered, page],
  )

  const endingSoon = enriched.filter((r) => r.urgency.days != null && r.urgency.days >= 0 && r.urgency.days <= 7).length
  const expired = enriched.filter((r) => r.urgency.days != null && r.urgency.days < 0).length

  const subtitle = selectedTenant
    ? `Trial for ${selectedTenant.legal_name} — convert to an active subscription or extend the evaluation window.`
    : 'Convert trial garages to active subscriptions or extend their evaluation window before they expire.'

  async function confirmActivate() {
    if (!pendingActivate) return
    setBusy(true)
    try {
      await apiRef.current.patch(`/platform/tenants/${pendingActivate.uuid}/status`, {
        status: 'active',
        clear_trial: true,
      })
      setSuccess(`${pendingActivate.legal_name} is now active.`)
      setPendingActivate(null)
      await load()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to activate garage')
    } finally {
      setBusy(false)
    }
  }

  async function confirmExtend() {
    if (!pendingExtend) return
    setBusy(true)
    try {
      await apiRef.current.post(`/platform/tenants/${pendingExtend.uuid}/extend-trial`, {
        days: extendDays,
      })
      setSuccess(`Trial extended +${extendDays} days for ${pendingExtend.legal_name}.`)
      setPendingExtend(null)
      setExtendDays(14)
      await load()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to extend trial')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Tenant management</p>
              {scoped ? (
                <Badge tone="brand">{selectedTenant?.slug}</Badge>
              ) : (
                <Badge tone="neutral">All garages</Badge>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Trial Accounts
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/subscriptions"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Subscriptions
            </Link>
            <Link
              to="/platform/tenants"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Garages
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="On trial" value={enriched.length} tone="brand" />
        <StatCard label="Ending in 7 days" value={endingSoon} tone="warn" />
        <StatCard label="Expired trials" value={expired} tone="danger" />
        <div className="relative overflow-hidden rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand to-brand-deep" />
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Pipeline MRR</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums md:text-3xl">
            {money(pipelineMrr, currency)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">If all trials convert at list price</p>
        </div>
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Trial directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `Showing ${pageRows.length} of ${filtered.length} trial${filtered.length === 1 ? '' : 's'}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-52"
            placeholder="Search garage or plan…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select
            className="w-full sm:w-44"
            value={urgencyFilter}
            onChange={(e) => setUrgencyFilter(e.target.value as typeof urgencyFilter)}
          >
            <option value="all">All trials</option>
            <option value="ending_soon">Ending in 7 days</option>
            <option value="expired">Expired</option>
          </Select>
        </div>

        {loading ? (
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-ink">
              {rows.length === 0
                ? scoped
                  ? 'This garage is not on trial.'
                  : 'No garages currently on trial.'
                : 'No trials match your filters.'}
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              {rows.length === 0
                ? 'New garages start on a trial plan. Provision one from Garages when ready.'
                : 'Clear search or urgency filters to see more accounts.'}
            </p>
            {rows.length === 0 ? (
              <Link
                to="/platform/tenants"
                className="mt-4 inline-flex text-sm font-semibold text-brand hover:underline"
              >
                Go to Garages
              </Link>
            ) : null}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table headers={['Garage', 'Plan', 'Trial window', 'Urgency', 'Actions']}>
                {pageRows.map((t) => (
                  <tr
                    key={t.uuid}
                    className={`border-b border-line/70 last:border-0 hover:bg-surface/60 ${
                      selectedTenantUuid === t.uuid ? 'bg-orange-50/70' : ''
                    }`}
                  >
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        className="text-left font-semibold text-ink hover:text-brand hover:underline"
                        onClick={() => setSelectedTenantUuid(t.uuid)}
                      >
                        {t.legal_name}
                      </button>
                      <p className="font-mono text-[11px] text-ink-muted">{t.slug}</p>
                      {t.trade_name ? <p className="text-xs text-ink-muted">{t.trade_name}</p> : null}
                    </td>
                    <td className="px-3 py-3 text-sm">
                      <p className="font-semibold">{t.plan?.name || '—'}</p>
                      <p className="text-xs text-ink-muted">
                        {money(t.monthly_price, t.currency)}
                        /mo list
                      </p>
                    </td>
                    <td className="px-3 py-3 text-sm">
                      <p className="font-medium">Ends {when(t.trial_ends_at)}</p>
                      <p className="text-xs text-ink-muted">Started {when(t.started_at)}</p>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col gap-1.5">
                        <Badge tone={t.urgency.tone}>{t.urgency.label}</Badge>
                        <Badge tone="brand">{statusLabel(t.status)}</Badge>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          className="!px-2.5 !py-1.5 !text-xs"
                          disabled={busy}
                          onClick={() => setPendingActivate(t)}
                        >
                          Activate
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-2.5 !py-1.5 !text-xs"
                          disabled={busy}
                          onClick={() => {
                            setExtendDays(14)
                            setPendingExtend(t)
                          }}
                        >
                          Extend
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
            <PaginationBar
              page={meta.current_page}
              lastPage={meta.last_page}
              total={meta.total}
              perPage={meta.per_page || DEFAULT_PAGE_SIZE}
              onPageChange={setPage}
            />
          </>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingActivate)}
        title="Activate garage?"
        message={`Convert “${pendingActivate?.legal_name || ''}” from trial to an active paying subscription. Staff retain access under the current plan.`}
        confirmLabel="Activate"
        busy={busy}
        onClose={() => setPendingActivate(null)}
        onConfirm={confirmActivate}
      />

      <Modal
        open={Boolean(pendingExtend)}
        title="Extend trial"
        onClose={() => {
          if (!busy) {
            setPendingExtend(null)
            setExtendDays(14)
          }
        }}
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            Add more evaluation days for{' '}
            <span className="font-semibold text-ink">{pendingExtend?.legal_name}</span>
            {pendingExtend?.trial_ends_at ? (
              <>
                . Current end: <span className="font-medium text-ink">{when(pendingExtend.trial_ends_at)}</span>
              </>
            ) : (
              '.'
            )}
          </p>
          <Field label="Extend by">
            <Select value={String(extendDays)} onChange={(e) => setExtendDays(Number(e.target.value))}>
              {EXTEND_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setPendingExtend(null)
                setExtendDays(14)
              }}
            >
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={() => void confirmExtend()}>
              {busy ? 'Extending…' : `Extend +${extendDays} days`}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function StatCard({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: number
  tone?: 'neutral' | 'ok' | 'brand' | 'danger' | 'warn'
}) {
  const bar =
    tone === 'ok'
      ? 'from-emerald-500 to-emerald-700'
      : tone === 'brand'
        ? 'from-brand to-brand-deep'
        : tone === 'danger'
          ? 'from-rose-500 to-rose-700'
          : tone === 'warn'
            ? 'from-amber-500 to-amber-700'
            : 'from-brand to-brand-deep'

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${bar}`} />
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-3xl font-bold tabular-nums">{value}</p>
    </div>
  )
}
