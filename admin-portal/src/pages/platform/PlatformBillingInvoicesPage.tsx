import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import type { PageMeta } from '../../api/types'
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
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import { money, statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE } from '../../lib/pagination'
import { printSubscriptionInvoice } from '../../lib/printSubscriptionInvoice'
import {
  collectErrors,
  hasErrors,
  mapApiFieldErrors,
  required,
  type FieldErrors,
} from '../../lib/form'

type GarageOption = {
  uuid: string
  slug: string
  legal_name: string
  status: string
  currency: string
  plan?: { code: string; name: string; monthly_price: number } | null
}

type InvoiceRow = {
  uuid: string
  invoice_number: string
  status: string
  period_start?: string | null
  period_end?: string | null
  invoice_date?: string | null
  due_date?: string | null
  currency: string
  subtotal: number
  tax_amount: number
  total: number
  amount_paid: number
  amount_due: number
  line_description?: string | null
  billing_name?: string | null
  billing_email?: string | null
  notes?: string | null
  paid_at?: string | null
  voided_at?: string | null
  plan?: { code?: string | null; name?: string | null } | null
  garage?: {
    uuid: string
    slug: string
    legal_name: string
    trade_name?: string | null
    tax_id?: string | null
  } | null
  issuer?: {
    name?: string
    legal_name?: string
    tagline?: string
    support_email?: string
  } | null
}

type InvoicesPayload = {
  scope?: { mode: string; uuid?: string | null; slug?: string | null; legal_name?: string | null }
  summary: {
    total: number
    issued: number
    overdue: number
    paid: number
    void: number
    outstanding: number
    collected: number
    collected_this_month: number
  }
  garages: GarageOption[]
  invoices: InvoiceRow[]
  generated_at?: string
}

const STATUSES = ['issued', 'overdue', 'paid', 'void', 'draft'] as const

