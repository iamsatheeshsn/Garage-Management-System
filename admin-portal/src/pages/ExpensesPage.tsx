import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { BranchRef, Expense, PageMeta } from '../api/types'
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
import { money, statusLabel } from '../lib/format'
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
  branch_uuid: string
  expense_date: string
  category: string
  title: string
  vendor_name: string
  payment_method: string
  status: string
  amount: string
  tax_amount: string
  reference_no: string
  notes: string
}

const CATEGORIES = [
  { value: 'rent', label: 'Rent' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'salaries', label: 'Salaries' },
  { value: 'fuel', label: 'Fuel' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'office', label: 'Office supplies' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'travel', label: 'Travel' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'other', label: 'Other' },
]

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'cheque', label: 'Cheque' },
]

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function emptyForm(branchUuid = ''): FormState {
  return {
    branch_uuid: branchUuid,
    expense_date: todayStr(),
    category: 'other',
    title: '',
    vendor_name: '',
    payment_method: 'cash',
    status: 'recorded',
    amount: '',
    tax_amount: '0',
    reference_no: '',
    notes: '',
  }
}

function categoryLabel(code: string) {
  return CATEGORIES.find((c) => c.value === code)?.label || statusLabel(code)
}

function methodLabel(code: string) {
  return METHODS.find((m) => m.value === code)?.label || statusLabel(code)
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'recorded') return 'ok'
  if (status === 'draft') return 'warn'
  if (status === 'void') return 'danger'
  return 'neutral'
}

