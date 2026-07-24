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
  required,
  type FieldErrors,
} from '../../lib/form'
import { money, statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE } from '../../lib/pagination'

type PlanOption = { uuid: string; code: string; name: string }

type TaxRow = {
  uuid: string
  code: string
  name: string
  description?: string | null
  tax_type: string
  rate_percent: number
  is_inclusive: boolean
  currency: string
  country_code?: string | null
  region?: string | null
  plan_codes: string[]
  applies_to_all_plans: boolean
  is_default: boolean
  is_active: boolean
  status: string
  notes?: string | null
  created_at?: string | null
}

type TaxesPayload = {
  summary: {
    total: number
    active: number
    inactive: number
    defaults: number
    avg_rate: number
  }
  tax_types: string[]
  plans: PlanOption[]
  taxes: TaxRow[]
  generated_at?: string
}

type CalcResult = {
  eligible: boolean
  reason?: string | null
  input_amount: number
  tax: number
  net: number
  gross: number
  tax_rate: TaxRow
}

const CURRENCIES = ['INR', 'USD', 'AED', 'EUR', 'GBP']

const emptyForm = {
  code: '',
  name: '',
  description: '',
  tax_type: 'gst',
  rate_percent: '',
  is_inclusive: false,
  currency_code: 'INR',
  country_code: '',
  region: '',
  plan_codes: [] as string[],
  is_default: false,
  is_active: true,
  notes: '',
}

function taxTone(row: TaxRow): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (!row.is_active) return 'neutral'
  if (row.is_default) return 'brand'
  return 'ok'
}

function rateLabel(row: TaxRow) {
  const n = Number(row.rate_percent)
  const s = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '')
  return `${s}% ${row.is_inclusive ? 'incl.' : 'excl.'}`
}

