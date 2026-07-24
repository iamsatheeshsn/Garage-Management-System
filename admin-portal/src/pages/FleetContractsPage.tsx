import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { FleetAccount, FleetContract, PageMeta } from '../api/types'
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
  fleet_account_uuid: string
  contract_number: string
  title: string
  status: string
  start_date: string
  end_date: string
  signed_on: string
  contract_value: string
  billing_cycle: string
  payment_terms_days: string
  vehicle_limit: string
  auto_renew: boolean
  coverage_summary: string
  notes: string
}

const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'cancelled', label: 'Cancelled' },
]

const BILLING_CYCLES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'per_job', label: 'Per job' },
]

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function emptyForm(): FormState {
  return {
    fleet_account_uuid: '',
    contract_number: '',
    title: '',
    status: 'draft',
    start_date: todayStr(),
    end_date: '',
    signed_on: '',
    contract_value: '',
    billing_cycle: 'monthly',
    payment_terms_days: '30',
    vehicle_limit: '',
    auto_renew: false,
    coverage_summary: '',
    notes: '',
  }
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'active') return 'ok'
  if (status === 'draft') return 'warn'
  if (status === 'expired') return 'neutral'
  if (status === 'cancelled') return 'danger'
  return 'neutral'
}

function cycleLabel(code: string) {
  return BILLING_CYCLES.find((c) => c.value === code)?.label || statusLabel(code)
}

