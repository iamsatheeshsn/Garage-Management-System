import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, Supplier } from '../api/types'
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
  name: string
  code: string
  phone: string
  email: string
  gstin: string
  address: string
  is_active: boolean
}

const emptyForm = (): FormState => ({
  name: '',
  code: '',
  phone: '',
  email: '',
  gstin: '',
  address: '',
  is_active: true,
})

export function SuppliersPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('inventory.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<Supplier[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    with_gstin: 0,
    with_email: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [pending, setPending] = useState<{ supplier: Supplier; action: 'activate' | 'deactivate' } | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Supplier[]>('/staff/suppliers', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          active: res.meta.summary?.active ?? 0,
          inactive: res.meta.summary?.inactive ?? 0,
          with_gstin: res.meta.summary?.with_gstin ?? 0,
          with_email: res.meta.summary?.with_email ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load suppliers')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter])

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

  function openEdit(s: Supplier) {
    setEditing(s)
    setForm({
      name: s.name,
      code: s.code || '',
      phone: s.phone || '',
      email: s.email || '',
      gstin: s.gstin || '',
      address: s.address || '',
      is_active: s.is_active,
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      name: [required(form.name, 'Name')],
      email: form.email ? [email(form.email)] : [],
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
      name: form.name.trim(),
      code: form.code.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      gstin: form.gstin.trim() || null,
      address: form.address.trim() || null,
      is_active: form.is_active,
    }
    try {
      if (editing) {
        await api.put(`/staff/suppliers/${editing.uuid}`, payload)
        setSuccess(`Supplier “${payload.name}” updated.`)
      } else {
        await api.post('/staff/suppliers', payload)
        setSuccess(`Supplier “${payload.name}” created.`)
      }
      setOpen(false)
      setEditing(null)
      setForm(emptyForm())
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

  async function confirmStatus() {
    if (!pending || !canManage) return
    setBusy(true)
    try {
      const active = pending.action === 'activate'
      await api.put(`/staff/suppliers/${pending.supplier.uuid}`, { is_active: active })
      setSuccess(
        active
          ? `Supplier “${pending.supplier.name}” reactivated.`
          : `Supplier “${pending.supplier.name}” deactivated.`,
      )
      setPending(null)
      await load(page)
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Purchasing</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Vendor master</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Suppliers
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Vendor directory for purchase orders and returns — manage codes, contacts, GSTIN, and active status for
              the buying desk.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Next:{' '}
              <Link to="/purchase/orders" className="font-medium text-brand hover:underline">
                Purchase orders
              </Link>
              {' · '}
              <Link to="/purchase/returns" className="font-medium text-brand hover:underline">
                Purchase returns
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canManage ? (
              <Button type="button" onClick={openCreate}>
                New supplier
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Total vendors" value={String(summary.total)} hint="All suppliers" />
        <Kpi label="Active" value={String(summary.active)} hint="Available on POs" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Hidden from new POs" />
        <Kpi label="With GSTIN" value={String(summary.with_gstin)} hint="Tax ID on file" />
        <Kpi label="With email" value={String(summary.with_email)} hint="Contactable online" tone="warn" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Name, code, phone, GSTIN…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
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
            <h2 className="font-display text-lg font-semibold">Supplier directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} vendor${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          {!canManage ? (
            <p className="text-xs text-ink-muted">You need inventory.manage to create or edit suppliers.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No suppliers found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || statusFilter
                ? 'Try adjusting filters.'
                : canManage
                  ? 'Add your first vendor to start raising purchase orders.'
                  : 'Ask purchasing staff to maintain the vendor list.'}
            </p>
            {canManage && !q && !statusFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                New supplier
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Code', 'Supplier', 'Contact', 'GSTIN', 'POs', 'Status', '']}>
              {rows.map((s) => (
                <tr key={s.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 font-mono text-xs font-semibold text-ink">{s.code || '—'}</td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{s.name}</p>
                    <p className="text-[11px] text-ink-muted line-clamp-1">{s.address || 'No address'}</p>
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">
                    <p>{s.phone || '—'}</p>
                    <p className="text-[11px]">{s.email || '—'}</p>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs text-ink-muted">{s.gstin || '—'}</td>
                  <td className="px-3 py-3 text-sm font-semibold">{s.po_count ?? 0}</td>
                  <td className="px-3 py-3">
                    <Badge tone={s.is_active ? 'ok' : 'neutral'}>{s.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    {canManage ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => openEdit(s)}
                        >
                          Edit
                        </Button>
                        {s.is_active ? (
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPending({ supplier: s, action: 'deactivate' })}
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPending({ supplier: s, action: 'activate' })}
                          >
                            Activate
                          </Button>
                        )}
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
              disabled={loading}
            />
          </>
        )}
      </Panel>

      <Modal
        open={open}
        title={editing ? 'Edit supplier' : 'New supplier'}
        onClose={() => {
          if (busy) return
          setOpen(false)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={(e) => void onSave(e)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" required error={fieldErrors.name}>
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.name)}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. AutoParts Hub"
              />
            </Field>
            <Field label="Code" error={fieldErrors.code}>
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.code)}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="e.g. APH"
              />
            </Field>
            <Field label="Phone">
              <Input
                disabled={busy}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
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
            <Field label="GSTIN">
              <Input
                disabled={busy}
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                placeholder="15-character GSTIN"
              />
            </Field>
            {editing ? (
              <Field label="Status">
                <Select
                  disabled={busy}
                  value={form.is_active ? '1' : '0'}
                  onChange={(e) => setForm({ ...form, is_active: e.target.value === '1' })}
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </Select>
              </Field>
            ) : null}
            <div className="sm:col-span-2">
              <Field label="Address">
                <TextArea
                  rows={3}
                  disabled={busy}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create supplier'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pending)}
        title={pending?.action === 'activate' ? 'Activate supplier?' : 'Deactivate supplier?'}
        message={
          pending?.action === 'activate'
            ? `“${pending.supplier.name}” will be available again on purchase orders and returns.`
            : `“${pending?.supplier.name || ''}” will be marked inactive and hidden from new purchase documents.`
        }
        confirmLabel={pending?.action === 'activate' ? 'Activate' : 'Deactivate'}
        busy={busy}
        onClose={() => setPending(null)}
        onConfirm={() => void confirmStatus()}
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
