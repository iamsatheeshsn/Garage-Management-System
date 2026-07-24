import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, Part, StockMovement, StockRow } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PaginationBar,
  Panel,
  Select,
  SuccessBanner,
  Table,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import {
  collectErrors,
  hasErrors,
  mapApiFieldErrors,
  positiveNumber,
  required,
  type FieldErrors,
} from '../lib/form'
import { money, qty, when } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type Mode = 'receive' | 'adjust' | 'issue'
type Tab = 'balances' | 'movements'
export type StockPageVariant = 'overview' | 'receipts' | 'adjustments'

const emptyForm = { part_uuid: '', qty: '1', unit_cost: '0', reason: 'count' }

const VARIANT_COPY: Record<
  StockPageVariant,
  {
    title: string
    badge: string
    description: string
    primaryMode: Mode | null
    defaultTab: Tab
    defaultMoveType: string
    showIssue: boolean
    showReceive: boolean
    showAdjust: boolean
  }
> = {
  overview: {
    title: 'Stock',
    badge: 'Branch stock',
    description:
      'Branch on-hand balances and movements — receive, issue, and adjust quantities for the parts counter and job cards.',
    primaryMode: null,
    defaultTab: 'balances',
    defaultMoveType: '',
    showIssue: true,
    showReceive: true,
    showAdjust: true,
  },
  receipts: {
    title: 'Goods receipt',
    badge: 'Stock in',
    description:
      'Record supplier and counter receipts into branch stock — update on-hand balances and average cost for each SKU.',
    primaryMode: 'receive',
    defaultTab: 'movements',
    defaultMoveType: 'grn',
    showIssue: false,
    showReceive: true,
    showAdjust: false,
  },
  adjustments: {
    title: 'Stock adjustment',
    badge: 'Count & correct',
    description:
      'Correct branch on-hand quantities after counts, write-offs, or returns — signed adjustments with a clear reason.',
    primaryMode: 'adjust',
    defaultTab: 'movements',
    defaultMoveType: 'adjust',
    showIssue: false,
    showReceive: false,
    showAdjust: true,
  },
}

const MOVEMENT_LABELS: Record<string, string> = {
  grn: 'Receipt',
  issue: 'Issue',
  adjust_in: 'Adjust +',
  adjust_out: 'Adjust −',
}

const ADJUST_REASONS = [
  { value: 'count', label: 'Stock count' },
  { value: 'damage', label: 'Damage / write-off' },
  { value: 'return', label: 'Customer / vendor return' },
  { value: 'correction', label: 'Correction' },
  { value: 'other', label: 'Other' },
]

function movementTone(type: string): 'ok' | 'warn' | 'neutral' | 'danger' {
  if (type === 'grn' || type === 'adjust_in') return 'ok'
  if (type === 'issue') return 'warn'
  if (type === 'adjust_out') return 'danger'
  return 'neutral'
}

