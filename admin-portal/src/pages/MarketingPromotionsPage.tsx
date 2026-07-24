import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { MarketingPromotion, PageMeta } from '../api/types'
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
import { money, statusLabel, when } from '../lib/format'
import {
  collectErrors,
  hasErrors,
  mapApiFieldErrors,
  positiveNumber,
  required,
  type FieldErrors,
} from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  code: string
  title: string
  headline: string
  description: string
  promo_type: string
  discount_type: 'none' | 'percent' | 'fixed'
  discount_value: string
  channel: string
  priority: string
  badge_label: string
  is_active: boolean
  featured: boolean
  starts_at: string
  ends_at: string
  terms: string
  notes: string
}

const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'expired', label: 'Expired' },
  { value: 'inactive', label: 'Inactive' },
]

const PROMO_TYPES = [
  { value: 'seasonal', label: 'Seasonal' },
  { value: 'service_package', label: 'Service package' },
  { value: 'referral', label: 'Referral' },
  { value: 'loyalty_boost', label: 'Loyalty boost' },
  { value: 'flash_sale', label: 'Flash sale' },
  { value: 'custom', label: 'Custom' },
]

const CHANNELS = [
  { value: 'all', label: 'All channels' },
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'online', label: 'Online / portal' },
  { value: 'sms', label: 'SMS' },
  { value: 'email', label: 'Email' },
]

function emptyForm(): FormState {
  return {
    code: '',
    title: '',
    headline: '',
    description: '',
    promo_type: 'seasonal',
    discount_type: 'percent',
    discount_value: '',
    channel: 'all',
    priority: '10',
    badge_label: '',
    is_active: true,
    featured: false,
    starts_at: '',
    ends_at: '',
    terms: '',
    notes: '',
  }
}

function promoTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'active') return 'ok'
  if (status === 'scheduled') return 'brand'
  if (status === 'expired') return 'danger'
  if (status === 'inactive') return 'neutral'
  return 'warn'
}

function typeLabel(code: string) {
  return PROMO_TYPES.find((t) => t.value === code)?.label || statusLabel(code)
}

function channelLabel(code: string) {
  return CHANNELS.find((c) => c.value === code)?.label || statusLabel(code)
}

function offerLabel(row: MarketingPromotion) {
  if (row.discount_type === 'percent' && row.discount_value != null) return `${row.discount_value}% off`
  if (row.discount_type === 'fixed' && row.discount_value != null) return `${money(row.discount_value)} off`
  return 'Highlight only'
}

