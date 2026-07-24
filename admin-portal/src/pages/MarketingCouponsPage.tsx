import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { MarketingCoupon, PageMeta } from '../api/types'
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
  name: string
  description: string
  discount_type: 'percent' | 'fixed'
  discount_value: string
  currency_code: string
  max_redemptions: string
  min_amount: string
  applies_to: string
  is_active: boolean
  starts_at: string
  ends_at: string
  notes: string
}

type PreviewResult = {
  eligible: boolean
  reason?: string | null
  discount: number
  amount_after: number
  coupon: MarketingCoupon
}

const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'expired', label: 'Expired' },
  { value: 'exhausted', label: 'Exhausted' },
  { value: 'inactive', label: 'Inactive' },
]

const APPLIES = [
  { value: 'all', label: 'Entire bill' },
  { value: 'labor', label: 'Labour only' },
  { value: 'parts', label: 'Parts only' },
  { value: 'services', label: 'Services only' },
]

const CURRENCIES = ['INR', 'USD', 'AED', 'EUR', 'GBP']

function emptyForm(): FormState {
  return {
    code: '',
    name: '',
    description: '',
    discount_type: 'percent',
    discount_value: '',
    currency_code: 'INR',
    max_redemptions: '',
    min_amount: '',
    applies_to: 'all',
    is_active: true,
    starts_at: '',
    ends_at: '',
    notes: '',
  }
}

function couponTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'active') return 'ok'
  if (status === 'scheduled') return 'brand'
  if (status === 'expired' || status === 'exhausted') return 'danger'
  if (status === 'inactive') return 'neutral'
  return 'warn'
}

function discountLabel(row: MarketingCoupon) {
  if (row.discount_type === 'percent') return `${row.discount_value}% off`
  return `${money(row.discount_value, row.currency)} off`
}

