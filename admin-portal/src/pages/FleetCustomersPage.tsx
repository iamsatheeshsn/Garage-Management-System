import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Customer, FleetAccount, PageMeta } from '../api/types'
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
  required,
  type FieldErrors,
} from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  company_name: string
  tax_id: string
  company_phone: string
  company_email: string
  account_code: string
  primary_contact_name: string
  primary_contact_phone: string
  primary_contact_email: string
  billing_email: string
  status: string
  billing_cycle: string
  payment_terms_days: string
  credit_limit: string
  account_opened_on: string
  notes: string
  customer_uuid: string
}

const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
]

const BILLING_CYCLES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'per_job', label: 'Per job' },
]

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function emptyForm(): FormState {
  return {
    company_name: '',
    tax_id: '',
    company_phone: '',
    company_email: '',
    account_code: '',
    primary_contact_name: '',
    primary_contact_phone: '',
    primary_contact_email: '',
    billing_email: '',
    status: 'active',
    billing_cycle: 'monthly',
    payment_terms_days: '30',
    credit_limit: '',
    account_opened_on: todayStr(),
    notes: '',
    customer_uuid: '',
  }
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'active') return 'ok'
  if (status === 'suspended') return 'danger'
  if (status === 'inactive') return 'warn'
  return 'neutral'
}

function cycleLabel(code: string) {
  return BILLING_CYCLES.find((c) => c.value === code)?.label || statusLabel(code)
}