export function PlatformBillingTaxesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<TaxesPayload['summary'] | null>(null)
  const [taxTypes, setTaxTypes] = useState<string[]>([])
  const [plans, setPlans] = useState<PlanOption[]>([])
  const [rows, setRows] = useState<TaxRow[]>([])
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
  const [editing, setEditing] = useState<TaxRow | null>(null)
  const [form, setForm] = useState(emptyForm)

  const [viewing, setViewing] = useState<TaxRow | null>(null)
  const [pendingToggle, setPendingToggle] = useState<TaxRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<TaxRow | null>(null)
  const [pendingDefault, setPendingDefault] = useState<TaxRow | null>(null)

  const [calcOpen, setCalcOpen] = useState(false)
  const [calcForm, setCalcForm] = useState({ code: '', amount: '4999', plan_code: '' })
  const [calcResult, setCalcResult] = useState<CalcResult | null>(null)
  const [calcErrors, setCalcErrors] = useState<FieldErrors>({})

  const load = useCallback(
    async (pageNum = page, search = q) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<TaxesPayload>('/platform/billing/taxes', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(typeFilter ? { tax_type: typeFilter } : {}),
          ...(search.trim() ? { q: search.trim() } : {}),
        })
        setSummary(res.data.summary)
        setTaxTypes(res.data.tax_types || [])
        setPlans(res.data.plans || [])
        setRows(Array.isArray(res.data.taxes) ? res.data.taxes : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setGeneratedAt(res.data.generated_at || null)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load tax rates')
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
      'Configure SaaS subscription tax rates for platform billing — GST, VAT, and sales tax rules with jurisdictions, defaults, and inclusive/exclusive calculation.',
    [],
  )

  function openCreate() {
    setEditing(null)
    setForm({ ...emptyForm })
    setFieldErrors({})
    setModalOpen(true)
  }

  function openEdit(row: TaxRow) {
    setEditing(row)
    setForm({
      code: row.code,
      name: row.name,
      description: row.description || '',
      tax_type: row.tax_type || 'gst',
      rate_percent: String(row.rate_percent),
      is_inclusive: row.is_inclusive,
      currency_code: row.currency || 'INR',
      country_code: row.country_code || '',
      region: row.region || '',
      plan_codes: [...(row.plan_codes || [])],
      is_default: row.is_default,
      is_active: row.is_active,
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
    const rate = Number(form.rate_percent)
    return collectErrors({
      code: [
        required(form.code, 'Code'),
        !/^[A-Za-z0-9_-]+$/.test(form.code.trim()) ? 'Use letters, numbers, hyphens, or underscores only.' : null,
      ],
      name: [required(form.name, 'Name')],
      rate_percent: [
        required(form.rate_percent, 'Rate'),
        form.rate_percent !== '' && (Number.isNaN(rate) || rate < 0) ? 'Rate must be 0 or greater.' : null,
        rate > 100 ? 'Rate cannot exceed 100%.' : null,
      ],
      country_code: [
        form.country_code && form.country_code.length !== 2 ? 'Use a 2-letter country code.' : null,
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
      tax_type: form.tax_type,
      rate_percent: Number(form.rate_percent),
      is_inclusive: form.is_inclusive,
      currency_code: form.currency_code,
      country_code: form.country_code.trim().toUpperCase() || null,
      region: form.region.trim() || null,
      plan_codes: form.plan_codes,
      is_default: form.is_default,
      is_active: form.is_active,
      notes: form.notes.trim() || null,
    }

    setBusy(true)
    try {
      if (editing) {
        await api.put(`/platform/billing/taxes/${editing.uuid}`, body)
        setSuccess(`Tax rate ${body.code} updated.`)
      } else {
        await api.post('/platform/billing/taxes', body)
        setSuccess(`Tax rate ${body.code} created.`)
      }
      setModalOpen(false)
      await load(editing ? page : 1, q)
      if (!editing) setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err))
        setError(err.message)
      } else {
        setError('Failed to save tax rate')
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmToggle() {
    if (!pendingToggle) return
    setBusy(true)
    try {
      const updated = await api.post<TaxRow>(`/platform/billing/taxes/${pendingToggle.uuid}/toggle`, {})
      setSuccess(updated.is_active ? `${updated.code} activated.` : `${updated.code} deactivated.`)
      setPendingToggle(null)
      if (viewing?.uuid === pendingToggle.uuid) setViewing(updated)
      await load(page, q)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Toggle failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDefault() {
    if (!pendingDefault) return
    setBusy(true)
    try {
      const updated = await api.post<TaxRow>(`/platform/billing/taxes/${pendingDefault.uuid}/set-default`, {})
      setSuccess(`${updated.code} set as default tax rate.`)
      setPendingDefault(null)
      if (viewing?.uuid === pendingDefault.uuid) setViewing(updated)
      await load(page, q)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Set default failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setBusy(true)
    try {
      await api.del(`/platform/billing/taxes/${pendingDelete.uuid}`)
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

  async function runCalc(e: FormEvent) {
    e.preventDefault()
    const errs = collectErrors({
      code: [required(calcForm.code, 'Code')],
      amount: [
        required(calcForm.amount, 'Amount'),
        calcForm.amount !== '' && Number(calcForm.amount) < 0 ? 'Amount must be 0 or greater.' : null,
      ],
    })
    setCalcErrors(errs)
    if (hasErrors(errs)) return

    setBusy(true)
    try {
      const result = await api.post<CalcResult>('/platform/billing/taxes/calculate', {
        code: calcForm.code.trim(),
        amount: Number(calcForm.amount),
        plan_code: calcForm.plan_code || undefined,
      })
      setCalcResult(result)
      setError(null)
    } catch (err) {
      setCalcResult(null)
      if (err instanceof ApiError) {
        setCalcErrors(mapApiFieldErrors(err))
        setError(err.message)
      } else {
        setError('Calculation failed')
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
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">Taxes</h1>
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
              to="/platform/billing/coupons"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Coupons
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page, q)}>
              Refresh
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                const def = rows.find((r) => r.is_default && r.is_active) || rows.find((r) => r.is_active) || rows[0]
                setCalcForm({ code: def?.code || '', amount: '4999', plan_code: '' })
                setCalcResult(null)
                setCalcErrors({})
                setCalcOpen(true)
              }}
            >
              Calculate tax
            </Button>
            <Button type="button" onClick={openCreate}>
              New tax rate
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active rates" value={String(summary?.active ?? 0)} hint="Available for billing" tone="ok" />
        <StatCard
          label="Default rate"
          value={String(summary?.defaults ?? 0)}
          hint="Used when no override applies"
          tone="brand"
        />
        <StatCard
          label="Avg active rate"
          value={`${summary?.avg_rate ?? 0}%`}
          hint="Across active tax rates"
        />
        <StatCard
          label="Inactive"
          value={String(summary?.inactive ?? 0)}
          hint={`${summary?.total ?? 0} total configured`}
          tone="danger"
        />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Tax rate catalog</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} rate${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-52"
            placeholder="Search code, name, region…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select className="w-full sm:w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <Select className="w-full sm:w-36" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All types</option>
            {(taxTypes.length ? taxTypes : ['gst', 'vat', 'sales', 'other']).map((t) => (
              <option key={t} value={t}>
                {t.toUpperCase()}
              </option>
            ))}
          </Select>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No tax rates yet</p>
            <p className="mt-1 text-sm text-ink-muted">Add a GST, VAT, or sales tax rate for SaaS subscription billing.</p>
            <div className="mt-4">
              <Button type="button" onClick={openCreate}>
                New tax rate
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Table headers={['Code', 'Rate', 'Jurisdiction', 'Plans', 'Flags', 'Status', 'Actions']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3">
                    <p className="font-mono text-sm font-semibold tracking-wide text-ink">{row.code}</p>
                    <p className="text-sm text-ink-muted">{row.name}</p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-semibold">{rateLabel(row)}</p>
                    <p className="text-xs uppercase text-ink-muted">{row.tax_type}</p>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p>
                      {row.country_code || '—'}
                      {row.region ? ` · ${row.region}` : ''}
                    </p>
                    <p className="text-xs text-ink-muted">{row.currency}</p>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    {row.applies_to_all_plans ? (
                      <span className="text-ink-muted">All plans</span>
                    ) : (
                      <span className="font-mono text-xs">{row.plan_codes.join(', ')}</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {row.is_default ? <Badge tone="brand">Default</Badge> : null}
                      {row.is_inclusive ? <Badge tone="neutral">Inclusive</Badge> : <Badge tone="neutral">Exclusive</Badge>}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={taxTone(row)}>{statusLabel(row.status)}</Badge>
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
                      {!row.is_default && row.is_active ? (
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => setPendingDefault(row)}
                        >
                          Set default
                        </Button>
                      ) : null}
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
        title={editing ? `Edit ${editing.code}` : 'New tax rate'}
        wide
      >
        <form className="space-y-4" onSubmit={submitForm}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" error={fieldErrors.code}>
              <Input
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="IN-GST-18"
                className="font-mono uppercase"
              />
            </Field>
            <Field label="Name" error={fieldErrors.name}>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="India GST 18%"
              />
            </Field>
          </div>
          <Field label="Description" error={fieldErrors.description}>
            <Input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Internal description for operators"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Type" error={fieldErrors.tax_type}>
              <Select value={form.tax_type} onChange={(e) => setForm((f) => ({ ...f, tax_type: e.target.value }))}>
                {(taxTypes.length ? taxTypes : ['gst', 'vat', 'sales', 'other']).map((t) => (
                  <option key={t} value={t}>
                    {t.toUpperCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Rate %" error={fieldErrors.rate_percent}>
              <Input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.rate_percent}
                onChange={(e) => setForm((f) => ({ ...f, rate_percent: e.target.value }))}
              />
            </Field>
            <Field label="Currency" error={fieldErrors.currency_code}>
              <Select
                value={form.currency_code}
                onChange={(e) => setForm((f) => ({ ...f, currency_code: e.target.value }))}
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
            <Field label="Country code" error={fieldErrors.country_code}>
              <Input
                value={form.country_code}
                onChange={(e) => setForm((f) => ({ ...f, country_code: e.target.value.toUpperCase() }))}
                placeholder="IN"
                maxLength={2}
                className="font-mono uppercase"
              />
            </Field>
            <Field label="Region / jurisdiction" error={fieldErrors.region}>
              <Input
                value={form.region}
                onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                placeholder="India"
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
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.is_inclusive}
                onChange={(e) => setForm((f) => ({ ...f, is_inclusive: e.target.checked }))}
                className="rounded border-line"
              />
              Tax-inclusive pricing (amount already includes tax)
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.is_default}
                onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
                className="rounded border-line"
              />
              Set as default platform tax rate
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                className="rounded border-line"
              />
              Active
            </label>
          </div>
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
              {editing ? 'Save changes' : 'Create tax rate'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing ? viewing.code : 'Tax rate'}>
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={taxTone(viewing)}>{statusLabel(viewing.status)}</Badge>
              {viewing.is_default ? <Badge tone="brand">Default</Badge> : null}
              <span className="text-sm text-ink-muted">{viewing.name}</span>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Rate</dt>
                <dd className="mt-0.5 font-semibold">{rateLabel(viewing)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Type</dt>
                <dd className="mt-0.5 uppercase">{viewing.tax_type}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Jurisdiction</dt>
                <dd className="mt-0.5">
                  {viewing.country_code || '—'}
                  {viewing.region ? ` · ${viewing.region}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Plans</dt>
                <dd className="mt-0.5">
                  {viewing.applies_to_all_plans ? 'All plans' : viewing.plan_codes.join(', ')}
                </dd>
              </div>
            </dl>
            {viewing.description ? <p className="text-sm text-ink-muted">{viewing.description}</p> : null}
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Button type="button" variant="ghost" onClick={() => openEdit(viewing)}>
                Edit
              </Button>
              <Button type="button" onClick={() => setViewing(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={calcOpen} onClose={() => setCalcOpen(false)} title="Calculate tax">
        <form className="space-y-4" onSubmit={runCalc}>
          <p className="text-sm text-ink-muted">
            Estimate tax on a sample subscription amount using inclusive or exclusive rules.
          </p>
          <Field label="Tax code" error={calcErrors.code}>
            <Input
              className="font-mono uppercase"
              value={calcForm.code}
              onChange={(e) => setCalcForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount" error={calcErrors.amount}>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={calcForm.amount}
                onChange={(e) => setCalcForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </Field>
            <Field label="Plan" error={calcErrors.plan_code}>
              <Select
                value={calcForm.plan_code}
                onChange={(e) => setCalcForm((f) => ({ ...f, plan_code: e.target.value }))}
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
          {calcResult ? (
            <div
              className={`rounded-xl border px-4 py-3 text-sm ${
                calcResult.eligible
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {calcResult.eligible ? (
                <>
                  <p className="font-semibold">
                    {calcResult.tax_rate.code} · {rateLabel(calcResult.tax_rate)}
                  </p>
                  <p className="mt-1">
                    Net {money(calcResult.net, calcResult.tax_rate.currency)} · Tax{' '}
                    {money(calcResult.tax, calcResult.tax_rate.currency)} · Gross{' '}
                    {money(calcResult.gross, calcResult.tax_rate.currency)}
                  </p>
                </>
              ) : (
                <p className="font-semibold">{calcResult.reason || 'Not eligible'}</p>
              )}
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCalcOpen(false)}>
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
        title={pendingToggle?.is_active ? 'Deactivate tax rate?' : 'Activate tax rate?'}
        message={
          pendingToggle?.is_active
            ? `Deactivate “${pendingToggle?.code || ''}”? It will no longer apply to new subscription billing.`
            : `Activate “${pendingToggle?.code || ''}” for SaaS subscription billing.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        busy={busy}
        onConfirm={() => void confirmToggle()}
        onClose={() => setPendingToggle(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDefault)}
        title="Set as default?"
        message={`Make “${pendingDefault?.code || ''}” the default platform tax rate? Any previous default will be cleared.`}
        confirmLabel="Set default"
        busy={busy}
        onConfirm={() => void confirmDefault()}
        onClose={() => setPendingDefault(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete tax rate?"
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