function appliesLabel(code: string) {
  return APPLIES.find((a) => a.value === code)?.label || statusLabel(code)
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

export function MarketingCouponsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('tenants.settings')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<MarketingCoupon[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    scheduled: 0,
    expired: 0,
    exhausted: 0,
    inactive: 0,
    redemptions: 0,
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
  const [appliesFilter, setAppliesFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<MarketingCoupon | null>(null)
  const [viewing, setViewing] = useState<MarketingCoupon | null>(null)
  const [pendingToggle, setPendingToggle] = useState<MarketingCoupon | null>(null)
  const [pendingDelete, setPendingDelete] = useState<MarketingCoupon | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewCode, setPreviewCode] = useState('')
  const [previewAmount, setPreviewAmount] = useState('1000')
  const [previewApplies, setPreviewApplies] = useState('all')
  const [previewErrors, setPreviewErrors] = useState<FieldErrors>({})
  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<MarketingCoupon[]>('/staff/marketing/coupons', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(typeFilter ? { discount_type: typeFilter } : {}),
          ...(appliesFilter ? { applies_to: appliesFilter } : {}),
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
          exhausted: res.meta.summary?.exhausted ?? 0,
          inactive: res.meta.summary?.inactive ?? 0,
          redemptions: res.meta.summary?.redemptions ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load coupons')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, typeFilter, appliesFilter, q],
  )

  useEffect(() => {
    if (!canManage) return
    void load(page)
  }, [page, statusFilter, typeFilter, appliesFilter, canManage, load])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, typeFilter, appliesFilter])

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

  function openEdit(row: MarketingCoupon) {
    setEditing(row)
    setForm({
      code: row.code,
      name: row.name,
      description: row.description || '',
      discount_type: row.discount_type === 'fixed' ? 'fixed' : 'percent',
      discount_value: String(row.discount_value),
      currency_code: row.currency || 'INR',
      max_redemptions: row.max_redemptions != null ? String(row.max_redemptions) : '',
      min_amount: row.min_amount != null ? String(row.min_amount) : '',
      applies_to: row.applies_to || 'all',
      is_active: row.is_active,
      starts_at: toLocalInput(row.starts_at),
      ends_at: toLocalInput(row.ends_at),
      notes: row.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      code: [required(form.code, 'Code')],
      name: [required(form.name, 'Name')],
      discount_value: [required(form.discount_value, 'Discount'), positiveNumber(form.discount_value, 'Discount')],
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
      name: form.name.trim(),
      description: form.description.trim() || null,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      currency_code: form.currency_code,
      max_redemptions: form.max_redemptions.trim() === '' ? null : Number(form.max_redemptions),
      min_amount: form.min_amount.trim() === '' ? null : Number(form.min_amount),
      applies_to: form.applies_to,
      is_active: form.is_active,
      starts_at: toApiDate(form.starts_at),
      ends_at: toApiDate(form.ends_at),
      notes: form.notes.trim() || null,
    }

    try {
      if (editing) {
        await api.put(`/staff/marketing/coupons/${editing.uuid}`, payload)
        setSuccess(`Coupon ${payload.code} updated.`)
      } else {
        await api.post('/staff/marketing/coupons', payload)
        setSuccess(`Coupon ${payload.code} created.`)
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
      const updated = await api.post<MarketingCoupon>(`/staff/marketing/coupons/${pendingToggle.uuid}/toggle`, {})
      setSuccess(
        updated.is_active
          ? `Coupon ${updated.code} activated.`
          : `Coupon ${updated.code} deactivated.`,
      )
      setPendingToggle(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Toggle failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/marketing/coupons/${pendingDelete.uuid}`)
      setSuccess(`Coupon ${pendingDelete.code} deleted.`)
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
      setPendingDelete(null)
    } finally {
      setBusy(false)
    }
  }

  async function runPreview(e: FormEvent) {
    e.preventDefault()
    const errs = collectErrors({
      code: [required(previewCode, 'Coupon code')],
      amount: [required(previewAmount, 'Amount'), positiveNumber(previewAmount, 'Amount')],
    })
    setPreviewErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const result = await api.post<PreviewResult>('/staff/marketing/coupons/preview', {
        code: previewCode.trim().toUpperCase(),
        amount: Number(previewAmount),
        applies_to: previewApplies,
      })
      setPreviewResult(result)
      setError(null)
    } catch (err) {
      setPreviewResult(null)
      if (err instanceof ApiError) {
        setPreviewErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Preview failed')
    } finally {
      setBusy(false)
    }
  }

  if (!canManage) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need tenants.settings permission to manage marketing coupons." />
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
              <Badge tone="neutral">Discounts</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Coupons
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Create and manage discount codes for garage invoices and estimates — percent or fixed offers, usage
              limits, validity windows, and labour / parts / service scope.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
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
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setPreviewOpen(true)
                setPreviewResult(null)
                setPreviewErrors({})
              }}
            >
              Preview discount
            </Button>
            <Button type="button" onClick={openCreate}>
              New coupon
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <Kpi label="All coupons" value={String(summary.total)} hint="Catalog size" />
        <Kpi label="Active" value={String(summary.active)} hint="Redeemable now" tone="ok" />
        <Kpi label="Scheduled" value={String(summary.scheduled)} hint="Starts later" tone="warn" />
        <Kpi label="Expired" value={String(summary.expired)} hint="Past end date" />
        <Kpi label="Exhausted" value={String(summary.exhausted)} hint="Usage limit hit" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Turned off" />
        <Kpi label="Redemptions" value={String(summary.redemptions)} hint="Times used" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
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
            <Select className="w-36" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All types</option>
              <option value="percent">Percent</option>
              <option value="fixed">Fixed</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Applies to</label>
            <Select className="w-40" value={appliesFilter} onChange={(e) => setAppliesFilter(e.target.value)}>
              <option value="">All scopes</option>
              {APPLIES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-52"
              placeholder="Code, name…"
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
              setAppliesFilter('')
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
            <h2 className="font-display text-lg font-semibold">Coupon catalog</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} coupon${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No coupons yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Create a discount code for seasonal offers, fleet deals, or loyalty incentives.
            </p>
            <Button className="mt-4" type="button" onClick={openCreate}>
              New coupon
            </Button>
          </div>
        ) : (
          <>
            <Table headers={['Code', 'Offer', 'Scope', 'Usage', 'Validity', 'Status', '']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold tracking-wide">{row.code}</p>
                    <p className="text-sm text-ink-muted">{row.name}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p className="font-medium">{discountLabel(row)}</p>
                    <p className="text-xs text-ink-muted">
                      {row.min_amount != null ? `Min ${money(row.min_amount, row.currency)}` : 'No minimum'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">{appliesLabel(row.applies_to)}</td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>
                      {row.times_redeemed}
                      {row.max_redemptions != null ? ` / ${row.max_redemptions}` : ' used'}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {row.remaining_redemptions != null
                        ? `${row.remaining_redemptions} left`
                        : 'Unlimited'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>{row.starts_at ? when(row.starts_at) : 'Immediate'}</p>
                    <p className="text-xs text-ink-muted">
                      {row.ends_at ? `Until ${when(row.ends_at)}` : 'No end date'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge tone={couponTone(row.status)}>{statusLabel(row.status)}</Badge>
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
        title={editing ? `Edit · ${editing.code}` : 'New coupon'}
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
              placeholder="SUMMER10"
            />
          </Field>
          <Field label="Name" required error={fieldErrors.name}>
            <Input
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value })
                setFieldErrors((f) => ({ ...f, name: '' }))
              }}
              placeholder="Summer service offer"
            />
          </Field>
          <div className="md:col-span-2">
            <Field label="Description" error={fieldErrors.description}>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Shown to staff when applying the code"
              />
            </Field>
          </div>
          <Field label="Discount type" error={fieldErrors.discount_type}>
            <Select
              value={form.discount_type}
              onChange={(e) =>
                setForm({ ...form, discount_type: e.target.value as 'percent' | 'fixed' })
              }
            >
              <option value="percent">Percent (%)</option>
              <option value="fixed">Fixed amount</option>
            </Select>
          </Field>
          <Field label="Discount value" required error={fieldErrors.discount_value}>
            <Input
              type="number"
              min={0.01}
              step="0.01"
              value={form.discount_value}
              onChange={(e) => {
                setForm({ ...form, discount_value: e.target.value })
                setFieldErrors((f) => ({ ...f, discount_value: '' }))
              }}
            />
          </Field>
          <Field label="Currency" error={fieldErrors.currency_code}>
            <Select
              value={form.currency_code}
              onChange={(e) => setForm({ ...form, currency_code: e.target.value })}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Applies to" error={fieldErrors.applies_to}>
            <Select value={form.applies_to} onChange={(e) => setForm({ ...form, applies_to: e.target.value })}>
              {APPLIES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Max redemptions" error={fieldErrors.max_redemptions}>
            <Input
              type="number"
              min={1}
              value={form.max_redemptions}
              onChange={(e) => setForm({ ...form, max_redemptions: e.target.value })}
              placeholder="Unlimited"
            />
          </Field>
          <Field label="Minimum bill amount" error={fieldErrors.min_amount}>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.min_amount}
              onChange={(e) => setForm({ ...form, min_amount: e.target.value })}
              placeholder="Optional"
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
          <div className="md:col-span-2 flex items-center gap-2 rounded-xl border border-line bg-surface/60 px-3 py-2.5">
            <input
              id="coupon_active"
              type="checkbox"
              className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            <label htmlFor="coupon_active" className="text-sm text-ink">
              Active (can be redeemed when within validity window)
            </label>
          </div>
          <div className="md:col-span-2">
            <Field label="Notes" error={fieldErrors.notes}>
              <TextArea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Internal campaign notes…"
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
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create coupon'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing ? viewing.code : 'Coupon'}>
        {viewing ? (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={couponTone(viewing.status)}>{statusLabel(viewing.status)}</Badge>
              <span className="font-medium">{discountLabel(viewing)}</span>
            </div>
            <p className="font-display text-lg font-semibold text-ink">{viewing.name}</p>
            {viewing.description ? <p className="text-ink-muted">{viewing.description}</p> : null}
            <dl className="grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-muted">Applies to</dt>
                <dd>{appliesLabel(viewing.applies_to)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-muted">Usage</dt>
                <dd>
                  {viewing.times_redeemed}
                  {viewing.max_redemptions != null ? ` / ${viewing.max_redemptions}` : ' (unlimited)'}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-muted">Minimum</dt>
                <dd>
                  {viewing.min_amount != null ? money(viewing.min_amount, viewing.currency) : 'None'}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-muted">Validity</dt>
                <dd>
                  {viewing.starts_at ? when(viewing.starts_at) : 'Immediate'}
                  {viewing.ends_at ? ` → ${when(viewing.ends_at)}` : ''}
                </dd>
              </div>
            </dl>
            {viewing.notes ? (
              <p className="rounded-xl border border-line bg-surface/50 px-3 py-2 text-ink-muted">{viewing.notes}</p>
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

      <Modal
        open={previewOpen}
        title="Preview discount"
        onClose={() => {
          setPreviewOpen(false)
          setPreviewResult(null)
        }}
      >
        <form className="space-y-3" onSubmit={runPreview} noValidate>
          <p className="text-sm text-ink-muted">
            Check how a coupon applies to a sample bill amount before using it on an invoice.
          </p>
          <Field label="Coupon code" error={previewErrors.code}>
            <Input
              value={previewCode}
              onChange={(e) => setPreviewCode(e.target.value.toUpperCase())}
              placeholder="SUMMER10"
            />
          </Field>
          <Field label="Bill amount" error={previewErrors.amount}>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={previewAmount}
              onChange={(e) => setPreviewAmount(e.target.value)}
            />
          </Field>
          <Field label="Charge type">
            <Select value={previewApplies} onChange={(e) => setPreviewApplies(e.target.value)}>
              {APPLIES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
          {previewResult ? (
            <div
              className={`rounded-xl border px-3 py-2.5 text-sm ${
                previewResult.eligible
                  ? 'border-emerald-200 bg-emerald-50 text-ok'
                  : 'border-amber-200 bg-amber-50 text-warn'
              }`}
            >
              {previewResult.eligible ? (
                <>
                  <p className="font-semibold">Eligible — {discountLabel(previewResult.coupon)}</p>
                  <p className="mt-1">
                    Discount {money(previewResult.discount, previewResult.coupon.currency)} · Payable{' '}
                    {money(previewResult.amount_after, previewResult.coupon.currency)}
                  </p>
                </>
              ) : (
                <p className="font-semibold">{previewResult.reason || 'Not eligible'}</p>
              )}
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setPreviewOpen(false)}>
              Close
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Checking…' : 'Preview'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={pendingToggle?.is_active ? 'Deactivate coupon?' : 'Activate coupon?'}
        message={
          pendingToggle?.is_active
            ? `${pendingToggle.code} will stop accepting new redemptions until reactivated.`
            : `${pendingToggle?.code || ''} will become available when within its validity window.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        busy={busy}
        onClose={() => setPendingToggle(null)}
        onConfirm={() => void confirmToggle()}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete coupon?"
        message={
          (pendingDelete?.times_redeemed ?? 0) > 0
            ? `${pendingDelete?.code || ''} has been redeemed. Deactivate it instead of deleting.`
            : `Permanently remove ${pendingDelete?.code || ''}?`
        }
        confirmLabel={(pendingDelete?.times_redeemed ?? 0) > 0 ? 'Understood' : 'Delete'}
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if ((pendingDelete?.times_redeemed ?? 0) > 0) {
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
