import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, Part } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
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
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, positiveNumber, required, type FieldErrors } from '../lib/form'
import { money, qty } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  sku: string
  name: string
  brand: string
  category: string
  uom: string
  default_sell_price: string
  min_stock: string
  max_stock: string
  is_active: boolean
}

type CategoryProfile = {
  slug: string
  title: string
  badge: string
  description: string
  defaultUom: string
  createLabel: string
  emptyHint: string
  searchPlaceholder: string
}

const CATEGORY_PROFILES: Record<string, CategoryProfile> = {
  lubricants: {
    slug: 'lubricants',
    title: 'Lubricants',
    badge: 'Oils & fluids',
    description:
      'Engine oils, greases, and service fluids for inventory and job cards — manage grades, sell prices, and reorder thresholds.',
    defaultUom: 'ltr',
    createLabel: 'New lubricant',
    emptyHint: 'Add oil grades, coolants, or greases so advisors can issue them on jobs.',
    searchPlaceholder: 'SKU, grade, brand…',
  },
  tires: {
    slug: 'tires',
    title: 'Tires',
    badge: 'Fitment & stock',
    description:
      'Tire sizes and brands for fitment, inventory, and job cards — manage sell prices, reorder levels, and branch on-hand stock.',
    defaultUom: 'pcs',
    createLabel: 'New tire',
    emptyHint: 'Add tire sizes and brands so the counter can issue and sell fitments on jobs.',
    searchPlaceholder: 'SKU, size, brand…',
  },
  batteries: {
    slug: 'batteries',
    title: 'Batteries',
    badge: 'Power & AH',
    description:
      'Automotive batteries for replacements and job cards — track AH ratings, brands, sell prices, and reorder thresholds by branch.',
    defaultUom: 'pcs',
    createLabel: 'New battery',
    emptyHint: 'Add battery SKUs (AH / CCA) so the store can issue replacements on jobs.',
    searchPlaceholder: 'SKU, AH, brand…',
  },
  tools: {
    slug: 'tools',
    title: 'Tools',
    badge: 'Workshop gear',
    description:
      'Workshop tools and consumables as SKUs — track brands, sell prices, and stock thresholds for the store and shop floor.',
    defaultUom: 'pcs',
    createLabel: 'New tool',
    emptyHint: 'Add tools and consumables used on the shop floor so they can be issued on jobs.',
    searchPlaceholder: 'SKU, name, brand…',
  },
  filters: {
    slug: 'filters',
    title: 'Filters',
    badge: 'Service parts',
    description:
      'Oil, air, cabin, and fuel filters for service packages and job cards.',
    defaultUom: 'pcs',
    createLabel: 'New filter',
    emptyHint: 'Add filter SKUs linked to common service jobs.',
    searchPlaceholder: 'SKU, type, brand…',
  },
}

const DEFAULT_PROFILE: CategoryProfile = {
  slug: '',
  title: 'Spare parts',
  badge: 'SKU master',
  description:
    'SKU catalog for inventory and job cards — manage sell prices, categories, and stock thresholds for the parts counter.',
  defaultUom: 'pcs',
  createLabel: 'New part',
  emptyHint: 'Add the first SKU to start stocking and issuing parts on jobs.',
  searchPlaceholder: 'SKU, name, brand…',
}

const QUICK_CATEGORIES = [
  { slug: '', label: 'All parts' },
  { slug: 'lubricants', label: 'Lubricants' },
  { slug: 'tires', label: 'Tires' },
  { slug: 'batteries', label: 'Batteries' },
  { slug: 'tools', label: 'Tools' },
  { slug: 'filters', label: 'Filters' },
]

const COMMON_CATEGORIES = ['lubricants', 'tires', 'batteries', 'tools', 'filters', 'brakes', 'electrical', 'other']

function emptyForm(category = '', uom = 'pcs'): FormState {
  return {
    sku: '',
    name: '',
    brand: '',
    category,
    uom,
    default_sell_price: '0',
    min_stock: '',
    max_stock: '',
    is_active: true,
  }
}

