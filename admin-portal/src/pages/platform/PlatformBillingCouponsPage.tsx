import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import type { PageMeta } from '../../api/types'
import { useApi } from '../../api/useApi'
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
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import {
  collectErrors,
  hasErrors,
  mapApiFieldErrors,
  positiveNumber,
  required,
  type FieldErrors,
} from '../../lib/form'
import { money, statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE } from '../../lib/pagination'

type PlanOption = { uuid: string; code: string; name: string }

type CouponRow = {
  uuid: string
  code: string
  name: string
  description?: string | null
  discount_type: 'percent' | 'fixed' | string
  discount_value: number
  currency: string
  max_redemptions?: number | null
  times_redeemed: number
  remaining_redemptions?: number | null
  min_amount?: number | null
  plan_codes: string[]
  applies_to_all_plans: boolean
  is_active: boolean
  status: string
  is_redeemable: boolean
  starts_at?: string | null
  ends_at?: string | null
  notes?: string | null
  created_at?: string | null
}

type CouponsPayload = {
  summary: {
    total: number
    active: number
    scheduled: number
    expired: number
    exhausted: number
    inactive: number
    redemptions: number
  }
  plans: PlanOption[]
  coupons: CouponRow[]
  generated_at?: string
}

type PreviewResult = {
  eligible: boolean
  reason?: string | null
  discount: number
  amount_after: number
  coupon: CouponRow
}

const STATUSES = ['active', 'scheduled', 'expired', 'exhausted', 'inactive'] as const
const CURRENCIES = ['INR', 'USD', 'AED', 'EUR', 'GBP']

const emptyForm = {
  code: '',
  name: '',
  description: '',
  discount_type: 'percent' as 'percent' | 'fixed',
  discount_value: '',
  currency_code: 'INR',
  max_redemptions: '',
  min_amount: '',
  plan_codes: [] as string[],
  is_active: true,
  starts_at: '',
  ends_at: '',
  notes: '',
}

function couponTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'active') return 'ok'
  if (status === 'scheduled') return 'brand'
  if (status === 'expired' || status === 'exhausted') return 'danger'
  if (status === 'inactive') return 'neutral'
  return 'warn'
}

function discountLabel(row: CouponRow) {
  if (row.discount_type === 'percent') return `${row.discount_value}% off`
  return `${money(row.discount_value, row.currency)} off`
}