function dateOnly(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso.includes('T') ? iso : `${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function invoiceTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'paid') return 'ok'
  if (status === 'issued') return 'brand'
  if (status === 'overdue') return 'danger'
  if (status === 'draft') return 'warn'
  return 'neutral'
}

export function PlatformBillingInvoicesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, setSelectedTenantUuid, tenantQuery } = usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<InvoicesPayload['summary'] | null>(null)
  const [garages, setGarages] = useState<GarageOption[]>([])
  const [rows, setRows] = useState<InvoiceRow[]>([])
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    tenant_uuid: '',
    period_start: '',
    period_end: '',
    due_date: '',
    notes: '',
  })

  const [viewing, setViewing] = useState<InvoiceRow | null>(null)
  const [pendingPaid, setPendingPaid] = useState<InvoiceRow | null>(null)
  const [pendingVoid, setPendingVoid] = useState<InvoiceRow | null>(null)
  const [pendingGenerate, setPendingGenerate] = useState(false)

  const load = useCallback(
    async (pageNum = page, search = q) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<InvoicesPayload>('/platform/billing/invoices', {
          ...tenantQueryRef.current,
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(search.trim() ? { q: search.trim() } : {}),
        })
        const payload = res.data
        setSummary(payload.summary)
        setGarages(payload.garages || [])
        setRows(Array.isArray(payload.invoices) ? payload.invoices : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setGeneratedAt(payload.generated_at || null)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load subscription invoices')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, q],
  )

  useEffect(() => {
    void load(page, q)
  }, [page, selectedTenantUuid, statusFilter])

  useEffect(() => {
    setPage(1)
  }, [selectedTenantUuid, statusFilter])

  useEffect(() => {
    const t = window.setTimeout(() => {
      setPage(1)
      void load(1, q)
    }, 350)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce search only
  }, [q])

  const scoped = Boolean(selectedTenant)
  const currency = selectedTenant?.currency_code || rows[0]?.currency || 'INR'

  const subtitle = useMemo(() => {
    if (scoped && selectedTenant) {
      return `SaaS subscription invoices for ${selectedTenant.legal_name}. Issue, collect, and print monthly plan billing.`
    }
    return 'Issue and track SaaS subscription invoices across garages — outstanding balances, collections, and printable statements.'
  }, [scoped, selectedTenant])

  function openCreate() {
    const start = new Date()
    start.setDate(1)
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0)
    const due = new Date()
    due.setDate(due.getDate() + 15)
    const toInput = (d: Date) => d.toISOString().slice(0, 10)
    setCreateForm({
      tenant_uuid: selectedTenantUuid || garages.find((g) => g.status === 'active')?.uuid || '',
      period_start: toInput(start),
      period_end: toInput(end),
      due_date: toInput(due),
      notes: '',
    })
    setFieldErrors({})
    setCreateOpen(true)
  }

  async function submitCreate(e: FormEvent) {
    e.preventDefault()
    const errs = collectErrors({
      tenant_uuid: [required(createForm.tenant_uuid, 'Garage')],
      period_start: [required(createForm.period_start, 'Period start')],
      period_end: [required(createForm.period_end, 'Period end')],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return

    setBusy(true)
    try {
      await api.post('/platform/billing/invoices', {
        tenant_uuid: createForm.tenant_uuid,
        period_start: createForm.period_start,
        period_end: createForm.period_end,
        due_date: createForm.due_date || undefined,
        notes: createForm.notes || undefined,
        status: 'issued',
      })
      setSuccess('Subscription invoice issued.')
      setCreateOpen(false)
      await load(1)
      setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err))
        setError(err.message)
      } else {
        setError('Failed to create invoice')
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmGenerate() {
    setBusy(true)
    try {
      const result = await api.post<{
        created_count: number
        skipped_count: number
        period_start: string
        period_end: string
      }>('/platform/billing/invoices/generate', {
        ...(selectedTenantUuid ? { tenant_uuid: selectedTenantUuid } : {}),
      })
      setSuccess(
        `Generated ${result.created_count} invoice(s) for ${result.period_start} – ${result.period_end}` +
          (result.skipped_count ? ` (${result.skipped_count} already existed).` : '.'),
      )
      setPendingGenerate(false)
      await load(1)
      setPage(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Generate failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmMarkPaid() {
    if (!pendingPaid) return
    setBusy(true)
    try {
      await api.post(`/platform/billing/invoices/${pendingPaid.uuid}/mark-paid`, {})
      setSuccess(`${pendingPaid.invoice_number} marked as paid.`)
      setPendingPaid(null)
      if (viewing?.uuid === pendingPaid.uuid) setViewing(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Mark paid failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmVoid() {
    if (!pendingVoid) return
    setBusy(true)
    try {
      await api.post(`/platform/billing/invoices/${pendingVoid.uuid}/void`, {})
      setSuccess(`${pendingVoid.invoice_number} voided.`)
      setPendingVoid(null)
      if (viewing?.uuid === pendingVoid.uuid) setViewing(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Void failed')
    } finally {
      setBusy(false)
    }
  }

  async function openPrint(row: InvoiceRow) {
    try {
      const fresh = await api.get<InvoiceRow>(`/platform/billing/invoices/${row.uuid}`)
      printSubscriptionInvoice(fresh)
    } catch {
      printSubscriptionInvoice(row)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Billing</p>
              {scoped ? (
                <Badge tone="brand">{selectedTenant?.slug}</Badge>
              ) : (
                <Badge tone="neutral">All garages</Badge>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Subscription Invoices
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
              to="/platform/revenue"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Revenue
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page)}>
              Refresh
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setPendingGenerate(true)}>
              Generate period
            </Button>
            <Button type="button" onClick={openCreate}>
              Issue invoice
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Outstanding" value={money(summary?.outstanding ?? 0, currency)} hint="Issued + overdue due" tone="warn" />
        <StatCard
          label="Collected this month"
          value={money(summary?.collected_this_month ?? 0, currency)}
          hint="Payments recorded"
          tone="ok"
        />
        <StatCard label="Overdue" value={String(summary?.overdue ?? 0)} hint="Past due date" tone="danger" />
        <StatCard label="Invoices" value={String(summary?.total ?? 0)} hint={`${summary?.paid ?? 0} paid · ${summary?.issued ?? 0} open`} />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Invoice register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} invoice${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-52"
            placeholder="Search number, garage, plan…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select
            className="w-full sm:w-40"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </Select>
          {scoped ? (
            <Button type="button" variant="ghost" onClick={() => setSelectedTenantUuid(null)}>
              Clear garage filter
            </Button>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No subscription invoices yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Issue one manually or generate invoices for the current billing period.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button type="button" onClick={openCreate}>
                Issue invoice
              </Button>
              <Button type="button" variant="ghost" onClick={() => setPendingGenerate(true)}>
                Generate period
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Table headers={['Invoice', 'Garage', 'Plan / period', 'Due', 'Amount', 'Status', 'Actions']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3">
                    <p className="font-semibold tabular-nums text-ink">{row.invoice_number}</p>
                    <p className="text-xs text-ink-muted">{dateOnly(row.invoice_date)}</p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-medium text-ink">{row.garage?.legal_name || row.billing_name || '—'}</p>
                    <p className="text-xs text-ink-muted">{row.garage?.slug}</p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-medium">{row.plan?.name || row.plan?.code || '—'}</p>
                    <p className="text-xs text-ink-muted">
                      {dateOnly(row.period_start)} – {dateOnly(row.period_end)}
                    </p>
                  </td>
                  <td className="px-3 py-3 tabular-nums">{dateOnly(row.due_date)}</td>
                  <td className="px-3 py-3 tabular-nums">
                    <p className="font-semibold">{money(row.total, row.currency)}</p>
                    {row.amount_due > 0 && row.status !== 'paid' ? (
                      <p className="text-xs text-ink-muted">Due {money(row.amount_due, row.currency)}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={invoiceTone(row.status)}>{statusLabel(row.status)}</Badge>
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
                        onClick={() => void openPrint(row)}
                      >
                        Print
                      </Button>
                      {row.status === 'issued' || row.status === 'overdue' ? (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingPaid(row)}
                          >
                            Mark paid
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingVoid(row)}
                          >
                            Void
                          </Button>
                        </>
                      ) : null}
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Issue subscription invoice">
        <form className="space-y-4" onSubmit={submitCreate}>
          <p className="text-sm text-ink-muted">
            Creates a billable invoice from the garage&apos;s current plan list price for the selected period.
          </p>
          <Field label="Garage" error={fieldErrors.tenant_uuid}>
            <Select
              value={createForm.tenant_uuid}
              onChange={(e) => setCreateForm((f) => ({ ...f, tenant_uuid: e.target.value }))}
            >
              <option value="">Select garage…</option>
              {garages.map((g) => (
                <option key={g.uuid} value={g.uuid}>
                  {g.legal_name} ({g.slug}) — {g.plan?.name || 'No plan'}{' '}
                  {g.plan ? money(g.plan.monthly_price, g.currency) : ''}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Period start" error={fieldErrors.period_start}>
              <Input
                type="date"
                value={createForm.period_start}
                onChange={(e) => setCreateForm((f) => ({ ...f, period_start: e.target.value }))}
              />
            </Field>
            <Field label="Period end" error={fieldErrors.period_end}>
              <Input
                type="date"
                value={createForm.period_end}
                onChange={(e) => setCreateForm((f) => ({ ...f, period_end: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="Due date" error={fieldErrors.due_date}>
            <Input
              type="date"
              value={createForm.due_date}
              onChange={(e) => setCreateForm((f) => ({ ...f, due_date: e.target.value }))}
            />
          </Field>
          <Field label="Notes" error={fieldErrors.notes}>
            <Input
              value={createForm.notes}
              onChange={(e) => setCreateForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional billing note"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Issue invoice
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.invoice_number : 'Invoice'}
      >
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={invoiceTone(viewing.status)}>{statusLabel(viewing.status)}</Badge>
              <span className="text-sm text-ink-muted">{viewing.garage?.legal_name}</span>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Plan</dt>
                <dd className="mt-0.5 font-medium">{viewing.plan?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Period</dt>
                <dd className="mt-0.5">
                  {dateOnly(viewing.period_start)} – {dateOnly(viewing.period_end)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Invoice / due</dt>
                <dd className="mt-0.5">
                  {dateOnly(viewing.invoice_date)} · due {dateOnly(viewing.due_date)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Total</dt>
                <dd className="mt-0.5 font-display text-lg font-semibold tabular-nums">
                  {money(viewing.total, viewing.currency)}
                </dd>
              </div>
            </dl>
            {viewing.line_description ? (
              <p className="rounded-xl bg-surface px-3 py-2 text-sm text-ink-muted">{viewing.line_description}</p>
            ) : null}
            {viewing.notes ? <p className="text-sm text-ink-muted">Notes: {viewing.notes}</p> : null}
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Button type="button" variant="ghost" onClick={() => void openPrint(viewing)}>
                Print invoice
              </Button>
              {viewing.status === 'issued' || viewing.status === 'overdue' ? (
                <>
                  <Button type="button" variant="ghost" onClick={() => setPendingPaid(viewing)}>
                    Mark paid
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setPendingVoid(viewing)}>
                    Void
                  </Button>
                </>
              ) : null}
              <Button type="button" onClick={() => setViewing(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={pendingGenerate}
        title="Generate period invoices?"
        message={
          scoped && selectedTenant
            ? `Create a subscription invoice for ${selectedTenant.legal_name} for the current calendar month (skips if one already exists).`
            : 'Create subscription invoices for all active and past-due garages for the current calendar month. Existing period invoices are skipped.'
        }
        confirmLabel="Generate"
        busy={busy}
        onConfirm={() => void confirmGenerate()}
        onClose={() => setPendingGenerate(false)}
      />

      <ConfirmDialog
        open={Boolean(pendingPaid)}
        title="Mark invoice paid?"
        message={
          pendingPaid
            ? `Record full payment of ${money(pendingPaid.amount_due, pendingPaid.currency)} for ${pendingPaid.invoice_number}.`
            : ''
        }
        confirmLabel="Mark paid"
        busy={busy}
        onConfirm={() => void confirmMarkPaid()}
        onClose={() => setPendingPaid(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingVoid)}
        title="Void invoice?"
        message={
          pendingVoid
            ? `${pendingVoid.invoice_number} will be voided and removed from outstanding balances. This cannot be undone.`
            : ''
        }
        confirmLabel="Void invoice"
        busy={busy}
        onConfirm={() => void confirmVoid()}
        onClose={() => setPendingVoid(null)}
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
    <div className={`rounded-2xl border border-line border-l-4 ${bar} bg-panel px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
