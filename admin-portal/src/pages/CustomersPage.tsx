import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Customer, PageMeta } from '../api/types'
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
import { collectErrors, email, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  customer_type: 'individual' | 'corporate'
  display_name: string
  phone: string
  alt_phone: string
  email: string
  tax_id: string
  notes: string
}

const emptyForm = (): FormState => ({
  customer_type: 'individual',
  display_name: '',
  phone: '',
  alt_phone: '',
  email: '',
  tax_id: '',
  notes: '',
})

function typeTone(type: string): 'brand' | 'neutral' {
  return type === 'corporate' ? 'brand' : 'neutral'
}

function typeLabel(type: string): string {
  if (type === 'corporate') return 'Corporate'
  if (type === 'individual') return 'Individual'
  return type || '—'
}

export function CustomersPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canWrite = hasPermission('customers.write')
  const canVehicles = hasPermission('vehicles.read')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<Customer[]>([])
  const [summary, setSummary] = useState({ total: 0, individual: 0, corporate: 0 })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [typeFilter, setTypeFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [pendingDelete, setPendingDelete] = useState<Customer | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Customer[]>('/staff/customers', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(typeFilter ? { customer_type: typeFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          individual: res.meta.summary?.individual ?? 0,
          corporate: res.meta.summary?.corporate ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load customers')
      } finally {
        setLoading(false)
      }
    },
    [page, typeFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, typeFilter])

  useEffect(() => {
    setPage(1)
  }, [typeFilter])

  useEffect(() => {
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

  function openEdit(c: Customer) {
    setEditing(c)
    setForm({
      customer_type: c.customer_type === 'corporate' ? 'corporate' : 'individual',
      display_name: c.display_name,
      phone: c.phone || '',
      alt_phone: c.alt_phone || '',
      email: c.email || '',
      tax_id: c.tax_id || '',
      notes: c.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      display_name: [required(form.display_name, 'Display name')],
      email: form.email ? [email(form.email)] : [],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canWrite) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const payload = {
        customer_type: form.customer_type,
        display_name: form.display_name.trim(),
        phone: form.phone.trim() || null,
        alt_phone: form.alt_phone.trim() || null,
        email: form.email.trim() || null,
        tax_id: form.tax_id.trim() || null,
        notes: form.notes.trim() || null,
      }
      if (editing) await api.put(`/staff/customers/${editing.uuid}`, payload)
      else await api.post('/staff/customers', payload)
      setOpen(false)
      setEditing(null)
      setForm(emptyForm())
      setFieldErrors({})
      setSuccess(editing ? 'Customer updated successfully.' : 'Customer created successfully.')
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
    if (!pendingDelete) return
    setBusy(true)
    try {
      await api.del(`/staff/customers/${pendingDelete.uuid}`)
      setPendingDelete(null)
      setSuccess('Customer deleted successfully.')
      await load(page)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  function resetFilters() {
    setTypeFilter('')
    setQDraft('')
    setQ('')
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">CRM</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Master data</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Customers
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              CRM master data for this garage — manage walk-in and corporate accounts used across vehicles,
              appointments, and invoices.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canVehicles ? (
              <Link
                to="/vehicles"
                className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                Vehicles
              </Link>
            ) : null}
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canWrite ? (
              <Button type="button" onClick={openCreate}>
                New customer
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Total customers" value={String(summary.total)} hint="All accounts on this garage" />
        <Kpi label="Individual" value={String(summary.individual)} hint="Personal / walk-in accounts" tone="ok" />
        <Kpi label="Corporate" value={String(summary.corporate)} hint="Fleet and business accounts" tone="warn" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Type</label>
            <Select className="w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All types</option>
              <option value="individual">Individual</option>
              <option value="corporate">Corporate</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-64"
              placeholder="Name, phone, email, tax ID…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(1)}>
            Apply
          </Button>
          <Button type="button" variant="ghost" onClick={resetFilters}>
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Customer directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} customer${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          {!canWrite ? (
            <p className="text-xs text-ink-muted">You need customers.write to create or edit accounts.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No customers found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || typeFilter
                ? 'Try adjusting filters, or reset to see all customers.'
                : canWrite
                  ? 'Add your first walk-in or corporate account to start booking jobs.'
                  : 'Ask a receptionist or advisor to register customers.'}
            </p>
            {canWrite && !q && !typeFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                New customer
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Name', 'Contact', 'Type', 'Vehicles', '']}>
              {rows.map((c) => (
                <tr key={c.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold text-ink">{c.display_name}</p>
                    {c.tax_id ? <p className="text-[11px] text-ink-muted">Tax ID · {c.tax_id}</p> : null}
                    {c.notes ? (
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">{c.notes}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">
                    <p>{c.phone || '—'}</p>
                    {c.alt_phone ? <p className="text-[11px]">Alt · {c.alt_phone}</p> : null}
                    {c.email ? <p className="text-[11px]">{c.email}</p> : null}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={typeTone(c.customer_type)}>{typeLabel(c.customer_type)}</Badge>
                  </td>
                  <td className="px-3 py-3 text-sm font-semibold text-ink">{c.vehicles_count ?? 0}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Link
                        to={`/customers/history?customer=${c.uuid}`}
                        className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface"
                      >
                        History
                      </Link>
                      {canWrite ? (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => openEdit(c)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingDelete(c)}
                          >
                            Delete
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

      <Modal
        open={open}
        title={editing ? 'Edit customer' : 'New customer'}
        onClose={() => {
          if (busy) return
          setOpen(false)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={(e) => void onSave(e)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Account type" required>
              <Select
                disabled={busy}
                value={form.customer_type}
                onChange={(e) =>
                  setForm({ ...form, customer_type: e.target.value as FormState['customer_type'] })
                }
              >
                <option value="individual">Individual</option>
                <option value="corporate">Corporate</option>
              </Select>
            </Field>
            <Field label="Display name" required error={fieldErrors.display_name}>
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.display_name)}
                value={form.display_name}
                onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                placeholder="Customer or company name"
              />
            </Field>
            <Field label="Phone" error={fieldErrors.phone}>
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.phone)}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="Primary mobile"
              />
            </Field>
            <Field label="Alternate phone">
              <Input
                disabled={busy}
                value={form.alt_phone}
                onChange={(e) => setForm({ ...form, alt_phone: e.target.value })}
              />
            </Field>
            <Field label="Email" error={fieldErrors.email}>
              <Input
                type="email"
                disabled={busy}
                invalid={Boolean(fieldErrors.email)}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field label="Tax ID" hint="GST / VAT / company registration">
              <Input
                disabled={busy}
                value={form.tax_id}
                onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Notes">
            <TextArea
              rows={3}
              disabled={busy}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Preferences, fleet contacts, service remarks…"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create customer'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete customer?"
        message={
          pendingDelete
            ? `This will soft-delete “${pendingDelete.display_name}”. Linked vehicles and history remain but the account leaves the active directory.`
            : ''
        }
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