export function FleetCustomersPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canRead = hasPermission('customers.read')
  const canWrite = hasPermission('customers.write')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<FleetAccount[]>([])
  const [linkableCustomers, setLinkableCustomers] = useState<Customer[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    suspended: 0,
    open_value: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [cycleFilter, setCycleFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<FleetAccount | null>(null)
  const [pendingDelete, setPendingDelete] = useState<FleetAccount | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    if (!canWrite) return
    void (async () => {
      try {
        const res = await apiRef.current.getPage<Customer[]>('/staff/customers', {
          page: 1,
          per_page: 100,
          customer_type: 'corporate',
        })
        setLinkableCustomers(Array.isArray(res.data) ? res.data : [])
      } catch {
        setLinkableCustomers([])
      }
    })()
  }, [canWrite])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<FleetAccount[]>('/staff/fleet/customers', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(cycleFilter ? { billing_cycle: cycleFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          active: res.meta.summary?.active ?? 0,
          inactive: res.meta.summary?.inactive ?? 0,
          suspended: res.meta.summary?.suspended ?? 0,
          open_value: Number(res.meta.summary?.open_value ?? 0),
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load fleet customers')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, cycleFilter, q],
  )

  useEffect(() => {
    if (!canRead) return
    void load(page)
  }, [page, statusFilter, cycleFilter, canRead, load])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, cycleFilter])

  useEffect(() => {
    if (!canRead) return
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

  function openEdit(row: FleetAccount) {
    setEditing(row)
    setForm({
      company_name: row.customer?.display_name || '',
      tax_id: row.customer?.tax_id || '',
      company_phone: row.customer?.phone || '',
      company_email: row.customer?.email || '',
      account_code: row.account_code,
      primary_contact_name: row.primary_contact_name || '',
      primary_contact_phone: row.primary_contact_phone || '',
      primary_contact_email: row.primary_contact_email || '',
      billing_email: row.billing_email || '',
      status: row.status,
      billing_cycle: row.billing_cycle,
      payment_terms_days: String(row.payment_terms_days ?? 30),
      credit_limit: row.credit_limit != null ? String(row.credit_limit) : '',
      account_opened_on: row.account_opened_on || todayStr(),
      notes: row.notes || '',
      customer_uuid: '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function onLinkCustomer(uuid: string) {
    const c = linkableCustomers.find((x) => x.uuid === uuid)
    setForm((f) => ({
      ...f,
      customer_uuid: uuid,
      company_name: c?.display_name || f.company_name,
      tax_id: c?.tax_id || f.tax_id,
      company_phone: c?.phone || f.company_phone,
      company_email: c?.email || f.company_email,
      billing_email: c?.email || f.billing_email,
    }))
  }

  function validate() {
    if (editing || form.customer_uuid) {
      return collectErrors({
        company_name: form.customer_uuid ? [] : [required(form.company_name, 'Company name')],
      })
    }
    return collectErrors({
      company_name: [required(form.company_name, 'Company name')],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canWrite) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)

    const basePayload = {
      company_name: form.company_name.trim(),
      tax_id: form.tax_id.trim() || null,
      company_phone: form.company_phone.trim() || null,
      company_email: form.company_email.trim() || null,
      primary_contact_name: form.primary_contact_name.trim() || null,
      primary_contact_phone: form.primary_contact_phone.trim() || null,
      primary_contact_email: form.primary_contact_email.trim() || null,
      billing_email: form.billing_email.trim() || null,
      status: form.status,
      billing_cycle: form.billing_cycle,
      payment_terms_days: Number(form.payment_terms_days) || 30,
      credit_limit: form.credit_limit.trim() === '' ? null : Number(form.credit_limit),
      account_opened_on: form.account_opened_on || null,
      notes: form.notes.trim() || null,
    }

    try {
      if (editing) {
        await api.put(`/staff/fleet/customers/${editing.uuid}`, basePayload)
        setSuccess(`Fleet account ${editing.account_code} updated.`)
      } else {
        await api.post('/staff/fleet/customers', {
          ...basePayload,
          ...(form.account_code.trim() ? { account_code: form.account_code.trim() } : {}),
          ...(form.customer_uuid ? { customer_uuid: form.customer_uuid } : {}),
        })
        setSuccess('Fleet customer account created.')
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

  async function confirmDelete() {
    if (!pendingDelete || !canWrite) return
    setBusy(true)
    try {
      await api.del(`/staff/fleet/customers/${pendingDelete.uuid}`)
      setSuccess(`Fleet account ${pendingDelete.account_code} removed.`)
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
      setPendingDelete(null)
    } finally {
      setBusy(false)
    }
  }

  async function quickStatus(row: FleetAccount, status: string) {
    if (!canWrite) return
    setBusy(true)
    try {
      await api.put(`/staff/fleet/customers/${row.uuid}`, { status })
      setSuccess(`${row.account_code} marked ${statusLabel(status)}.`)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Status update failed')
    } finally {
      setBusy(false)
    }
  }

  if (!canRead) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need customers.read permission to view fleet customers." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Fleet</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">B2B accounts</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Fleet customers
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Manage corporate fleet accounts — account codes, billing contacts, credit limits, and payment terms
              for company vehicles serviced under B2B agreements.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/customers" className="font-medium text-brand hover:underline">
                Customers
              </Link>
              {' · '}
              <Link to="/vehicles" className="font-medium text-brand hover:underline">
                Vehicles
              </Link>
              {' · '}
              <Link to="/invoices" className="font-medium text-brand hover:underline">
                Invoices
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canWrite ? (
              <Button type="button" onClick={openCreate}>
                Add fleet account
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="All accounts" value={String(summary.total)} hint="Fleet register" />
        <Kpi label="Active" value={String(summary.active)} hint="Ready for jobs" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="On hold" tone="warn" />
        <Kpi label="Suspended" value={String(summary.suspended)} hint="Credit / risk hold" />
        <Kpi label="Credit limits" value={money(summary.open_value)} hint="Sum of set limits" />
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
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Billing cycle
            </label>
            <Select className="w-40" value={cycleFilter} onChange={(e) => setCycleFilter(e.target.value)}>
              <option value="">All cycles</option>
              {BILLING_CYCLES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Code, company, contact…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setCycleFilter('')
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
            <h2 className="font-display text-lg font-semibold">Fleet account register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} account${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No fleet customers yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Create a corporate fleet account to track billing terms and company vehicles.
            </p>
            {canWrite ? (
              <Button className="mt-4" type="button" onClick={openCreate}>
                Add fleet account
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table
              headers={[
                'Account',
                'Company',
                'Contact',
                'Billing',
                'Terms',
                'Vehicles',
                'Status',
                '',
              ]}
            >
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold">{row.account_code}</p>
                    <p className="text-xs text-ink-muted">
                      Opened {row.account_opened_on || '—'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{row.customer?.display_name || '—'}</p>
                    <p className="text-xs text-ink-muted">
                      {row.customer?.tax_id ? `Tax ID ${row.customer.tax_id}` : row.customer?.email || '—'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>{row.primary_contact_name || '—'}</p>
                    <p className="text-xs text-ink-muted">
                      {row.primary_contact_phone || row.primary_contact_email || '—'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>{cycleLabel(row.billing_cycle)}</p>
                    <p className="text-xs text-ink-muted">{row.billing_email || '—'}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>{row.payment_terms_days} days</p>
                    <p className="text-xs text-ink-muted">
                      {row.credit_limit != null ? `Limit ${money(row.credit_limit)}` : 'No credit limit'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-sm font-medium">{row.vehicles_count ?? 0}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {canWrite ? (
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openEdit(row)}>
                          Edit
                        </Button>
                        {row.status !== 'active' ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void quickStatus(row, 'active')}
                          >
                            Activate
                          </Button>
                        ) : null}
                        {row.status === 'active' ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void quickStatus(row, 'suspended')}
                          >
                            Suspend
                          </Button>
                        ) : null}
                        <Button
                          className="!px-2 !py-1 text-xs"
                          variant="ghost"
                          onClick={() => setPendingDelete(row)}
                        >
                          Delete
                        </Button>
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
            />
          </>
        )}
      </Panel>

      <Modal
        open={open}
        title={editing ? `Edit · ${editing.account_code}` : 'Add fleet account'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSave} noValidate>
          {!editing ? (
            <div className="md:col-span-2">
              <Field label="Link existing corporate customer (optional)">
                <Select
                  value={form.customer_uuid}
                  onChange={(e) => {
                    if (e.target.value) onLinkCustomer(e.target.value)
                    else setForm({ ...form, customer_uuid: '' })
                  }}
                >
                  <option value="">Create new company…</option>
                  {linkableCustomers.map((c) => (
                    <option key={c.uuid} value={c.uuid}>
                      {c.display_name}
                      {c.phone ? ` · ${c.phone}` : ''}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          ) : null}

          <Field label="Company name" required error={fieldErrors.company_name}>
            <Input
              value={form.company_name}
              onChange={(e) => {
                setForm({ ...form, company_name: e.target.value })
                setFieldErrors((f) => ({ ...f, company_name: '' }))
              }}
              placeholder="Acme Logistics Pvt Ltd"
            />
          </Field>
          <Field label="Tax / GST ID" error={fieldErrors.tax_id}>
            <Input
              value={form.tax_id}
              onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
              placeholder="Optional"
            />
          </Field>
          <Field label="Company phone" error={fieldErrors.company_phone}>
            <Input
              value={form.company_phone}
              onChange={(e) => setForm({ ...form, company_phone: e.target.value })}
            />
          </Field>
          <Field label="Company email" error={fieldErrors.company_email}>
            <Input
              type="email"
              value={form.company_email}
              onChange={(e) => setForm({ ...form, company_email: e.target.value })}
            />
          </Field>

          {!editing ? (
            <Field label="Account code" error={fieldErrors.account_code}>
              <Input
                value={form.account_code}
                onChange={(e) => setForm({ ...form, account_code: e.target.value })}
                placeholder="Auto (FLT-…)"
              />
            </Field>
          ) : (
            <Field label="Account code">
              <Input value={form.account_code} disabled />
            </Field>
          )}

          <Field label="Status" error={fieldErrors.status}>
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Primary contact" error={fieldErrors.primary_contact_name}>
            <Input
              value={form.primary_contact_name}
              onChange={(e) => setForm({ ...form, primary_contact_name: e.target.value })}
              placeholder="Fleet manager name"
            />
          </Field>
          <Field label="Contact phone" error={fieldErrors.primary_contact_phone}>
            <Input
              value={form.primary_contact_phone}
              onChange={(e) => setForm({ ...form, primary_contact_phone: e.target.value })}
            />
          </Field>
          <Field label="Contact email" error={fieldErrors.primary_contact_email}>
            <Input
              type="email"
              value={form.primary_contact_email}
              onChange={(e) => setForm({ ...form, primary_contact_email: e.target.value })}
            />
          </Field>
          <Field label="Billing email" error={fieldErrors.billing_email}>
            <Input
              type="email"
              value={form.billing_email}
              onChange={(e) => setForm({ ...form, billing_email: e.target.value })}
            />
          </Field>

          <Field label="Billing cycle" error={fieldErrors.billing_cycle}>
            <Select
              value={form.billing_cycle}
              onChange={(e) => setForm({ ...form, billing_cycle: e.target.value })}
            >
              {BILLING_CYCLES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Payment terms (days)" error={fieldErrors.payment_terms_days}>
            <Input
              type="number"
              min={0}
              max={365}
              value={form.payment_terms_days}
              onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })}
            />
          </Field>
          <Field label="Credit limit" error={fieldErrors.credit_limit}>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.credit_limit}
              onChange={(e) => setForm({ ...form, credit_limit: e.target.value })}
              placeholder="Optional"
            />
          </Field>
          <Field label="Account opened" error={fieldErrors.account_opened_on}>
            <Input
              type="date"
              value={form.account_opened_on}
              onChange={(e) => setForm({ ...form, account_opened_on: e.target.value })}
            />
          </Field>
          <div className="md:col-span-2">
            <Field label="Notes" error={fieldErrors.notes}>
              <TextArea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Contract notes, PO requirements, special billing instructions…"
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
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create account'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete fleet account?"
        message={
          (pendingDelete?.vehicles_count ?? 0) > 0
            ? `${pendingDelete?.account_code || ''} still has vehicles linked. Remove or reassign vehicles first, or suspend the account instead.`
            : `Remove ${pendingDelete?.account_code || ''} (${pendingDelete?.customer?.display_name || 'fleet account'})? The linked CRM customer record is kept.`
        }
        confirmLabel={(pendingDelete?.vehicles_count ?? 0) > 0 ? 'Understood' : 'Delete'}
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if ((pendingDelete?.vehicles_count ?? 0) > 0) {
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