function toLocalInput(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function PlatformBillingCouponsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<CouponsPayload['summary'] | null>(null)
  const [plans, setPlans] = useState<PlanOption[]>([])
  const [rows, setRows] = useState<CouponRow[]>([])
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CouponRow | null>(null)
  const [form, setForm] = useState(emptyForm)

  const [viewing, setViewing] = useState<CouponRow | null>(null)
  const [pendingToggle, setPendingToggle] = useState<CouponRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<CouponRow | null>(null)

  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewForm, setPreviewForm] = useState({ code: '', amount: '4999', plan_code: '' })
  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null)
  const [previewErrors, setPreviewErrors] = useState<FieldErrors>({})

  const load = useCallback(
    async (pageNum = page, search = q) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<CouponsPayload>('/platform/billing/coupons', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(typeFilter ? { discount_type: typeFilter } : {}),
          ...(search.trim() ? { q: search.trim() } : {}),
        })
        setSummary(res.data.summary)
        setPlans(res.data.plans || [])
        setRows(Array.isArray(res.data.coupons) ? res.data.coupons : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setGeneratedAt(res.data.generated_at || null)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load coupons')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, typeFilter, q],
  )

  useEffect(() => {
    void load(page, q)
  }, [page, statusFilter, typeFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, typeFilter])

  useEffect(() => {
    const t = window.setTimeout(() => {
      setPage(1)
      void load(1, q)
    }, 350)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const subtitle = useMemo(
    () =>
      'Create and manage SaaS subscription discount codes — percent or fixed offers, plan targeting, redemption limits, and validity windows.',
    [],
  )

  function openCreate() {
    setEditing(null)
    setForm({ ...emptyForm })
    setFieldErrors({})
    setModalOpen(true)
  }

  function openEdit(row: CouponRow) {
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
      plan_codes: [...(row.plan_codes || [])],
      is_active: row.is_active,
      starts_at: toLocalInput(row.starts_at),
      ends_at: toLocalInput(row.ends_at),
      notes: row.notes || '',
    })
    setFieldErrors({})
    setModalOpen(true)
  }

  function togglePlan(code: string) {
    setForm((f) => {
      const has = f.plan_codes.includes(code)
      return {
        ...f,
        plan_codes: has ? f.plan_codes.filter((c) => c !== code) : [...f.plan_codes, code],
      }
    })
  }

  function validateForm() {
    return collectErrors({
      code: [
        required(form.code, 'Code'),
        !/^[A-Za-z0-9_-]+$/.test(form.code.trim()) ? 'Use letters, numbers, hyphens, or underscores only.' : null,
      ],
      name: [required(form.name, 'Name')],
      discount_value: [
        required(form.discount_value, 'Discount'),
        positiveNumber(form.discount_value, 'Discount'),
        form.discount_type === 'percent' && Number(form.discount_value) > 100
          ? 'Percent cannot exceed 100.'
          : null,
      ],
    })
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault()
    const errs = validateForm()
    setFieldErrors(errs)
    if (hasErrors(errs)) return

    const body = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      currency_code: form.currency_code,
      max_redemptions: form.max_redemptions ? Number(form.max_redemptions) : null,
      min_amount: form.min_amount ? Number(form.min_amount) : null,
      plan_codes: form.plan_codes,
      is_active: form.is_active,
      starts_at: form.starts_at || null,
      ends_at: form.ends_at || null,
      notes: form.notes.trim() || null,
    }

    setBusy(true)
    try {
      if (editing) {
        await api.put(`/platform/billing/coupons/${editing.uuid}`, body)
        setSuccess(`Coupon ${body.code} updated.`)
      } else {
        await api.post('/platform/billing/coupons', body)
        setSuccess(`Coupon ${body.code} created.`)
      }
      setModalOpen(false)
      await load(editing ? page : 1, q)
      if (!editing) setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err))
        setError(err.message)
      } else {
        setError('Failed to save coupon')
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmToggle() {
    if (!pendingToggle) return
    setBusy(true)
    try {
      const updated = await api.post<CouponRow>(`/platform/billing/coupons/${pendingToggle.uuid}/toggle`, {})
      setSuccess(
        updated.is_active ? `${updated.code} activated.` : `${updated.code} deactivated.`,
      )
      setPendingToggle(null)
      if (viewing?.uuid === pendingToggle.uuid) setViewing(updated)
      await load(page, q)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Toggle failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setBusy(true)
    try {
      await api.del(`/platform/billing/coupons/${pendingDelete.uuid}`)
      setSuccess(`${pendingDelete.code} deleted.`)
      setPendingDelete(null)
      if (viewing?.uuid === pendingDelete.uuid) setViewing(null)
      await load(1, q)
      setPage(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  async function runPreview(e: FormEvent) {
    e.preventDefault()
    const errs = collectErrors({
      code: [required(previewForm.code, 'Code')],
      amount: [required(previewForm.amount, 'Amount'), positiveNumber(previewForm.amount, 'Amount')],
    })
    setPreviewErrors(errs)
    if (hasErrors(errs)) return

    setBusy(true)
    try {
      const result = await api.post<PreviewResult>('/platform/billing/coupons/preview', {
        code: previewForm.code.trim(),
        amount: Number(previewForm.amount),
        plan_code: previewForm.plan_code || undefined,
      })
      setPreviewResult(result)
      setError(null)
    } catch (err) {
      setPreviewResult(null)
      if (err instanceof ApiError) {
        setPreviewErrors(mapApiFieldErrors(err))
        setError(err.message)
      } else {
        setError('Preview failed')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Billing</p>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Coupons
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/billing/invoices"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Invoices
            </Link>
            <Link
              to="/platform/plans"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Plans
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page, q)}>
              Refresh
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setPreviewForm({ code: rows[0]?.code || '', amount: '4999', plan_code: '' })
                setPreviewResult(null)
                setPreviewErrors({})
                setPreviewOpen(true)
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

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active codes" value={String(summary?.active ?? 0)} hint="Redeemable now" tone="ok" />
        <StatCard label="Scheduled" value={String(summary?.scheduled ?? 0)} hint="Starts in the future" tone="brand" />
        <StatCard
          label="Expired / exhausted"
          value={String((summary?.expired ?? 0) + (summary?.exhausted ?? 0))}
          hint="No longer redeemable"
          tone="danger"
        />
        <StatCard label="Total redemptions" value={String(summary?.redemptions ?? 0)} hint={`${summary?.total ?? 0} coupons`} />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Coupon catalog</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} coupon${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-52"
            placeholder="Search code or name…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select className="w-full sm:w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </Select>
          <Select className="w-full sm:w-36" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All types</option>
            <option value="percent">Percent</option>
            <option value="fixed">Fixed amount</option>
          </Select>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No coupons yet</p>
            <p className="mt-1 text-sm text-ink-muted">Create a discount code for SaaS subscription billing.</p>
            <div className="mt-4">
              <Button type="button" onClick={openCreate}>
                New coupon
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Table headers={['Code', 'Offer', 'Plans', 'Redemptions', 'Validity', 'Status', 'Actions']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3">
                    <p className="font-mono text-sm font-semibold tracking-wide text-ink">{row.code}</p>
                    <p className="text-sm text-ink-muted">{row.name}</p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-semibold">{discountLabel(row)}</p>
                    {row.min_amount != null ? (
                      <p className="text-xs text-ink-muted">Min {money(row.min_amount, row.currency)}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-sm">
                    {row.applies_to_all_plans ? (
                      <span className="text-ink-muted">All plans</span>
                    ) : (
                      <span className="font-mono text-xs">{row.plan_codes.join(', ')}</span>
                    )}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-sm">
                    {row.times_redeemed}
                    {row.max_redemptions != null ? ` / ${row.max_redemptions}` : ' · unlimited'}
                  </td>
                  <td className="px-3 py-3 text-xs text-ink-muted">
                    <p>{row.starts_at ? `From ${when(row.starts_at)}` : 'No start date'}</p>
                    <p>{row.ends_at ? `Until ${when(row.ends_at)}` : 'No end date'}</p>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={couponTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => setViewing(row)}
                      >
                        View
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => openEdit(row)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => setPendingToggle(row)}
                      >
                        {row.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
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
              disabled={loading}
            />
          </>
        )}
      </Panel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.code}` : 'New coupon'}
        wide
      >
        <form className="space-y-4" onSubmit={submitForm}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" error={fieldErrors.code}>
              <Input
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="WELCOME20"
                className="font-mono uppercase"
              />
            </Field>
            <Field label="Name" error={fieldErrors.name}>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Welcome discount"
              />
            </Field>
          </div>
          <Field label="Description" error={fieldErrors.description}>
            <Input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Shown internally for operators"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Type" error={fieldErrors.discount_type}>
              <Select
                value={form.discount_type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, discount_type: e.target.value as 'percent' | 'fixed' }))
                }
              >
                <option value="percent">Percent off</option>
                <option value="fixed">Fixed amount</option>
              </Select>
            </Field>
            <Field label="Discount value" error={fieldErrors.discount_value}>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={form.discount_value}
                onChange={(e) => setForm((f) => ({ ...f, discount_value: e.target.value }))}
              />
            </Field>
            <Field label="Currency" error={fieldErrors.currency_code}>
              <Select
                value={form.currency_code}
                onChange={(e) => setForm((f) => ({ ...f, currency_code: e.target.value }))}
                disabled={form.discount_type === 'percent'}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Max redemptions" error={fieldErrors.max_redemptions}>
              <Input
                type="number"
                min="1"
                value={form.max_redemptions}
                onChange={(e) => setForm((f) => ({ ...f, max_redemptions: e.target.value }))}
                placeholder="Unlimited"
              />
            </Field>
            <Field label="Minimum amount" error={fieldErrors.min_amount}>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.min_amount}
                onChange={(e) => setForm((f) => ({ ...f, min_amount: e.target.value }))}
                placeholder="No minimum"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Starts at" error={fieldErrors.starts_at}>
              <Input
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => setForm((f) => ({ ...f, starts_at: e.target.value }))}
              />
            </Field>
            <Field label="Ends at" error={fieldErrors.ends_at}>
              <Input
                type="datetime-local"
                value={form.ends_at}
                onChange={(e) => setForm((f) => ({ ...f, ends_at: e.target.value }))}
              />
            </Field>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-ink">Applies to plans</p>
            <p className="mb-2 text-xs text-ink-muted">Leave all unchecked to apply to every plan.</p>
            <div className="flex flex-wrap gap-2">
              {plans.map((p) => {
                const on = form.plan_codes.includes(p.code)
                return (
                  <button
                    key={p.uuid}
                    type="button"
                    onClick={() => togglePlan(p.code)}
                    className={`rounded-xl border px-3 py-1.5 text-sm font-semibold transition ${
                      on
                        ? 'border-brand bg-brand/10 text-brand'
                        : 'border-line bg-white text-ink hover:bg-surface'
                    }`}
                  >
                    {p.name}
                  </button>
                )
              })}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              className="rounded border-line"
            />
            Active (eligible when within validity and redemption limits)
          </label>
          <Field label="Notes" error={fieldErrors.notes}>
            <Input
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Internal note"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {editing ? 'Save changes' : 'Create coupon'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing ? viewing.code : 'Coupon'}>
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={couponTone(viewing.status)}>{statusLabel(viewing.status)}</Badge>
              <span className="text-sm text-ink-muted">{viewing.name}</span>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Offer</dt>
                <dd className="mt-0.5 font-semibold">{discountLabel(viewing)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Redemptions</dt>
                <dd className="mt-0.5 tabular-nums">
                  {viewing.times_redeemed}
                  {viewing.max_redemptions != null ? ` / ${viewing.max_redemptions}` : ' · unlimited'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Plans</dt>
                <dd className="mt-0.5">
                  {viewing.applies_to_all_plans ? 'All plans' : viewing.plan_codes.join(', ')}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Validity</dt>
                <dd className="mt-0.5 text-ink-muted">
                  {viewing.starts_at ? when(viewing.starts_at) : '—'} → {viewing.ends_at ? when(viewing.ends_at) : '—'}
                </dd>
              </div>
            </dl>
            {viewing.description ? <p className="text-sm text-ink-muted">{viewing.description}</p> : null}
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Button type="button" variant="ghost" onClick={() => openEdit(viewing)}>
                Edit
              </Button>
              <Button type="button" variant="ghost" onClick={() => setPendingToggle(viewing)}>
                {viewing.is_active ? 'Deactivate' : 'Activate'}
              </Button>
              <Button type="button" onClick={() => setViewing(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Preview discount">
        <form className="space-y-4" onSubmit={runPreview}>
          <p className="text-sm text-ink-muted">
            Check how a coupon applies to a sample subscription amount before issuing an invoice.
          </p>
          <Field label="Coupon code" error={previewErrors.code}>
            <Input
              className="font-mono uppercase"
              value={previewForm.code}
              onChange={(e) => setPreviewForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount" error={previewErrors.amount}>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={previewForm.amount}
                onChange={(e) => setPreviewForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </Field>
            <Field label="Plan" error={previewErrors.plan_code}>
              <Select
                value={previewForm.plan_code}
                onChange={(e) => setPreviewForm((f) => ({ ...f, plan_code: e.target.value }))}
              >
                <option value="">Any / unspecified</option>
                {plans.map((p) => (
                  <option key={p.uuid} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {previewResult ? (
            <div
              className={`rounded-xl border px-4 py-3 text-sm ${
                previewResult.eligible ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'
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
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setPreviewOpen(false)}>
              Close
            </Button>
            <Button type="submit" disabled={busy}>
              Calculate
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={pendingToggle?.is_active ? 'Deactivate coupon?' : 'Activate coupon?'}
        message={
          pendingToggle?.is_active
            ? `Deactivate “${pendingToggle?.code || ''}”? It will stop being redeemable immediately.`
            : `Activate “${pendingToggle?.code || ''}”? It becomes redeemable when within validity and limits.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        busy={busy}
        onConfirm={() => void confirmToggle()}
        onClose={() => setPendingToggle(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete coupon?"
        message={`Permanently remove “${pendingDelete?.code || ''}”. This cannot be undone from the UI.`}
        confirmLabel="Delete"
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  )
}

function StatCard({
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