export function StockPage({ variant = 'overview' }: { variant?: StockPageVariant }) {
  const copy = VARIANT_COPY[variant]
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant, branchId } = useAuth()
  const canReceive = hasPermission('inventory.manage')
  const canIssue = hasPermission('inventory.issue')
  const canAdjust = hasPermission('inventory.adjust')
  const canWrite = canReceive || canIssue || canAdjust
  const { success, setSuccess } = useSuccessMessage()

  const [tab, setTab] = useState<Tab>(copy.defaultTab)
  const [rows, setRows] = useState<StockRow[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [parts, setParts] = useState<Part[]>([])
  const [categoryOptions, setCategoryOptions] = useState<string[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    total_qty: 0,
    total_value: 0,
    zero_stock: 0,
    low_stock: 0,
    movements_today: 0,
  })
  const [moveSummary, setMoveSummary] = useState({
    total: 0,
    today: 0,
    receipts: 0,
    issues: 0,
    adjustments: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [moveMeta, setMoveMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [movePage, setMovePage] = useState(1)
  const [stockFilter, setStockFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [moveType, setMoveType] = useState(copy.defaultMoveType)
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [moveQDraft, setMoveQDraft] = useState('')
  const [moveQ, setMoveQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [mode, setMode] = useState<Mode | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(emptyForm)

  useEffect(() => {
    setTab(copy.defaultTab)
    setMoveType(copy.defaultMoveType)
    setMovePage(1)
    setPage(1)
  }, [variant, copy.defaultTab, copy.defaultMoveType])

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    const t = window.setTimeout(() => setMoveQ(moveQDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [moveQDraft])

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRef.current.getPage<Part[]>('/staff/parts', {
          per_page: 100,
          status: 'active',
        })
        setParts(Array.isArray(res.data) ? res.data : [])
      } catch {
        /* optional for read-only */
      }
    })()
  }, [])

  const loadBalances = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<StockRow[]>('/staff/stock', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(stockFilter ? { stock: stockFilter } : {}),
          ...(categoryFilter ? { category: categoryFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          total_qty: Number(res.meta.summary?.total_qty ?? 0),
          total_value: Number(res.meta.summary?.total_value ?? 0),
          zero_stock: res.meta.summary?.zero_stock ?? 0,
          low_stock: res.meta.summary?.low_stock ?? 0,
          movements_today: res.meta.summary?.movements_today ?? 0,
        })
        if (Array.isArray(res.meta.filters?.categories)) {
          setCategoryOptions(res.meta.filters.categories as string[])
        }
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load stock')
      } finally {
        setLoading(false)
      }
    },
    [page, stockFilter, categoryFilter, q],
  )

  const loadMovements = useCallback(
    async (pageNum = movePage) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<StockMovement[]>('/staff/stock/movements', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(moveType ? { type: moveType } : {}),
          ...(moveQ ? { q: moveQ } : {}),
        })
        setMovements(Array.isArray(res.data) ? res.data : [])
        setMoveMeta(res.meta)
        setMovePage(res.meta.current_page)
        setMoveSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          today: res.meta.summary?.today ?? 0,
          receipts: res.meta.summary?.receipts ?? 0,
          issues: res.meta.summary?.issues ?? 0,
          adjustments: res.meta.summary?.adjustments ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load movements')
      } finally {
        setLoading(false)
      }
    },
    [movePage, moveType, moveQ],
  )

  useEffect(() => {
    if (tab === 'balances') void loadBalances(page)
  }, [tab, page, stockFilter, categoryFilter])

  useEffect(() => {
    setPage(1)
  }, [stockFilter, categoryFilter])

  useEffect(() => {
    if (tab !== 'balances') return
    setPage(1)
    void loadBalances(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  useEffect(() => {
    if (tab === 'movements') void loadMovements(movePage)
  }, [tab, movePage, moveType])

  useEffect(() => {
    setMovePage(1)
  }, [moveType])

  useEffect(() => {
    if (tab !== 'movements') return
    setMovePage(1)
    void loadMovements(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveQ])

  function openMode(next: Mode, partUuid?: string) {
    setForm({ ...emptyForm, part_uuid: partUuid || '' })
    setFieldErrors({})
    setError(null)
    setMode(next)
  }

  function validate() {
    const rules: Record<string, Array<string | null | undefined>> = {
      part_uuid: [required(form.part_uuid, 'Part')],
      qty: [required(form.qty, 'Qty')],
    }
    if (mode !== 'adjust') {
      rules.qty.push(positiveNumber(form.qty, 'Qty'))
      if (form.qty !== '' && Number(form.qty) <= 0) {
        rules.qty.push('Qty must be greater than zero.')
      }
    } else if (form.qty !== '' && Number.isNaN(Number(form.qty))) {
      rules.qty.push('Qty must be a valid number.')
    } else if (form.qty !== '' && Number(form.qty) === 0) {
      rules.qty.push('Qty cannot be zero.')
    }
    if (mode === 'receive') {
      rules.unit_cost = [required(form.unit_cost, 'Unit cost'), positiveNumber(form.unit_cost, 'Unit cost')]
    }
    if (mode === 'adjust') {
      rules.reason = [required(form.reason, 'Reason')]
    }
    return collectErrors(rules)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!mode) return
    if (mode === 'receive' && !canReceive) return
    if (mode === 'issue' && !canIssue) return
    if (mode === 'adjust' && !canAdjust) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      if (mode === 'receive') {
        await api.post('/staff/stock/receipts', {
          part_uuid: form.part_uuid,
          qty: Number(form.qty),
          unit_cost: Number(form.unit_cost),
        })
      } else if (mode === 'adjust') {
        await api.post('/staff/stock/adjustments', {
          part_uuid: form.part_uuid,
          qty: Number(form.qty),
          reason: form.reason,
        })
      } else {
        await api.post('/staff/stock/issues', {
          part_uuid: form.part_uuid,
          qty: Number(form.qty),
        })
      }
      const messages = {
        receive: 'Stock received — on-hand balance updated.',
        adjust: 'Stock adjusted — on-hand balance updated.',
        issue: 'Stock issued — on-hand balance updated.',
      } as const
      setMode(null)
      setForm(emptyForm)
      setFieldErrors({})
      setSuccess(messages[mode])
      await loadBalances(page)
      if (tab === 'movements') await loadMovements(movePage)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Stock action failed')
    } finally {
      setBusy(false)
    }
  }

  const modeTitle =
    mode === 'receive' ? 'Receive stock' : mode === 'issue' ? 'Issue stock' : mode === 'adjust' ? 'Adjust stock' : ''

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Inventory</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">{copy.badge}</Badge>
              {!branchId ? <Badge tone="warn">Select a branch</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">{copy.title}</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{copy.description}</p>
            <p className="mt-2 text-xs text-ink-muted">
              {variant !== 'overview' ? (
                <>
                  <Link to="/stock" className="font-medium text-brand hover:underline">
                    View all stock
                  </Link>
                  {' · '}
                </>
              ) : null}
              Need a new SKU?{' '}
              <Link to="/parts" className="font-medium text-brand hover:underline">
                Open parts catalog
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={loading || busy}
              onClick={() => void (tab === 'balances' ? loadBalances(page) : loadMovements(movePage))}
            >
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {copy.showReceive && canReceive ? (
              <Button type="button" onClick={() => openMode('receive')}>
                {variant === 'receipts' ? 'New receipt' : 'Receive'}
              </Button>
            ) : null}
            {copy.showIssue && canIssue ? (
              <Button type="button" variant="secondary" onClick={() => openMode('issue')}>
                Issue
              </Button>
            ) : null}
            {copy.showAdjust && canAdjust ? (
              <Button
                type="button"
                variant={variant === 'adjustments' ? undefined : 'ghost'}
                onClick={() => openMode('adjust')}
              >
                {variant === 'adjustments' ? 'New adjustment' : 'Adjust'}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
          {(
            [
              { id: 'balances' as const, label: 'On-hand balances' },
              { id: 'movements' as const, label: 'Movements' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                tab === t.id
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-white text-ink-muted hover:border-brand/40 hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {tab === 'balances' ? (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Kpi label="SKUs in stock" value={String(summary.total)} hint="With a balance row" />
          <Kpi label="Total qty" value={qty(summary.total_qty)} hint="Units on hand" />
          <Kpi label="Stock value" value={money(summary.total_value)} hint="At avg cost" tone="ok" />
          <Kpi label="Low stock" value={String(summary.low_stock)} hint="At or below min" tone="warn" />
          <Kpi label="Movements today" value={String(summary.movements_today)} hint="Branch activity" />
        </section>
      ) : (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Kpi label="All movements" value={String(moveSummary.total)} hint="Branch history" />
          <Kpi label="Today" value={String(moveSummary.today)} hint="Occurred today" tone="ok" />
          <Kpi label="Receipts" value={String(moveSummary.receipts)} hint="GRN in" />
          <Kpi label="Issues" value={String(moveSummary.issues)} hint="Issued out" tone="warn" />
          <Kpi label="Adjustments" value={String(moveSummary.adjustments)} hint="Count corrections" />
        </section>
      )}

      {tab === 'balances' ? (
        <Panel>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Stock</label>
              <Select className="w-40" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
                <option value="">All</option>
                <option value="positive">On hand &gt; 0</option>
                <option value="low">Low stock</option>
                <option value="zero">Zero / negative</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Category</label>
              <Select className="w-44" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="">All categories</option>
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
              <Input
                className="w-56"
                placeholder="SKU, name, brand…"
                value={qDraft}
                onChange={(e) => setQDraft(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setStockFilter('')
                setCategoryFilter('')
                setQDraft('')
                setQ('')
              }}
            >
              Reset
            </Button>
          </div>
        </Panel>
      ) : (
        <Panel>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Type</label>
              <Select className="w-44" value={moveType} onChange={(e) => setMoveType(e.target.value)}>
                <option value="">All types</option>
                {variant === 'overview' || variant === 'receipts' ? <option value="grn">Receipt</option> : null}
                {variant === 'overview' ? <option value="issue">Issue</option> : null}
                {variant === 'overview' || variant === 'adjustments' ? (
                  <>
                    <option value="adjust">All adjustments</option>
                    <option value="adjust_in">Adjust +</option>
                    <option value="adjust_out">Adjust −</option>
                  </>
                ) : null}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
              <Input
                className="w-56"
                placeholder="SKU, name, reason…"
                value={moveQDraft}
                onChange={(e) => setMoveQDraft(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setMoveType(copy.defaultMoveType)
                setMoveQDraft('')
                setMoveQ('')
              }}
            >
              Reset
            </Button>
          </div>
        </Panel>
      )}

      {tab === 'balances' ? (
        <Panel className="!p-0 overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold">On-hand balances</h2>
              <p className="text-sm text-ink-muted">
                {loading ? 'Loading…' : `${meta.total} balance${meta.total === 1 ? '' : 's'}`}
              </p>
            </div>
            {!canWrite ? (
              <p className="text-xs text-ink-muted">You can view stock; ask a store manager to receive or adjust.</p>
            ) : null}
          </div>

          {rows.length === 0 && !loading ? (
            <div className="px-5 py-12 text-center">
              <p className="font-display text-lg font-semibold text-ink">No stock balances</p>
              <p className="mt-1 text-sm text-ink-muted">
                {q || stockFilter || categoryFilter
                  ? 'Try adjusting filters, or reset to see all balances.'
                  : canReceive
                    ? 'Receive parts to open branch balances for this location.'
                    : 'Ask inventory managers to receive stock for this branch.'}
              </p>
              {canReceive && !q && !stockFilter && !categoryFilter ? (
                <Button type="button" className="mt-4" onClick={() => openMode('receive')}>
                  Receive stock
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <Table headers={['SKU', 'Part', 'On hand', 'Min', 'Avg cost', 'Value', '']}>
                {rows.map((r, i) => (
                  <tr key={`${r.part_uuid || r.sku}-${i}`} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                    <td className="px-3 py-3 font-mono text-xs font-semibold text-ink">{r.sku || '—'}</td>
                    <td className="px-3 py-3 text-sm">
                      <p className="font-semibold">{r.name || '—'}</p>
                      <p className="text-[11px] text-ink-muted">
                        {[r.brand, r.category, r.uom].filter(Boolean).join(' · ') || '—'}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-sm">
                      <span
                        className={
                          r.is_low_stock || r.is_zero ? 'font-semibold text-warn' : 'font-semibold text-ink'
                        }
                      >
                        {qty(r.qty_on_hand)}
                      </span>
                      {r.is_low_stock ? (
                        <Badge tone="warn" className="ml-1.5">
                          Low
                        </Badge>
                      ) : null}
                      {r.is_zero && !r.is_low_stock ? (
                        <Badge tone="neutral" className="ml-1.5">
                          Zero
                        </Badge>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-sm text-ink-muted">
                      {r.min_stock != null ? qty(r.min_stock) : '—'}
                    </td>
                    <td className="px-3 py-3 text-sm">{money(r.avg_unit_cost)}</td>
                    <td className="px-3 py-3 text-sm font-semibold">{money(r.stock_value ?? 0)}</td>
                    <td className="px-3 py-3">
                      {canWrite && r.part_uuid ? (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {copy.showReceive && canReceive ? (
                            <Button
                              type="button"
                              variant="secondary"
                              className="!px-2.5 !py-1.5 !text-xs"
                              onClick={() => openMode('receive', r.part_uuid)}
                            >
                              Receive
                            </Button>
                          ) : null}
                          {copy.showIssue && canIssue ? (
                            <Button
                              type="button"
                              variant="ghost"
                              className="!px-2.5 !py-1.5 !text-xs"
                              onClick={() => openMode('issue', r.part_uuid)}
                            >
                              Issue
                            </Button>
                          ) : null}
                          {copy.showAdjust && canAdjust ? (
                            <Button
                              type="button"
                              variant="ghost"
                              className="!px-2.5 !py-1.5 !text-xs"
                              onClick={() => openMode('adjust', r.part_uuid)}
                            >
                              Adjust
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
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
      ) : (
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-lg font-semibold">Stock movements</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${moveMeta.total} movement${moveMeta.total === 1 ? '' : 's'}`}
            </p>
          </div>

          {movements.length === 0 && !loading ? (
            <div className="px-5 py-12 text-center">
              <p className="font-display text-lg font-semibold text-ink">No movements yet</p>
              <p className="mt-1 text-sm text-ink-muted">
                {moveQ || moveType
                  ? 'Try adjusting filters.'
                  : 'Receipts, issues, and adjustments will appear here.'}
              </p>
            </div>
          ) : (
            <>
              <Table headers={['When', 'Type', 'Part', 'Qty', 'Unit cost', 'Balance after', 'Reason']}>
                {movements.map((m) => (
                  <tr key={m.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                    <td className="px-3 py-3 text-sm text-ink-muted whitespace-nowrap">{when(m.occurred_at)}</td>
                    <td className="px-3 py-3">
                      <Badge tone={movementTone(m.movement_type)}>
                        {MOVEMENT_LABELS[m.movement_type] || m.movement_type}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 text-sm">
                      <p className="font-mono text-xs font-semibold">{m.sku || '—'}</p>
                      <p className="text-[11px] text-ink-muted">{m.name || '—'}</p>
                    </td>
                    <td className="px-3 py-3 text-sm font-semibold">
                      <span className={Number(m.qty) < 0 ? 'text-warn' : 'text-ink'}>{qty(m.qty)}</span>
                      {m.uom ? <span className="ml-1 text-[11px] font-normal text-ink-muted">{m.uom}</span> : null}
                    </td>
                    <td className="px-3 py-3 text-sm">{money(m.unit_cost)}</td>
                    <td className="px-3 py-3 text-sm">{qty(m.balance_after)}</td>
                    <td className="px-3 py-3 text-sm text-ink-muted">{m.reason_code || m.note || '—'}</td>
                  </tr>
                ))}
              </Table>
              <PaginationBar
                page={moveMeta.current_page}
                lastPage={moveMeta.last_page}
                total={moveMeta.total}
                perPage={moveMeta.per_page || DEFAULT_PAGE_SIZE}
                onPageChange={setMovePage}
                disabled={loading}
              />
            </>
          )}
        </Panel>
      )}

      <Modal
        open={mode !== null}
        title={modeTitle}
        onClose={() => {
          if (busy) return
          setMode(null)
          setFieldErrors({})
        }}
      >
        <form className="space-y-3" onSubmit={(e) => void submit(e)} noValidate>
          {!branchId ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Select a branch in the header before posting stock movements.
            </p>
          ) : null}
          <Field label="Part" required error={fieldErrors.part_uuid}>
            <Select
              disabled={busy}
              invalid={Boolean(fieldErrors.part_uuid)}
              value={form.part_uuid}
              onChange={(e) => {
                setForm({ ...form, part_uuid: e.target.value })
                setFieldErrors((f) => ({ ...f, part_uuid: '' }))
              }}
            >
              <option value="">Select…</option>
              {parts.map((p) => (
                <option key={p.uuid} value={p.uuid}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={mode === 'adjust' ? 'Signed qty (+/−)' : 'Qty'} required error={fieldErrors.qty}>
            <Input
              type="number"
              step="0.001"
              disabled={busy}
              invalid={Boolean(fieldErrors.qty)}
              value={form.qty}
              onChange={(e) => {
                setForm({ ...form, qty: e.target.value })
                setFieldErrors((f) => ({ ...f, qty: '' }))
              }}
              placeholder={mode === 'adjust' ? 'e.g. 2 or -1' : 'e.g. 10'}
            />
          </Field>
          {mode === 'receive' ? (
            <Field label="Unit cost" required error={fieldErrors.unit_cost}>
              <Input
                type="number"
                step="0.01"
                disabled={busy}
                invalid={Boolean(fieldErrors.unit_cost)}
                value={form.unit_cost}
                onChange={(e) => {
                  setForm({ ...form, unit_cost: e.target.value })
                  setFieldErrors((f) => ({ ...f, unit_cost: '' }))
                }}
              />
            </Field>
          ) : null}
          {mode === 'adjust' ? (
            <Field label="Reason" required error={fieldErrors.reason}>
              <Select
                disabled={busy}
                invalid={Boolean(fieldErrors.reason)}
                value={form.reason}
                onChange={(e) => {
                  setForm({ ...form, reason: e.target.value })
                  setFieldErrors((f) => ({ ...f, reason: '' }))
                }}
              >
                {ADJUST_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setMode(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !branchId}>
              {busy ? 'Submitting…' : 'Submit'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: string
  hint: string
  tone?: 'neutral' | 'ok' | 'warn'
}) {
  const ring =
    tone === 'ok'
      ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white'
      : tone === 'warn'
        ? 'border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white'
        : 'border-line bg-panel'
  return (
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${ring}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