export function ExpensesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('invoices.post')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<Expense[]>([])
  const [branches, setBranches] = useState<BranchRef[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    draft: 0,
    recorded: 0,
    voided: 0,
    open_value: 0,
    paid_this_month: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [pendingVoid, setPendingVoid] = useState<Expense | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Expense | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const b = await apiRef.current.getPage<BranchRef[]>('/staff/branches', { page: 1, per_page: 100 })
        setBranches(Array.isArray(b.data) ? b.data : [])
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load branches')
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Expense[]>('/staff/expenses', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(categoryFilter ? { category: categoryFilter } : {}),
          ...(branchFilter ? { branch_uuid: branchFilter } : {}),
          ...(dateFrom ? { date_from: dateFrom } : {}),
          ...(dateTo ? { date_to: dateTo } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          draft: res.meta.summary?.draft ?? 0,
          recorded: res.meta.summary?.recorded ?? 0,
          voided: res.meta.summary?.voided ?? 0,
          open_value: Number(res.meta.summary?.open_value ?? 0),
          paid_this_month: Number(res.meta.summary?.paid_this_month ?? 0),
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load expenses')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, categoryFilter, branchFilter, dateFrom, dateTo, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, categoryFilter, branchFilter, dateFrom, dateTo])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, categoryFilter, branchFilter, dateFrom, dateTo])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm(branches[0]?.uuid || ''))
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(row: Expense) {
    setEditing(row)
    setForm({
      branch_uuid: row.branch?.uuid || '',
      expense_date: row.expense_date,
      category: row.category,
      title: row.title,
      vendor_name: row.vendor_name || '',
      payment_method: row.payment_method,
      status: row.status === 'void' ? 'recorded' : row.status,
      amount: String(row.amount),
      tax_amount: String(row.tax_amount ?? 0),
      reference_no: row.reference_no || '',
      notes: row.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      branch_uuid: [required(form.branch_uuid, 'Branch')],
      expense_date: [required(form.expense_date, 'Date')],
      category: [required(form.category, 'Category')],
      title: [required(form.title, 'Title')],
      amount: [required(form.amount, 'Amount'), positiveNumber(form.amount, 'Amount')],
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
      branch_uuid: form.branch_uuid,
      expense_date: form.expense_date,
      category: form.category,
      title: form.title.trim(),
      vendor_name: form.vendor_name.trim() || null,
      payment_method: form.payment_method,
      status: form.status,
      amount: Number(form.amount),
      tax_amount: Number(form.tax_amount) || 0,
      reference_no: form.reference_no.trim() || null,
      notes: form.notes.trim() || null,
    }
    try {
      if (editing) {
        await api.put(`/staff/expenses/${editing.uuid}`, payload)
        setSuccess(`Expense ${editing.expense_number} updated.`)
      } else {
        await api.post('/staff/expenses', payload)
        setSuccess('Expense recorded.')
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

  async function confirmVoid() {
    if (!pendingVoid || !canManage) return
    setBusy(true)
    try {
      await api.post(`/staff/expenses/${pendingVoid.uuid}/void`, {})
      setSuccess(`Expense ${pendingVoid.expense_number} voided.`)
      setPendingVoid(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Void failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/expenses/${pendingDelete.uuid}`)
      setSuccess(`Draft ${pendingDelete.expense_number} deleted.`)
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  if (!canManage) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need invoices.post permission to manage garage expenses." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Finance</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Operating costs</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Expenses
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Track garage operating costs by branch and category — rent, utilities, fuel, salaries, and other
              day-to-day spend — with payment method and reference for your books.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/invoices" className="font-medium text-brand hover:underline">
                Invoices
              </Link>
              {' · '}
              <Link to="/suppliers/payments" className="font-medium text-brand hover:underline">
                Supplier payments
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Button type="button" onClick={openCreate}>
              Record expense
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="All expenses" value={String(summary.total)} hint="In filter scope" />
        <Kpi label="Recorded" value={String(summary.recorded)} hint="Booked costs" tone="ok" />
        <Kpi label="Drafts" value={String(summary.draft)} hint="Not finalized" tone="warn" />
        <Kpi label="Voided" value={String(summary.voided)} hint="Cancelled entries" />
        <Kpi label="Active total" value={money(summary.open_value)} hint="Excludes voided" />
        <Kpi label="This month" value={money(summary.paid_this_month)} hint="Recorded MTD" tone="warn" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="recorded">Recorded</option>
              <option value="draft">Draft</option>
              <option value="void">Void</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Category</label>
            <Select className="w-44" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Branch</label>
            <Select className="w-48" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">From</label>
            <Input className="w-40" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">To</label>
            <Input className="w-40" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-52"
              placeholder="Number, title, vendor…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setCategoryFilter('')
              setBranchFilter('')
              setDateFrom('')
              setDateTo('')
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
            <h2 className="font-display text-lg font-semibold">Expense register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} expense${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No expenses yet</p>
            <p className="mt-1 text-sm text-ink-muted">Record rent, utilities, or other operating costs to start.</p>
            <Button className="mt-4" type="button" onClick={openCreate}>
              Record expense
            </Button>
          </div>
        ) : (
          <>
            <Table headers={['Number', 'Date', 'Title', 'Category', 'Branch', 'Method', 'Total', 'Status', '']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5 font-semibold">{row.expense_number}</td>
                  <td className="px-3 py-2.5 text-sm">{row.expense_date}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{row.title}</p>
                    <p className="text-xs text-ink-muted">{row.vendor_name || row.reference_no || '—'}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">{categoryLabel(row.category)}</td>
                  <td className="px-3 py-2.5 text-sm text-ink-muted">{row.branch?.code || '—'}</td>
                  <td className="px-3 py-2.5 text-sm">{methodLabel(row.payment_method)}</td>
                  <td className="px-3 py-2.5 font-medium">{money(row.total)}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      {row.status !== 'void' ? (
                        <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openEdit(row)}>
                          Edit
                        </Button>
                      ) : null}
                      {row.status !== 'void' ? (
                        <Button
                          className="!px-2 !py-1 text-xs"
                          variant="ghost"
                          onClick={() => setPendingVoid(row)}
                        >
                          Void
                        </Button>
                      ) : null}
                      {row.status === 'draft' ? (
                        <Button
                          className="!px-2 !py-1 text-xs"
                          variant="ghost"
                          onClick={() => setPendingDelete(row)}
                        >
                          Delete
                        </Button>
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
            />
          </>
        )}
      </Panel>

      <Modal
        open={open}
        title={editing ? `Edit · ${editing.expense_number}` : 'Record expense'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSave} noValidate>
          <Field label="Branch" required error={fieldErrors.branch_uuid}>
            <Select
              value={form.branch_uuid}
              onChange={(e) => {
                setForm({ ...form, branch_uuid: e.target.value })
                setFieldErrors((f) => ({ ...f, branch_uuid: '' }))
              }}
            >
              <option value="">Select branch…</option>
              {branches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date" required error={fieldErrors.expense_date}>
            <Input
              type="date"
              value={form.expense_date}
              onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
            />
          </Field>
          <Field label="Category" required error={fieldErrors.category}>
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="recorded">Recorded</option>
              <option value="draft">Draft</option>
            </Select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Title" required error={fieldErrors.title}>
              <Input
                invalid={Boolean(fieldErrors.title)}
                placeholder="e.g. March electricity bill"
                value={form.title}
                onChange={(e) => {
                  setForm({ ...form, title: e.target.value })
                  setFieldErrors((f) => ({ ...f, title: '' }))
                }}
              />
            </Field>
          </div>
          <Field label="Vendor / payee">
            <Input
              value={form.vendor_name}
              onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
            />
          </Field>
          <Field label="Payment method">
            <Select
              value={form.payment_method}
              onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
            >
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount" required error={fieldErrors.amount}>
            <Input
              type="number"
              step="0.01"
              min={0}
              invalid={Boolean(fieldErrors.amount)}
              value={form.amount}
              onChange={(e) => {
                setForm({ ...form, amount: e.target.value })
                setFieldErrors((f) => ({ ...f, amount: '' }))
              }}
            />
          </Field>
          <Field label="Tax amount">
            <Input
              type="number"
              step="0.01"
              min={0}
              value={form.tax_amount}
              onChange={(e) => setForm({ ...form, tax_amount: e.target.value })}
            />
          </Field>
          <Field label="Reference">
            <Input
              placeholder="Bill / cheque / UTR no."
              value={form.reference_no}
              onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
            />
          </Field>
          <div className="md:col-span-2">
            <Field label="Notes">
              <TextArea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Save expense'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingVoid)}
        title="Void expense?"
        message={`Void ${pendingVoid?.expense_number || ''} (${pendingVoid?.title || ''})? It will remain in history but excluded from active totals.`}
        confirmLabel="Void"
        busy={busy}
        onClose={() => setPendingVoid(null)}
        onConfirm={() => void confirmVoid()}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete draft expense?"
        message={`Permanently remove draft ${pendingDelete?.expense_number || ''}?`}
        confirmLabel="Delete"
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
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
