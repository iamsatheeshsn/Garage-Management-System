import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, ServiceItem, TaxRate } from '../api/types'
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
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { money } from '../lib/format'
import {
  collectErrors,
  hasErrors,
  mapApiFieldErrors,
  positiveNumber,
  required,
  type FieldErrors,
} from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type Tab = 'taxes' | 'services'

type CategoryOption = { uuid: string; code: string; name: string; is_active: boolean }

type TaxForm = {
  code: string
  name: string
  rate_percent: string
  is_inclusive: boolean
  is_active: boolean
}

type ServiceForm = {
  code: string
  name: string
  description: string
  default_price: string
  duration_minutes: string
  category_uuid: string
  tax_rate_uuid: string
  is_active: boolean
}

const emptyTax = (): TaxForm => ({
  code: '',
  name: '',
  rate_percent: '18',
  is_inclusive: false,
  is_active: true,
})

const emptyService = (): ServiceForm => ({
  code: '',
  name: '',
  description: '',
  default_price: '0',
  duration_minutes: '60',
  category_uuid: '',
  tax_rate_uuid: '',
  is_active: true,
})

export function CatalogPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('tenants.settings')
  const { success, setSuccess } = useSuccessMessage()

  const [tab, setTab] = useState<Tab>('taxes')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  const [taxes, setTaxes] = useState<TaxRate[]>([])
  const [taxSummary, setTaxSummary] = useState({ total: 0, active: 0, inactive: 0 })
  const [taxMeta, setTaxMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [taxPage, setTaxPage] = useState(1)
  const [taxStatus, setTaxStatus] = useState('')
  const [taxQDraft, setTaxQDraft] = useState('')
  const [taxQ, setTaxQ] = useState('')
  const [taxOpen, setTaxOpen] = useState(false)
  const [editingTax, setEditingTax] = useState<TaxRate | null>(null)
  const [taxForm, setTaxForm] = useState<TaxForm>(emptyTax())
  const [taxErrors, setTaxErrors] = useState<FieldErrors>({})
  const [pendingTax, setPendingTax] = useState<{ row: TaxRate; active: boolean } | null>(null)

  const [services, setServices] = useState<ServiceItem[]>([])
  const [svcSummary, setSvcSummary] = useState({ total: 0, active: 0, inactive: 0, categories: 0 })
  const [svcMeta, setSvcMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [svcPage, setSvcPage] = useState(1)
  const [svcStatus, setSvcStatus] = useState('')
  const [svcCategory, setSvcCategory] = useState('')
  const [svcQDraft, setSvcQDraft] = useState('')
  const [svcQ, setSvcQ] = useState('')
  const [svcOpen, setSvcOpen] = useState(false)
  const [editingSvc, setEditingSvc] = useState<ServiceItem | null>(null)
  const [svcForm, setSvcForm] = useState<ServiceForm>(emptyService())
  const [svcErrors, setSvcErrors] = useState<FieldErrors>({})
  const [pendingSvc, setPendingSvc] = useState<{ row: ServiceItem; active: boolean } | null>(null)
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [taxOptions, setTaxOptions] = useState<TaxRate[]>([])

  useEffect(() => {
    const t = window.setTimeout(() => setTaxQ(taxQDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [taxQDraft])

  useEffect(() => {
    const t = window.setTimeout(() => setSvcQ(svcQDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [svcQDraft])

  useEffect(() => {
    void (async () => {
      try {
        const [cats, taxRes] = await Promise.all([
          apiRef.current.getPage<CategoryOption[]>('/staff/service-categories', {
            page: 1,
            per_page: 100,
            status: 'active',
          }),
          apiRef.current.getPage<TaxRate[]>('/staff/tax-rates', {
            page: 1,
            per_page: 100,
            status: 'active',
          }),
        ])
        setCategories(Array.isArray(cats.data) ? cats.data : [])
        setTaxOptions(Array.isArray(taxRes.data) ? taxRes.data : [])
      } catch {
        /* optional for forms */
      }
    })()
  }, [])

  const loadTaxes = useCallback(
    async (pageNum = taxPage) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<TaxRate[]>('/staff/tax-rates', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(taxStatus ? { status: taxStatus } : {}),
          ...(taxQ ? { q: taxQ } : {}),
        })
        setTaxes(Array.isArray(res.data) ? res.data : [])
        setTaxMeta(res.meta)
        setTaxPage(res.meta.current_page)
        setTaxSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          active: res.meta.summary?.active ?? 0,
          inactive: res.meta.summary?.inactive ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load tax rates')
      } finally {
        setLoading(false)
      }
    },
    [taxPage, taxStatus, taxQ],
  )

  const loadServices = useCallback(
    async (pageNum = svcPage) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<ServiceItem[]>('/staff/services', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(svcStatus ? { status: svcStatus } : {}),
          ...(svcCategory ? { category_uuid: svcCategory } : {}),
          ...(svcQ ? { q: svcQ } : {}),
        })
        setServices(Array.isArray(res.data) ? res.data : [])
        setSvcMeta(res.meta)
        setSvcPage(res.meta.current_page)
        setSvcSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          active: res.meta.summary?.active ?? 0,
          inactive: res.meta.summary?.inactive ?? 0,
          categories: res.meta.summary?.categories ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load services')
      } finally {
        setLoading(false)
      }
    },
    [svcPage, svcStatus, svcCategory, svcQ],
  )

  useEffect(() => {
    if (tab === 'taxes') void loadTaxes(taxPage)
  }, [tab, taxPage, taxStatus])

  useEffect(() => {
    if (tab === 'taxes') {
      setTaxPage(1)
      void loadTaxes(1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taxQ])

  useEffect(() => {
    setTaxPage(1)
  }, [taxStatus])

  useEffect(() => {
    if (tab === 'services') void loadServices(svcPage)
  }, [tab, svcPage, svcStatus, svcCategory])

  useEffect(() => {
    if (tab === 'services') {
      setSvcPage(1)
      void loadServices(1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svcQ])

  useEffect(() => {
    setSvcPage(1)
  }, [svcStatus, svcCategory])

  function openCreateTax() {
    setEditingTax(null)
    setTaxForm(emptyTax())
    setTaxErrors({})
    setError(null)
    setTaxOpen(true)
  }

  function openEditTax(row: TaxRate) {
    setEditingTax(row)
    setTaxForm({
      code: row.code,
      name: row.name,
      rate_percent: String(row.rate_percent),
      is_inclusive: row.is_inclusive,
      is_active: row.is_active,
    })
    setTaxErrors({})
    setError(null)
    setTaxOpen(true)
  }

  function openCreateSvc() {
    setEditingSvc(null)
    setSvcForm({
      ...emptyService(),
      tax_rate_uuid: taxOptions[0]?.uuid || '',
      category_uuid: categories[0]?.uuid || '',
    })
    setSvcErrors({})
    setError(null)
    setSvcOpen(true)
  }

  function openEditSvc(row: ServiceItem) {
    setEditingSvc(row)
    setSvcForm({
      code: row.code,
      name: row.name,
      description: row.description || '',
      default_price: String(row.default_price),
      duration_minutes: row.duration_minutes != null ? String(row.duration_minutes) : '',
      category_uuid: row.category?.uuid || '',
      tax_rate_uuid: row.tax_rate?.uuid || '',
      is_active: row.is_active,
    })
    setSvcErrors({})
    setError(null)
    setSvcOpen(true)
  }

  function validateTax() {
    return collectErrors({
      code: editingTax ? [] : [required(taxForm.code, 'Code')],
      name: [required(taxForm.name, 'Name')],
      rate_percent: [
        required(taxForm.rate_percent, 'Rate'),
        Number(taxForm.rate_percent) < 0 ? 'Rate must be 0 or greater.' : null,
      ],
    })
  }

  function validateService() {
    return collectErrors({
      code: editingSvc ? [] : [required(svcForm.code, 'Code')],
      name: [required(svcForm.name, 'Name')],
      default_price: [
        required(svcForm.default_price, 'Default price'),
        positiveNumber(svcForm.default_price, 'Default price'),
      ],
    })
  }

  async function saveTax(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = validateTax()
    setTaxErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      if (editingTax) {
        await api.put(`/staff/tax-rates/${editingTax.uuid}`, {
          name: taxForm.name.trim(),
          rate_percent: Number(taxForm.rate_percent),
          is_inclusive: taxForm.is_inclusive,
          is_active: taxForm.is_active,
        })
        setSuccess(`Tax rate “${taxForm.name.trim()}” updated.`)
      } else {
        await api.post('/staff/tax-rates', {
          code: taxForm.code.trim().toUpperCase(),
          name: taxForm.name.trim(),
          rate_percent: Number(taxForm.rate_percent),
          is_inclusive: taxForm.is_inclusive,
          is_active: taxForm.is_active,
        })
        setSuccess('Tax rate created.')
      }
      setTaxOpen(false)
      setEditingTax(null)
      await loadTaxes(editingTax ? taxPage : 1)
      if (!editingTax) setTaxPage(1)
      const taxRes = await api.getPage<TaxRate[]>('/staff/tax-rates', {
        page: 1,
        per_page: 100,
        status: 'active',
      })
      setTaxOptions(Array.isArray(taxRes.data) ? taxRes.data : [])
    } catch (err) {
      if (err instanceof ApiError) {
        setTaxErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Tax save failed')
    } finally {
      setBusy(false)
    }
  }

  async function saveService(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = validateService()
    setSvcErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    const payload = {
      name: svcForm.name.trim(),
      description: svcForm.description.trim() || null,
      default_price: Number(svcForm.default_price),
      duration_minutes: svcForm.duration_minutes ? Number(svcForm.duration_minutes) : null,
      category_uuid: svcForm.category_uuid || null,
      tax_rate_uuid: svcForm.tax_rate_uuid || null,
      is_active: svcForm.is_active,
    }
    try {
      if (editingSvc) {
        await api.put(`/staff/services/${editingSvc.uuid}`, payload)
        setSuccess(`Service “${svcForm.name.trim()}” updated.`)
      } else {
        await api.post('/staff/services', {
          ...payload,
          code: svcForm.code.trim().toUpperCase(),
        })
        setSuccess('Billable service created.')
      }
      setSvcOpen(false)
      setEditingSvc(null)
      await loadServices(editingSvc ? svcPage : 1)
      if (!editingSvc) setSvcPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setSvcErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Service save failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmTaxStatus() {
    if (!pendingTax || !canManage) return
    setBusy(true)
    try {
      await api.put(`/staff/tax-rates/${pendingTax.row.uuid}`, { is_active: pendingTax.active })
      setSuccess(
        pendingTax.active
          ? `Tax “${pendingTax.row.name}” activated.`
          : `Tax “${pendingTax.row.name}” deactivated.`,
      )
      setPendingTax(null)
      await loadTaxes(taxPage)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmSvcStatus() {
    if (!pendingSvc || !canManage) return
    setBusy(true)
    try {
      await api.put(`/staff/services/${pendingSvc.row.uuid}`, { is_active: pendingSvc.active })
      setSuccess(
        pendingSvc.active
          ? `Service “${pendingSvc.row.name}” activated.`
          : `Service “${pendingSvc.row.name}” deactivated.`,
      )
      setPendingSvc(null)
      await loadServices(svcPage)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed')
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Catalog</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Pricing & tax</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Tax &amp; services
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Maintain GST and other tax rates, then price the billable services your advisors add to estimates and job
              cards.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/service-categories" className="font-medium text-brand hover:underline">
                Service categories
              </Link>
              {' · '}
              <Link to="/service-packages" className="font-medium text-brand hover:underline">
                Packages
              </Link>
              {' · '}
              <Link to="/labor-charges" className="font-medium text-brand hover:underline">
                Labor charges
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={loading || busy}
              onClick={() => void (tab === 'taxes' ? loadTaxes(taxPage) : loadServices(svcPage))}
            >
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canManage ? (
              <Button type="button" onClick={() => (tab === 'taxes' ? openCreateTax() : openCreateSvc())}>
                {tab === 'taxes' ? 'Add tax rate' : 'Add service'}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <div className="flex flex-wrap gap-2">
        <TabButton active={tab === 'taxes'} onClick={() => setTab('taxes')}>
          Tax rates
        </TabButton>
        <TabButton active={tab === 'services'} onClick={() => setTab('services')}>
          Billable services
        </TabButton>
      </div>

      {tab === 'taxes' ? (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <Kpi label="Tax rates" value={String(taxSummary.total)} hint="All configured rates" />
            <Kpi label="Active" value={String(taxSummary.active)} hint="Available on billing" tone="ok" />
            <Kpi label="Inactive" value={String(taxSummary.inactive)} hint="Hidden from new docs" />
          </section>

          <Panel>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Status
                </label>
                <Select className="w-40" value={taxStatus} onChange={(e) => setTaxStatus(e.target.value)}>
                  <option value="">All</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Search
                </label>
                <Input
                  className="w-56"
                  placeholder="Code or name…"
                  value={taxQDraft}
                  onChange={(e) => setTaxQDraft(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setTaxStatus('')
                  setTaxQDraft('')
                  setTaxQ('')
                }}
              >
                Reset
              </Button>
            </div>
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Tax rate register</h2>
                <p className="text-sm text-ink-muted">
                  {loading ? 'Loading…' : `${taxMeta.total} rate${taxMeta.total === 1 ? '' : 's'}`}
                </p>
              </div>
              {!canManage ? (
                <p className="text-xs text-ink-muted">You need tenants.settings to edit tax rates.</p>
              ) : null}
            </div>

            {taxes.length === 0 && !loading ? (
              <div className="px-5 py-12 text-center">
                <p className="font-display text-lg font-semibold text-ink">No tax rates</p>
                <p className="mt-1 text-sm text-ink-muted">Add GST or VAT rates used on invoices and estimates.</p>
                {canManage ? (
                  <Button className="mt-4" type="button" onClick={openCreateTax}>
                    Add tax rate
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                <Table headers={['Code', 'Name', 'Rate', 'Type', 'Status', '']}>
                  {taxes.map((t) => (
                    <tr key={t.uuid} className="border-b border-line/70">
                      <td className="px-3 py-2.5 font-semibold">{t.code}</td>
                      <td className="px-3 py-2.5">{t.name}</td>
                      <td className="px-3 py-2.5">{Number(t.rate_percent)}%</td>
                      <td className="px-3 py-2.5 text-sm text-ink-muted">
                        {t.is_inclusive ? 'Inclusive' : 'Exclusive'}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={t.is_active ? 'ok' : 'neutral'}>
                          {t.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {canManage ? (
                          <div className="flex flex-wrap justify-end gap-1">
                            <Button
                              className="!px-2 !py-1 text-xs"
                              variant="ghost"
                              onClick={() => openEditTax(t)}
                            >
                              Edit
                            </Button>
                            <Button
                              className="!px-2 !py-1 text-xs"
                              variant="ghost"
                              onClick={() => setPendingTax({ row: t, active: !t.is_active })}
                            >
                              {t.is_active ? 'Deactivate' : 'Activate'}
                            </Button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </Table>
                <PaginationBar
                  page={taxMeta.current_page}
                  lastPage={taxMeta.last_page}
                  total={taxMeta.total}
                  perPage={taxMeta.per_page || DEFAULT_PAGE_SIZE}
                  onPageChange={setTaxPage}
                />
              </>
            )}
          </Panel>
        </>
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Services" value={String(svcSummary.total)} hint="Billable catalog" />
            <Kpi label="Active" value={String(svcSummary.active)} hint="Selectable on jobs" tone="ok" />
            <Kpi label="Inactive" value={String(svcSummary.inactive)} hint="Retired items" />
            <Kpi label="Categories" value={String(svcSummary.categories)} hint="Active groupings" tone="warn" />
          </section>

          <Panel>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Status
                </label>
                <Select className="w-40" value={svcStatus} onChange={(e) => setSvcStatus(e.target.value)}>
                  <option value="">All</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Category
                </label>
                <Select className="w-48" value={svcCategory} onChange={(e) => setSvcCategory(e.target.value)}>
                  <option value="">All categories</option>
                  {categories.map((c) => (
                    <option key={c.uuid} value={c.uuid}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Search
                </label>
                <Input
                  className="w-56"
                  placeholder="Code, name…"
                  value={svcQDraft}
                  onChange={(e) => setSvcQDraft(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSvcStatus('')
                  setSvcCategory('')
                  setSvcQDraft('')
                  setSvcQ('')
                }}
              >
                Reset
              </Button>
            </div>
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Service catalog</h2>
                <p className="text-sm text-ink-muted">
                  {loading ? 'Loading…' : `${svcMeta.total} service${svcMeta.total === 1 ? '' : 's'}`}
                </p>
              </div>
              {!canManage ? (
                <p className="text-xs text-ink-muted">You need tenants.settings to edit services.</p>
              ) : null}
            </div>

            {services.length === 0 && !loading ? (
              <div className="px-5 py-12 text-center">
                <p className="font-display text-lg font-semibold text-ink">No services yet</p>
                <p className="mt-1 text-sm text-ink-muted">
                  Add oil changes, alignments, and other billable work items.
                </p>
                {canManage ? (
                  <Button className="mt-4" type="button" onClick={openCreateSvc}>
                    Add service
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                <Table headers={['Code', 'Name', 'Category', 'Price', 'Tax', 'Duration', 'Status', '']}>
                  {services.map((s) => (
                    <tr key={s.uuid} className="border-b border-line/70">
                      <td className="px-3 py-2.5 font-semibold">{s.code}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium">{s.name}</p>
                        {s.description ? (
                          <p className="text-xs text-ink-muted line-clamp-1">{s.description}</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-sm text-ink-muted">{s.category?.name || '—'}</td>
                      <td className="px-3 py-2.5 font-medium">{money(s.default_price)}</td>
                      <td className="px-3 py-2.5 text-sm text-ink-muted">
                        {s.tax_rate ? `${s.tax_rate.code} (${Number(s.tax_rate.rate_percent)}%)` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-sm">
                        {s.duration_minutes != null ? `${s.duration_minutes}m` : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={s.is_active ? 'ok' : 'neutral'}>
                          {s.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {canManage ? (
                          <div className="flex flex-wrap justify-end gap-1">
                            <Button
                              className="!px-2 !py-1 text-xs"
                              variant="ghost"
                              onClick={() => openEditSvc(s)}
                            >
                              Edit
                            </Button>
                            <Button
                              className="!px-2 !py-1 text-xs"
                              variant="ghost"
                              onClick={() => setPendingSvc({ row: s, active: !s.is_active })}
                            >
                              {s.is_active ? 'Deactivate' : 'Activate'}
                            </Button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </Table>
                <PaginationBar
                  page={svcMeta.current_page}
                  lastPage={svcMeta.last_page}
                  total={svcMeta.total}
                  perPage={svcMeta.per_page || DEFAULT_PAGE_SIZE}
                  onPageChange={setSvcPage}
                />
              </>
            )}
          </Panel>
        </>
      )}

      <Modal
        open={taxOpen}
        title={editingTax ? `Edit tax · ${editingTax.code}` : 'New tax rate'}
        onClose={() => {
          setTaxOpen(false)
          setEditingTax(null)
          setTaxErrors({})
        }}
      >
        <form className="space-y-3" onSubmit={saveTax} noValidate>
          {!editingTax ? (
            <Field label="Code" required error={taxErrors.code}>
              <Input
                invalid={Boolean(taxErrors.code)}
                placeholder="e.g. GST18"
                value={taxForm.code}
                onChange={(e) => {
                  setTaxForm({ ...taxForm, code: e.target.value })
                  setTaxErrors((f) => ({ ...f, code: '' }))
                }}
              />
            </Field>
          ) : (
            <p className="text-sm text-ink-muted">
              Code: <strong>{editingTax.code}</strong>
            </p>
          )}
          <Field label="Name" required error={taxErrors.name}>
            <Input
              invalid={Boolean(taxErrors.name)}
              value={taxForm.name}
              onChange={(e) => {
                setTaxForm({ ...taxForm, name: e.target.value })
                setTaxErrors((f) => ({ ...f, name: '' }))
              }}
            />
          </Field>
          <Field label="Rate %" required error={taxErrors.rate_percent}>
            <Input
              type="number"
              step="0.01"
              min={0}
              max={100}
              invalid={Boolean(taxErrors.rate_percent)}
              value={taxForm.rate_percent}
              onChange={(e) => {
                setTaxForm({ ...taxForm, rate_percent: e.target.value })
                setTaxErrors((f) => ({ ...f, rate_percent: '' }))
              }}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={taxForm.is_inclusive}
              onChange={(e) => setTaxForm({ ...taxForm, is_inclusive: e.target.checked })}
            />
            Tax-inclusive pricing
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={taxForm.is_active}
              onChange={(e) => setTaxForm({ ...taxForm, is_active: e.target.checked })}
            />
            Active
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setTaxOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editingTax ? 'Save changes' : 'Create tax rate'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={svcOpen}
        title={editingSvc ? `Edit service · ${editingSvc.code}` : 'New billable service'}
        onClose={() => {
          setSvcOpen(false)
          setEditingSvc(null)
          setSvcErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={saveService} noValidate>
          {!editingSvc ? (
            <Field label="Code" required error={svcErrors.code}>
              <Input
                invalid={Boolean(svcErrors.code)}
                placeholder="e.g. OIL-CHG"
                value={svcForm.code}
                onChange={(e) => {
                  setSvcForm({ ...svcForm, code: e.target.value })
                  setSvcErrors((f) => ({ ...f, code: '' }))
                }}
              />
            </Field>
          ) : (
            <div className="md:col-span-2 text-sm text-ink-muted">
              Code: <strong>{editingSvc.code}</strong>
            </div>
          )}
          <Field label="Name" required error={svcErrors.name}>
            <Input
              invalid={Boolean(svcErrors.name)}
              value={svcForm.name}
              onChange={(e) => {
                setSvcForm({ ...svcForm, name: e.target.value })
                setSvcErrors((f) => ({ ...f, name: '' }))
              }}
            />
          </Field>
          <Field label="Default price" required error={svcErrors.default_price}>
            <Input
              type="number"
              step="0.01"
              min={0}
              invalid={Boolean(svcErrors.default_price)}
              value={svcForm.default_price}
              onChange={(e) => {
                setSvcForm({ ...svcForm, default_price: e.target.value })
                setSvcErrors((f) => ({ ...f, default_price: '' }))
              }}
            />
          </Field>
          <Field label="Duration (minutes)">
            <Input
              type="number"
              min={1}
              value={svcForm.duration_minutes}
              onChange={(e) => setSvcForm({ ...svcForm, duration_minutes: e.target.value })}
            />
          </Field>
          <Field label="Category">
            <Select
              value={svcForm.category_uuid}
              onChange={(e) => setSvcForm({ ...svcForm, category_uuid: e.target.value })}
            >
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.uuid} value={c.uuid}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tax rate">
            <Select
              value={svcForm.tax_rate_uuid}
              onChange={(e) => setSvcForm({ ...svcForm, tax_rate_uuid: e.target.value })}
            >
              <option value="">No default tax</option>
              {taxOptions.map((t) => (
                <option key={t.uuid} value={t.uuid}>
                  {t.code} — {Number(t.rate_percent)}%
                </option>
              ))}
            </Select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Description">
              <TextArea
                rows={3}
                value={svcForm.description}
                onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input
              type="checkbox"
              checked={svcForm.is_active}
              onChange={(e) => setSvcForm({ ...svcForm, is_active: e.target.checked })}
            />
            Active — available on estimates and job cards
          </label>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setSvcOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editingSvc ? 'Save changes' : 'Create service'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingTax)}
        title={pendingTax?.active ? 'Activate tax rate?' : 'Deactivate tax rate?'}
        message={
          pendingTax?.active
            ? `“${pendingTax.row.name}” will be available again on new billing documents.`
            : `“${pendingTax?.row.name || ''}” will be hidden from new invoices and estimates.`
        }
        confirmLabel={pendingTax?.active ? 'Activate' : 'Deactivate'}
        busy={busy}
        onClose={() => setPendingTax(null)}
        onConfirm={() => void confirmTaxStatus()}
      />

      <ConfirmDialog
        open={Boolean(pendingSvc)}
        title={pendingSvc?.active ? 'Activate service?' : 'Deactivate service?'}
        message={
          pendingSvc?.active
            ? `“${pendingSvc.row.name}” will appear again when adding job lines.`
            : `“${pendingSvc?.row.name || ''}” will be hidden from new estimates and work orders.`
        }
        confirmLabel={pendingSvc?.active ? 'Activate' : 'Deactivate'}
        busy={busy}
        onClose={() => setPendingSvc(null)}
        onConfirm={() => void confirmSvcStatus()}
      />
    </div>
  )
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${
        active
          ? 'border-brand bg-orange-50 text-brand'
          : 'border-line bg-panel text-ink-muted hover:border-brand/40 hover:text-ink'
      }`}
    >
      {children}
    </button>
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