export function FleetContractsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canRead = hasPermission('customers.read')
  const canWrite = hasPermission('customers.write')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<FleetContract[]>([])
  const [accounts, setAccounts] = useState<FleetAccount[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    draft: 0,
    active: 0,
    expired: 0,
    cancelled: 0,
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
  const [accountFilter, setAccountFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<FleetContract | null>(null)
  const [pendingDelete, setPendingDelete] = useState<FleetContract | null>(null)
  const [pendingCancel, setPendingCancel] = useState<FleetContract | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    if (!canRead) return
    void (async () => {
      try {
        const res = await apiRef.current.getPage<FleetAccount[]>('/staff/fleet/customers', {
          page: 1,
          per_page: 100,
        })
        setAccounts(Array.isArray(res.data) ? res.data : [])
      } catch {
        setAccounts([])
      }
    })()
  }, [canRead])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<FleetContract[]>('/staff/fleet/contracts', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(cycleFilter ? { billing_cycle: cycleFilter } : {}),
          ...(accountFilter ? { fleet_account_uuid: accountFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          draft: res.meta.summary?.draft ?? 0,
          active: res.meta.summary?.active ?? 0,
          expired: res.meta.summary?.expired ?? 0,
          cancelled: res.meta.summary?.cancelled ?? 0,
          open_value: Number(res.meta.summary?.open_value ?? 0),
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load fleet contracts')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, cycleFilter, accountFilter, q],
  )

  useEffect(() => {
    if (!canRead) return
    void load(page)
  }, [page, statusFilter, cycleFilter, accountFilter, canRead, load])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, cycleFilter, accountFilter])

  useEffect(() => {
    if (!canRead) return
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function openCreate() {
    setEditing(null)
    const f = emptyForm()
    if (accountFilter) f.fleet_account_uuid = accountFilter
    else if (accounts[0]) f.fleet_account_uuid = accounts[0].uuid
    setForm(f)
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(row: FleetContract) {
    setEditing(row)
    setForm({
      fleet_account_uuid: row.fleet_account?.uuid || '',
      contract_number: row.contract_number,
      title: row.title,
      status: row.status,
      start_date: row.start_date,
      end_date: row.end_date || '',
      signed_on: row.signed_on || '',
      contract_value: String(row.contract_value ?? ''),
      billing_cycle: row.billing_cycle,
      payment_terms_days: String(row.payment_terms_days ?? 30),
      vehicle_limit: row.vehicle_limit != null ? String(row.vehicle_limit) : '',
      auto_renew: Boolean(row.auto_renew),
      coverage_summary: row.coverage_summary || '',
      notes: row.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      fleet_account_uuid: [required(form.fleet_account_uuid, 'Fleet account')],
      title: [required(form.title, 'Title')],
      start_date: [required(form.start_date, 'Start date')],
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
      fleet_account_uuid: form.fleet_account_uuid,
      title: form.title.trim(),
      status: form.status,
      start_date: form.start_date,
      end_date: form.end_date || null,
      signed_on: form.signed_on || null,
      contract_value: form.contract_value.trim() === '' ? 0 : Number(form.contract_value),
      billing_cycle: form.billing_cycle,
      payment_terms_days: Number(form.payment_terms_days) || 30,
      vehicle_limit: form.vehicle_limit.trim() === '' ? null : Number(form.vehicle_limit),
      auto_renew: form.auto_renew,
      coverage_summary: form.coverage_summary.trim() || null,
      notes: form.notes.trim() || null,
    }

    try {
      if (editing) {
        await api.put(`/staff/fleet/contracts/${editing.uuid}`, payload)
        setSuccess(`Contract ${editing.contract_number} updated.`)
      } else {
        await api.post('/staff/fleet/contracts', {
          ...payload,
          ...(form.contract_number.trim() ? { contract_number: form.contract_number.trim() } : {}),
        })
        setSuccess('Fleet contract created.')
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

  async function quickStatus(row: FleetContract, status: string, label?: string) {
    if (!canWrite) return
    setBusy(true)
    try {
      await api.put(`/staff/fleet/contracts/${row.uuid}`, { status })
      setSuccess(`${row.contract_number} marked ${label || statusLabel(status)}.`)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Status update failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmCancel() {
    if (!pendingCancel || !canWrite) return
    setBusy(true)
    try {
      await api.put(`/staff/fleet/contracts/${pendingCancel.uuid}`, { status: 'cancelled' })
      setSuccess(`Contract ${pendingCancel.contract_number} cancelled.`)
      setPendingCancel(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cancel failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canWrite) return
    setBusy(true)
    try {
      await api.del(`/staff/fleet/contracts/${pendingDelete.uuid}`)
      setSuccess(`Contract ${pendingDelete.contract_number} deleted.`)
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
      setPendingDelete(null)
    } finally {
      setBusy(false)
    }
  }

  if (!canRead) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need customers.read permission to view fleet contracts." />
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
              <Badge tone="neutral">Service agreements</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Fleet contracts
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Track B2B service agreements with fleet accounts — coverage period, contract value, billing cycle,
              vehicle limits, and renewal terms for corporate workshop work.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/fleet/customers" className="font-medium text-brand hover:underline">
                Fleet customers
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
            {canWrite ? (
              <Button type="button" onClick={openCreate} disabled={accounts.length === 0}>
                New contract
              </Button>
            ) : null}
          </div>
        </div>
        {canWrite && accounts.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">
            Create a{' '}
            <Link to="/fleet/customers" className="font-medium text-brand hover:underline">
              fleet customer account
            </Link>{' '}
            before adding contracts.
          </p>
        ) : null}
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="All contracts" value={String(summary.total)} hint="Register total" />
        <Kpi label="Active" value={String(summary.active)} hint="In force" tone="ok" />
        <Kpi label="Draft" value={String(summary.draft)} hint="Not signed" tone="warn" />
        <Kpi label="Expired" value={String(summary.expired)} hint="Past end date" />
        <Kpi label="Cancelled" value={String(summary.cancelled)} hint="Terminated" />
        <Kpi label="Active value" value={money(summary.open_value)} hint="Sum of active" />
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
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Fleet account
            </label>
            <Select className="w-52" value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)}>
              <option value="">All accounts</option>
              {accounts.map((a) => (
                <option key={a.uuid} value={a.uuid}>
                  {a.account_code} — {a.customer?.display_name || 'Account'}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Number, title, company…"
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
              setAccountFilter('')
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
            <h2 className="font-display text-lg font-semibold">Contract register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} contract${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No fleet contracts yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Create a service agreement for a fleet account to define coverage and billing terms.
            </p>
            {canWrite && accounts.length > 0 ? (
              <Button className="mt-4" type="button" onClick={openCreate}>
                New contract
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table
              headers={['Contract', 'Fleet account', 'Period', 'Billing', 'Value', 'Status', '']}
            >
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold">{row.contract_number}</p>
                    <p className="text-sm text-ink">{row.title}</p>
                    {row.auto_renew ? (
                      <p className="text-xs text-ink-muted">Auto-renew</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{row.fleet_account?.customer?.display_name || '—'}</p>
                    <p className="text-xs text-ink-muted">{row.fleet_account?.account_code || '—'}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>
                      {row.start_date}
                      {row.end_date ? ` → ${row.end_date}` : ' → open'}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {row.days_remaining != null
                        ? row.days_remaining < 0
                          ? 'Past end date'
                          : `${row.days_remaining} day${row.days_remaining === 1 ? '' : 's'} left`
                        : row.signed_on
                          ? `Signed ${row.signed_on}`
                          : 'Not signed'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>{cycleLabel(row.billing_cycle)}</p>
                    <p className="text-xs text-ink-muted">
                      {row.payment_terms_days} days
                      {row.vehicle_limit != null ? ` · ${row.vehicle_limit} vehicles` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 font-medium">{money(row.contract_value)}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {canWrite ? (
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openEdit(row)}>
                          Edit
                        </Button>
                        {row.status === 'draft' ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void quickStatus(row, 'active', 'active')}
                          >
                            Activate
                          </Button>
                        ) : null}
                        {row.status === 'active' ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => setPendingCancel(row)}
                          >
                            Cancel
                          </Button>
                        ) : null}
                        {row.status === 'expired' && row.auto_renew ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void quickStatus(row, 'active', 'renewed (active)')}
                          >
                            Renew
                          </Button>
                        ) : null}
                        {row.status !== 'active' ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            onClick={() => setPendingDelete(row)}
                          >
                            Delete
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
            />
          </>
        )}
      </Panel>

      <Modal
        open={open}
        title={editing ? `Edit · ${editing.contract_number}` : 'New fleet contract'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSave} noValidate>
          <div className="md:col-span-2">
            <Field label="Fleet account" required error={fieldErrors.fleet_account_uuid}>
              <Select
                value={form.fleet_account_uuid}
                onChange={(e) => {
                  setForm({ ...form, fleet_account_uuid: e.target.value })
                  setFieldErrors((f) => ({ ...f, fleet_account_uuid: '' }))
                }}
              >
                <option value="">Select fleet account…</option>
                {accounts.map((a) => (
                  <option key={a.uuid} value={a.uuid}>
                    {a.account_code} — {a.customer?.display_name || 'Account'}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Title" required error={fieldErrors.title}>
            <Input
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value })
                setFieldErrors((f) => ({ ...f, title: '' }))
              }}
              placeholder="Annual maintenance agreement"
            />
          </Field>

          {!editing ? (
            <Field label="Contract number" error={fieldErrors.contract_number}>
              <Input
                value={form.contract_number}
                onChange={(e) => setForm({ ...form, contract_number: e.target.value })}
                placeholder="Auto (FLC-…)"
              />
            </Field>
          ) : (
            <Field label="Contract number">
              <Input value={form.contract_number} disabled />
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

          <Field label="Start date" required error={fieldErrors.start_date}>
            <Input
              type="date"
              value={form.start_date}
              onChange={(e) => {
                setForm({ ...form, start_date: e.target.value })
                setFieldErrors((f) => ({ ...f, start_date: '' }))
              }}
            />
          </Field>
          <Field label="End date" error={fieldErrors.end_date}>
            <Input
              type="date"
              value={form.end_date}
              onChange={(e) => setForm({ ...form, end_date: e.target.value })}
            />
          </Field>
          <Field label="Signed on" error={fieldErrors.signed_on}>
            <Input
              type="date"
              value={form.signed_on}
              onChange={(e) => setForm({ ...form, signed_on: e.target.value })}
            />
          </Field>
          <Field label="Contract value" error={fieldErrors.contract_value}>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.contract_value}
              onChange={(e) => setForm({ ...form, contract_value: e.target.value })}
              placeholder="0.00"
            />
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
          <Field label="Vehicle limit" error={fieldErrors.vehicle_limit}>
            <Input
              type="number"
              min={1}
              value={form.vehicle_limit}
              onChange={(e) => setForm({ ...form, vehicle_limit: e.target.value })}
              placeholder="Optional"
            />
          </Field>

          <div className="md:col-span-2 flex items-center gap-2 rounded-xl border border-line bg-surface/60 px-3 py-2.5">
            <input
              id="auto_renew"
              type="checkbox"
              className="h-4 w-4 rounded border-line text-brand focus:ring-brand"
              checked={form.auto_renew}
              onChange={(e) => setForm({ ...form, auto_renew: e.target.checked })}
            />
            <label htmlFor="auto_renew" className="text-sm text-ink">
              Auto-renew at end of term
            </label>
          </div>

          <div className="md:col-span-2">
            <Field label="Coverage summary" error={fieldErrors.coverage_summary}>
              <TextArea
                rows={3}
                value={form.coverage_summary}
                onChange={(e) => setForm({ ...form, coverage_summary: e.target.value })}
                placeholder="Included services, labour rates, parts discount, SLA response times…"
              />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Notes" error={fieldErrors.notes}>
              <TextArea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Internal notes, PO references, special terms…"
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
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create contract'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingCancel)}
        title="Cancel contract?"
        message={`Cancel ${pendingCancel?.contract_number || ''} (${pendingCancel?.title || ''})? It will remain in history as cancelled.`}
        confirmLabel="Cancel contract"
        busy={busy}
        onClose={() => setPendingCancel(null)}
        onConfirm={() => void confirmCancel()}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete contract?"
        message={`Permanently remove ${pendingDelete?.contract_number || ''}? Active contracts cannot be deleted.`}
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
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${ring}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