function titleCase(value: string) {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function PartsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canWrite = hasPermission('inventory.manage')
  const { success, setSuccess } = useSuccessMessage()
  const [searchParams, setSearchParams] = useSearchParams()

  const [rows, setRows] = useState<Part[]>([])
  const [categoryOptions, setCategoryOptions] = useState<string[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    categories: 0,
    with_min_stock: 0,
    brands: 0,
    matched: 0,
    scoped: false,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState(() => searchParams.get('category') || '')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Part | null>(null)
  const [form, setForm] = useState<FormState>(() => emptyForm())
  const [pendingAction, setPendingAction] = useState<{ part: Part; action: 'deactivate' | 'activate' } | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  const profile = useMemo(() => {
    const key = categoryFilter.trim().toLowerCase()
    if (key && CATEGORY_PROFILES[key]) return CATEGORY_PROFILES[key]
    if (key) {
      return {
        ...DEFAULT_PROFILE,
        slug: key,
        title: titleCase(key),
        badge: 'Category',
        description: `${titleCase(key)} SKUs for inventory and job cards — manage prices, units, and stock thresholds.`,
        createLabel: `New ${key.slice(0, -1) === key ? key : key.replace(/s$/, '')}`,
        emptyHint: `No ${key} SKUs yet. Add the first item for this category.`,
      } satisfies CategoryProfile
    }
    return DEFAULT_PROFILE
  }, [categoryFilter])

  useEffect(() => {
    const fromUrl = searchParams.get('category') || ''
    if (fromUrl !== categoryFilter) {
      setCategoryFilter(fromUrl)
      setPage(1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Part[]>('/staff/parts', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(categoryFilter ? { category: categoryFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          active: res.meta.summary?.active ?? 0,
          inactive: res.meta.summary?.inactive ?? 0,
          categories: res.meta.summary?.categories ?? 0,
          with_min_stock: res.meta.summary?.with_min_stock ?? 0,
          brands: res.meta.summary?.brands ?? 0,
          matched: res.meta.summary?.matched ?? res.meta.total ?? 0,
          scoped: Boolean(res.meta.summary?.scoped),
        })
        if (Array.isArray(res.meta.filters?.categories) && res.meta.filters.categories.length) {
          setCategoryOptions(res.meta.filters.categories as string[])
        }
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load parts')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, categoryFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, categoryFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, categoryFilter])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function setCategory(next: string) {
    setCategoryFilter(next)
    setPage(1)
    if (next) setSearchParams({ category: next })
    else setSearchParams({})
  }

  function openCreate() {
    setEditing(null)
    setForm(emptyForm(categoryFilter || '', profile.defaultUom))
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(p: Part) {
    setEditing(p)
    setForm({
      sku: p.sku,
      name: p.name,
      brand: p.brand || '',
      category: p.category || '',
      uom: p.uom || 'pcs',
      default_sell_price: String(p.default_sell_price ?? '0'),
      min_stock: p.min_stock != null ? String(p.min_stock) : '',
      max_stock: p.max_stock != null ? String(p.max_stock) : '',
      is_active: p.is_active,
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      sku: [required(form.sku, 'SKU')],
      name: [required(form.name, 'Name')],
      default_sell_price: form.default_sell_price
        ? [positiveNumber(form.default_sell_price, 'Sell price')]
        : [],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canWrite) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    const payload = {
      sku: form.sku.trim(),
      name: form.name.trim(),
      brand: form.brand.trim() || null,
      category: form.category.trim() || null,
      uom: form.uom.trim() || 'pcs',
      default_sell_price: Number(form.default_sell_price) || 0,
      min_stock: form.min_stock !== '' ? Number(form.min_stock) : null,
      max_stock: form.max_stock !== '' ? Number(form.max_stock) : null,
      is_active: form.is_active,
    }
    try {
      if (editing) {
        const { sku: _sku, ...update } = payload
        await api.put(`/staff/parts/${editing.uuid}`, update)
        setSuccess(`Part “${payload.sku}” updated.`)
      } else {
        await api.post('/staff/parts', payload)
        setSuccess(`Part “${payload.sku}” created.`)
      }
      setOpen(false)
      setEditing(null)
      setForm(emptyForm(categoryFilter || '', profile.defaultUom))
      setFieldErrors({})
      await load(editing ? page : 1)
      if (!editing) setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmStatusAction() {
    if (!pendingAction || !canWrite) return
    setBusy(true)
    try {
      const active = pendingAction.action === 'activate'
      await api.put(`/staff/parts/${pendingAction.part.uuid}`, { is_active: active })
      setSuccess(active ? `Part “${pendingAction.part.sku}” reactivated.` : `Part “${pendingAction.part.sku}” deactivated.`)
      setPendingAction(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed')
    } finally {
      setBusy(false)
    }
  }

  const allCategories = Array.from(new Set([...COMMON_CATEGORIES, ...categoryOptions, categoryFilter].filter(Boolean)))
  const isScoped = Boolean(categoryFilter)
  const lowStockCount = rows.filter((r) => r.is_low_stock).length

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Inventory</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">{profile.badge}</Badge>
              {isScoped ? <Badge tone="brand">{titleCase(categoryFilter)}</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              {profile.title}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{profile.description}</p>
            {isScoped ? (
              <p className="mt-2 text-xs text-ink-muted">
                Showing category filter ·{' '}
                <Link to="/parts" className="font-medium text-brand hover:underline">
                  View full catalog
                </Link>
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Link to="/stock">
              <Button type="button" variant="ghost">
                Stock
              </Button>
            </Link>
            {canWrite ? (
              <Button type="button" onClick={openCreate}>
                {profile.createLabel}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
          {QUICK_CATEGORIES.map((c) => {
            const active = (c.slug || '') === (categoryFilter || '')
            return (
              <button
                key={c.slug || 'all'}
                type="button"
                onClick={() => setCategory(c.slug)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-line bg-white text-ink-muted hover:border-brand/40 hover:text-ink'
                }`}
              >
                {c.label}
              </button>
            )
          })}
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi
          label={isScoped ? `${profile.title} SKUs` : 'Total SKUs'}
          value={String(summary.total)}
          hint={isScoped ? 'In this category' : 'All parts'}
        />
        <Kpi label="Active" value={String(summary.active)} hint="Available to issue" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Hidden from new issues" />
        {isScoped ? (
          <Kpi label="Brands" value={String(summary.brands)} hint="Distinct brands" />
        ) : (
          <Kpi label="Categories" value={String(summary.categories)} hint="Distinct groups" />
        )}
        <Kpi
          label="Min stock set"
          value={String(summary.with_min_stock)}
          hint={lowStockCount > 0 && !loading ? `${lowStockCount} low on this page` : 'Threshold tracked'}
          tone="warn"
        />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>
          {!isScoped ? (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Category</label>
              <Select className="w-48" value={categoryFilter} onChange={(e) => setCategory(e.target.value)}>
                <option value="">All categories</option>
                {allCategories.map((c) => (
                  <option key={c} value={c}>
                    {titleCase(c)}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder={profile.searchPlaceholder}
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setQDraft('')
              setQ('')
              if (!isScoped) setCategory('')
            }}
          >
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">
              {isScoped ? `${profile.title} catalog` : 'Parts catalog'}
            </h2>
            <p className="text-sm text-ink-muted">
              {loading
                ? 'Loading…'
                : `${meta.total} SKU${meta.total === 1 ? '' : 's'}${statusFilter || q ? ' matched' : ''}`}
            </p>
          </div>
          {!canWrite ? (
            <p className="text-xs text-ink-muted">You need inventory.manage to create or edit parts.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">
              {isScoped ? `No ${profile.title.toLowerCase()} found` : 'No parts found'}
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || statusFilter
                ? 'Try adjusting search or status, or clear filters.'
                : canWrite
                  ? profile.emptyHint
                  : 'Ask store managers to maintain this catalog.'}
            </p>
            {canWrite && !q && !statusFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                {profile.createLabel}
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table
              headers={
                isScoped
                  ? ['SKU', 'Part', 'Sell price', 'On hand', 'Min', 'Status', '']
                  : ['SKU', 'Part', 'Category', 'Sell price', 'On hand', 'Status', '']
              }
            >
              {rows.map((p) => (
                <tr key={p.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 font-mono text-xs font-semibold text-ink">{p.sku}</td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-[11px] text-ink-muted">
                      {[p.brand, p.uom].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </td>
                  {!isScoped ? (
                    <td className="px-3 py-3 text-sm capitalize text-ink-muted">{p.category || '—'}</td>
                  ) : null}
                  <td className="px-3 py-3 text-sm font-semibold">{money(p.default_sell_price)}</td>
                  <td className="px-3 py-3 text-sm">
                    {p.qty_on_hand != null ? (
                      <span className={p.is_low_stock ? 'font-semibold text-warn' : ''}>
                        {qty(p.qty_on_hand)}
                        {p.is_low_stock ? ' · low' : ''}
                      </span>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                  {isScoped ? (
                    <td className="px-3 py-3 text-sm text-ink-muted">
                      {p.min_stock != null ? qty(p.min_stock) : '—'}
                    </td>
                  ) : null}
                  <td className="px-3 py-3">
                    <Badge tone={p.is_active ? 'ok' : 'neutral'}>{p.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    {canWrite ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => openEdit(p)}
                        >
                          Edit
                        </Button>
                        {p.is_active ? (
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingAction({ part: p, action: 'deactivate' })}
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingAction({ part: p, action: 'activate' })}
                          >
                            Activate
                          </Button>
                        )}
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

      <Modal
        open={open}
        title={editing ? `Edit ${isScoped ? profile.title.toLowerCase().replace(/s$/, '') : 'part'}` : profile.createLabel}
        onClose={() => {
          if (busy) return
          setOpen(false)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={(e) => void onSave(e)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="SKU" required error={fieldErrors.sku}>
              <Input
                disabled={busy || Boolean(editing)}
                invalid={Boolean(fieldErrors.sku)}
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder={
                  categoryFilter === 'lubricants'
                    ? 'e.g. OIL-5W30-4L'
                    : categoryFilter === 'tires'
                      ? 'e.g. TYR-185-65R15'
                      : categoryFilter === 'batteries'
                        ? 'e.g. BAT-35AH'
                        : categoryFilter === 'tools'
                          ? 'e.g. TOL-TORQUE-1'
                          : 'e.g. PART-001'
                }
              />
            </Field>
            <Field label="Name" required error={fieldErrors.name}>
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.name)}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={
                  categoryFilter === 'lubricants'
                    ? 'e.g. Engine Oil 5W-30 4L'
                    : categoryFilter === 'tires'
                      ? 'e.g. 185/65R15 Passenger Tire'
                      : categoryFilter === 'batteries'
                        ? 'e.g. 35AH Automotive Battery'
                        : categoryFilter === 'tools'
                          ? 'e.g. Torque Wrench 1/2"'
                          : undefined
                }
              />
            </Field>
            <Field label="Brand">
              <Input
                disabled={busy}
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder={
                  categoryFilter === 'tires'
                    ? 'e.g. MRF, Michelin'
                    : categoryFilter === 'batteries'
                      ? 'e.g. Exide, Amaron'
                      : categoryFilter === 'tools'
                        ? 'e.g. Stanley, Bosch'
                        : undefined
                }
              />
            </Field>
            <Field label="Category">
              <Input
                disabled={busy}
                list="part-categories"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="e.g. lubricants"
              />
              <datalist id="part-categories">
                {allCategories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
            <Field label="Unit of measure">
              <Select disabled={busy} value={form.uom} onChange={(e) => setForm({ ...form, uom: e.target.value })}>
                <option value="pcs">pcs</option>
                <option value="ltr">ltr</option>
                <option value="kg">kg</option>
                <option value="set">set</option>
                <option value="box">box</option>
              </Select>
            </Field>
            <Field label="Default sell price" error={fieldErrors.default_sell_price}>
              <Input
                type="number"
                step="0.01"
                disabled={busy}
                invalid={Boolean(fieldErrors.default_sell_price)}
                value={form.default_sell_price}
                onChange={(e) => setForm({ ...form, default_sell_price: e.target.value })}
              />
            </Field>
            <Field label="Min stock" hint="Low-stock alert threshold">
              <Input
                type="number"
                step="0.001"
                disabled={busy}
                value={form.min_stock}
                onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
              />
            </Field>
            <Field label="Max stock">
              <Input
                type="number"
                step="0.001"
                disabled={busy}
                value={form.max_stock}
                onChange={(e) => setForm({ ...form, max_stock: e.target.value })}
              />
            </Field>
            {editing ? (
              <Field label="Status">
                <Select
                  disabled={busy}
                  value={form.is_active ? '1' : '0'}
                  onChange={(e) => setForm({ ...form, is_active: e.target.value === '1' })}
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </Select>
              </Field>
            ) : null}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.action === 'activate' ? 'Activate part?' : 'Deactivate part?'}
        message={
          pendingAction?.action === 'activate'
            ? `“${pendingAction.part.sku}” will be available for stock issues and job cards again.`
            : `“${pendingAction?.part.sku || ''}” will be marked inactive and hidden from new issues. Stock history is retained.`
        }
        confirmLabel={pendingAction?.action === 'activate' ? 'Activate' : 'Deactivate'}
        busy={busy}
        onClose={() => setPendingAction(null)}
        onConfirm={() => void confirmStatusAction()}
      />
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