function toLocalInput(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function toApiDate(local: string) {
  if (!local.trim()) return null
  const d = new Date(local)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

export function MarketingPromotionsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('tenants.settings')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<MarketingPromotion[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    scheduled: 0,
    expired: 0,
    inactive: 0,
    featured: 0,
    conversions: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [channelFilter, setChannelFilter] = useState('')
  const [featuredFilter, setFeaturedFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<MarketingPromotion | null>(null)
  const [viewing, setViewing] = useState<MarketingPromotion | null>(null)
  const [pendingToggle, setPendingToggle] = useState<MarketingPromotion | null>(null)
  const [pendingDelete, setPendingDelete] = useState<MarketingPromotion | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<MarketingPromotion[]>('/staff/marketing/promotions', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(typeFilter ? { promo_type: typeFilter } : {}),
          ...(channelFilter ? { channel: channelFilter } : {}),
          ...(featuredFilter ? { featured: featuredFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          active: res.meta.summary?.active ?? 0,
          scheduled: res.meta.summary?.scheduled ?? 0,
          expired: res.meta.summary?.expired ?? 0,
          inactive: res.meta.summary?.inactive ?? 0,
          featured: res.meta.summary?.featured ?? 0,
          conversions: res.meta.summary?.conversions ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load promotions')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, typeFilter, channelFilter, featuredFilter, q],
  )

  useEffect(() => {
    if (!canManage) return
    void load(page)
  }, [page, statusFilter, typeFilter, channelFilter, featuredFilter, canManage, load])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, typeFilter, channelFilter, featuredFilter])

  useEffect(() => {
    if (!canManage) return
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm())
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(row: MarketingPromotion) {
    setEditing(row)
    setForm({
      code: row.code,
      title: row.title,
      headline: row.headline || '',
      description: row.description || '',
      promo_type: row.promo_type,
      discount_type:
        row.discount_type === 'fixed' ? 'fixed' : row.discount_type === 'none' ? 'none' : 'percent',
      discount_value: row.discount_value != null ? String(row.discount_value) : '',
      channel: row.channel,
      priority: String(row.priority ?? 0),
      badge_label: row.badge_label || '',
      is_active: row.is_active,
      featured: row.featured,
      starts_at: toLocalInput(row.starts_at),
      ends_at: toLocalInput(row.ends_at),
      terms: row.terms || '',
      notes: row.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      code: [required(form.code, 'Code')],
      title: [required(form.title, 'Title')],
      discount_value:
        form.discount_type === 'none'
          ? []
          : [required(form.discount_value, 'Discount'), positiveNumber(form.discount_value, 'Discount')],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)

    const payload = {
      code: form.code.trim().toUpperCase(),
      title: form.title.trim(),
      headline: form.headline.trim() || null,
      description: form.description.trim() || null,
      promo_type: form.promo_type,
      discount_type: form.discount_type,
      discount_value: form.discount_type === 'none' ? null : Number(form.discount_value),
      channel: form.channel,
      priority: Number(form.priority) || 0,
      badge_label: form.badge_label.trim() || null,
      is_active: form.is_active,
      featured: form.featured,
      starts_at: toApiDate(form.starts_at),
      ends_at: toApiDate(form.ends_at),
      terms: form.terms.trim() || null,
      notes: form.notes.trim() || null,
    }

    try {
      if (editing) {
        await api.put(`/staff/marketing/promotions/${editing.uuid}`, payload)
        setSuccess(`Promotion ${payload.code} updated.`)
      } else {
        await api.post('/staff/marketing/promotions', payload)
        setSuccess(`Promotion ${payload.code} created.`)
      }
      setOpen(false)
      setEditing(null)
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

  async function confirmToggle() {
    if (!pendingToggle || !canManage) return
    setBusy(true)
    try {
      const updated = await api.post<MarketingPromotion>(
        `/staff/marketing/promotions/${pendingToggle.uuid}/toggle`,
        {},
      )
      setSuccess(
        updated.is_active
          ? `Promotion ${updated.code} activated.`
          : `Promotion ${updated.code} deactivated.`,
      )
      setPendingToggle(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Toggle failed')
    } finally {
      setBusy(false)
    }
  }

  async function toggleFeature(row: MarketingPromotion) {
    if (!canManage) return
    setBusy(true)
    try {
      const updated = await api.post<MarketingPromotion>(
        `/staff/marketing/promotions/${row.uuid}/feature`,
        {},
      )
      setSuccess(updated.featured ? `${updated.code} featured.` : `${updated.code} unfeatured.`)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Feature update failed')
    } finally {
      setBusy(false)
    }
  }

  async function recordConversion(row: MarketingPromotion) {
    if (!canManage) return
    setBusy(true)
    try {
      await api.post(`/staff/marketing/promotions/${row.uuid}/convert`, {})
      setSuccess(`Conversion recorded for ${row.code}.`)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record conversion')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/marketing/promotions/${pendingDelete.uuid}`)
      setSuccess(`Promotion ${pendingDelete.code} deleted.`)
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
      setPendingDelete(null)
    } finally {
      setBusy(false)
    }
  }

  if (!canManage) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need tenants.settings permission to manage marketing promotions." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Marketing</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Campaigns</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Promotions
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Plan and run garage marketing campaigns — seasonal offers, service packages, and flash deals with
              channels, schedules, featured placement, and conversion tracking.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/marketing/coupons" className="font-medium text-brand hover:underline">
                Coupons
              </Link>
              {' · '}
              <Link to="/invoices" className="font-medium text-brand hover:underline">
                Invoices
              </Link>
              {' · '}
              <Link to="/estimates" className="font-medium text-brand hover:underline">
                Estimates
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Button type="button" onClick={openCreate}>
              New promotion
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <Kpi label="All promotions" value={String(summary.total)} hint="Campaign catalog" />
        <Kpi label="Live" value={String(summary.active)} hint="Running now" tone="ok" />
        <Kpi label="Scheduled" value={String(summary.scheduled)} hint="Starts later" tone="warn" />
        <Kpi label="Expired" value={String(summary.expired)} hint="Past end date" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Turned off" />
        <Kpi label="Featured" value={String(summary.featured)} hint="Highlighted" />
        <Kpi label="Conversions" value={String(summary.conversions)} hint="Recorded wins" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Type</label>
            <Select className="w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All types</option>
              {PROMO_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Channel</label>
            <Select className="w-40" value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)}>
              <option value="">All channels</option>
              {CHANNELS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Featured</label>
            <Select className="w-32" value={featuredFilter} onChange={(e) => setFeaturedFilter(e.target.value)}>
              <option value="">Any</option>
              <option value="1">Featured</option>
              <option value="0">Not featured</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-52"
              placeholder="Code, title, badge…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setTypeFilter('')
              setChannelFilter('')
              setFeaturedFilter('')
              setQDraft('')
              setQ('')
            }}
          >
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Promotion calendar</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} promotion${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No promotions yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Launch a seasonal campaign or service package offer to attract garage customers.
            </p>
            <Button className="mt-4" type="button" onClick={openCreate}>
              New promotion
            </Button>
          </div>
        ) : (
          <>
            <Table headers={['Promotion', 'Offer', 'Channel', 'Schedule', 'Performance', 'Status', '']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold tracking-wide">{row.code}</p>
                      {row.featured ? <Badge tone="brand">Featured</Badge> : null}
                      {row.badge_label ? <Badge tone="neutral">{row.badge_label}</Badge> : null}
                    </div>
                    <p className="text-sm font-medium text-ink">{row.title}</p>
                    <p className="text-xs text-ink-muted">
                      {typeLabel(row.promo_type)}
                      {row.headline ? ` · ${row.headline}` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p className="font-medium">{offerLabel(row)}</p>
                    <p className="text-xs text-ink-muted">Priority {row.priority}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">{channelLabel(row.channel)}</td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>{row.starts_at ? when(row.starts_at) : 'Immediate'}</p>
                    <p className="text-xs text-ink-muted">
                      {row.ends_at ? `Until ${when(row.ends_at)}` : 'No end date'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>{row.conversions} conversions</p>
                    <p className="text-xs text-ink-muted">{row.impressions} impressions</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge tone={promoTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => setViewing(row)}>
                        View
                      </Button>
                      <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openEdit(row)}>
                        Edit
                      </Button>
                      <Button
                        className="!px-2 !py-1 text-xs"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void toggleFeature(row)}
                      >
                        {row.featured ? 'Unfeature' : 'Feature'}
                      </Button>
                      <Button
                        className="!px-2 !py-1 text-xs"
                        variant="ghost"
                        disabled={busy || row.status !== 'active'}
                        onClick={() => void recordConversion(row)}
                      >
                        + Convert
                      </Button>
                      <Button
                        className="!px-2 !py-1 text-xs"
                        variant="ghost"
                        onClick={() => setPendingToggle(row)}
                      >
                        {row.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        className="!px-2 !py-1 text-xs"
                        variant="ghost"
                        onClick={() => setPendingDelete(row)}
                      >
                        Delete
                      </Button>
                    </div>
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
            />
          </>
        )}
      </Panel>

      <Modal
        open={open}
        title={editing ? `Edit · ${editing.code}` : 'New promotion'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSave} noValidate>
          <Field label="Code" required error={fieldErrors.code}>
            <Input
              value={form.code}
              onChange={(e) => {
                setForm({ ...form, code: e.target.value.toUpperCase() })
                setFieldErrors((f) => ({ ...f, code: '' }))
              }}
              placeholder="MONSOON24"
            />
          </Field>
          <Field label="Title" required error={fieldErrors.title}>
            <Input
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value })
                setFieldErrors((f) => ({ ...f, title: '' }))
              }}
              placeholder="Monsoon service special"
            />
          </Field>
          <div className="md:col-span-2">
            <Field label="Headline" error={fieldErrors.headline}>
              <Input
                value={form.headline}
                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                placeholder="Short line shown on posters or SMS"
              />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Description" error={fieldErrors.description}>
              <TextArea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What customers get and why it matters"
              />
            </Field>
          </div>
          <Field label="Promotion type" error={fieldErrors.promo_type}>
            <Select value={form.promo_type} onChange={(e) => setForm({ ...form, promo_type: e.target.value })}>
              {PROMO_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Channel" error={fieldErrors.channel}>
            <Select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
              {CHANNELS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Discount type" error={fieldErrors.discount_type}>
            <Select
              value={form.discount_type}
              onChange={(e) =>
                setForm({ ...form, discount_type: e.target.value as 'none' | 'percent' | 'fixed' })
              }
            >
              <option value="none">No numeric discount</option>
              <option value="percent">Percent (%)</option>
              <option value="fixed">Fixed amount</option>
            </Select>
          </Field>
          <Field label="Discount value" error={fieldErrors.discount_value}>
            <Input
              type="number"
              min={0}
              step="0.01"
              disabled={form.discount_type === 'none'}
              value={form.discount_value}
              onChange={(e) => {
                setForm({ ...form, discount_value: e.target.value })
                setFieldErrors((f) => ({ ...f, discount_value: '' }))
              }}
              placeholder={form.discount_type === 'none' ? 'N/A' : 'e.g. 15'}
            />
          </Field>
          <Field label="Priority" error={fieldErrors.priority}>
            <Input
              type="number"
              min={0}
              max={1000}
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            />
          </Field>
          <Field label="Badge label" error={fieldErrors.badge_label}>
            <Input
              value={form.badge_label}
              onChange={(e) => setForm({ ...form, badge_label: e.target.value })}
              placeholder="Limited time"
            />
          </Field>
          <Field label="Starts at" error={fieldErrors.starts_at}>
            <Input
              type="datetime-local"
              value={form.starts_at}
              onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
            />
          </Field>
          <Field label="Ends at" error={fieldErrors.ends_at}>
            <Input
              type="datetime-local"
              value={form.ends_at}
              onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
            />
          </Field>
          <div className="md:col-span-2 flex flex-wrap gap-4 rounded-xl border border-line bg-surface/60 px-3 py-2.5">
            <label className="inline-flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Active
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
                checked={form.featured}
                onChange={(e) => setForm({ ...form, featured: e.target.checked })}
              />
              Featured on dashboard / front desk
            </label>
          </div>
          <div className="md:col-span-2">
            <Field label="Terms & conditions" error={fieldErrors.terms}>
              <TextArea
                rows={2}
                value={form.terms}
                onChange={(e) => setForm({ ...form, terms: e.target.value })}
                placeholder="Valid on selected services, not combinable with other offers…"
              />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Internal notes" error={fieldErrors.notes}>
              <TextArea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Staff-only campaign notes…"
              />
            </Field>
          </div>
          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setOpen(false)
                setEditing(null)
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create promotion'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.code : 'Promotion'}
      >
        {viewing ? (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={promoTone(viewing.status)}>{statusLabel(viewing.status)}</Badge>
              {viewing.featured ? <Badge tone="brand">Featured</Badge> : null}
              {viewing.badge_label ? <Badge tone="neutral">{viewing.badge_label}</Badge> : null}
            </div>
            <p className="font-display text-lg font-semibold text-ink">{viewing.title}</p>
            {viewing.headline ? <p className="text-ink-muted">{viewing.headline}</p> : null}
            {viewing.description ? <p>{viewing.description}</p> : null}
            <dl className="grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-muted">Type</dt>
                <dd>{typeLabel(viewing.promo_type)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-muted">Offer</dt>
                <dd>{offerLabel(viewing)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-muted">Channel</dt>
                <dd>{channelLabel(viewing.channel)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-muted">Performance</dt>
                <dd>
                  {viewing.conversions} conversions · {viewing.impressions} impressions
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase tracking-wide text-ink-muted">Schedule</dt>
                <dd>
                  {viewing.starts_at ? when(viewing.starts_at) : 'Immediate'}
                  {viewing.ends_at ? ` → ${when(viewing.ends_at)}` : ''}
                </dd>
              </div>
            </dl>
            {viewing.terms ? (
              <p className="rounded-xl border border-line bg-surface/50 px-3 py-2 text-ink-muted">{viewing.terms}</p>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setViewing(null)}>
                Close
              </Button>
              <Button
                type="button"
                onClick={() => {
                  openEdit(viewing)
                  setViewing(null)
                }}
              >
                Edit
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={pendingToggle?.is_active ? 'Deactivate promotion?' : 'Activate promotion?'}
        message={
          pendingToggle?.is_active
            ? `${pendingToggle.code} will stop showing as live until reactivated.`
            : `${pendingToggle?.code || ''} will become live when within its schedule window.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        busy={busy}
        onClose={() => setPendingToggle(null)}
        onConfirm={() => void confirmToggle()}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete promotion?"
        message={
          pendingDelete?.featured && pendingDelete.status === 'active'
            ? `${pendingDelete.code} is featured and active. Unfeature or deactivate it before deleting.`
            : `Permanently remove ${pendingDelete?.code || ''}?`
        }
        confirmLabel={
          pendingDelete?.featured && pendingDelete.status === 'active' ? 'Understood' : 'Delete'
        }
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete?.featured && pendingDelete.status === 'active') {
            setPendingDelete(null)
            return
          }
          void confirmDelete()
        }}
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
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${ring}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
