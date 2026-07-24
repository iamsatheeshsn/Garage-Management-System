import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { BranchRef, PageMeta } from '../api/types'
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
  statusTone,
  SuccessBanner,
  Table,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, email, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { statusLabel } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type BranchRow = BranchRef & {
  phone?: string | null
  email?: string | null
  address_line1?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
  country_code?: string | null
  timezone?: string | null
}

type FormState = {
  code: string
  name: string
  phone: string
  email: string
  address_line1: string
  city: string
  state: string
  postal_code: string
  timezone: string
}

const emptyForm = (): FormState => ({
  code: '',
  name: '',
  phone: '',
  email: '',
  address_line1: '',
  city: '',
  state: '',
  postal_code: '',
  timezone: '',
})

const TIMEZONES = [
  '',
  'UTC',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'Australia/Sydney',
]

export function BranchesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('branches.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<BranchRow[]>([])
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0 })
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
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<BranchRow | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [pendingDeactivate, setPendingDeactivate] = useState<BranchRow | null>(null)
  const [pendingActivate, setPendingActivate] = useState<BranchRow | null>(null)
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
        const res = await apiRef.current.getPage<BranchRow[]>('/staff/branches', {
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
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load branches')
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

  function openEdit(b: BranchRow) {
    setEditing(b)
    setForm({
      code: b.code,
      name: b.name,
      phone: b.phone || '',
      email: b.email || '',
      address_line1: b.address_line1 || '',
      city: b.city || '',
      state: b.state || '',
      postal_code: b.postal_code || '',
      timezone: b.timezone || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      ...(editing ? {} : { code: [required(form.code, 'Code')] }),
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
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address_line1: form.address_line1.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        postal_code: form.postal_code.trim() || null,
        timezone: form.timezone.trim() || null,
      }
      if (editing) {
        await api.put(`/staff/branches/${editing.uuid}`, payload)
      } else {
        await api.post('/staff/branches', {
          ...payload,
          code: form.code.trim().toUpperCase(),
        })
      }
      setOpen(false)
      setEditing(null)
      setForm(emptyForm())
      setFieldErrors({})
      setSuccess(editing ? 'Branch updated successfully.' : 'Branch created successfully.')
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

  async function setStatus(b: BranchRow, status: 'active' | 'inactive') {
    await api.put(`/staff/branches/${b.uuid}`, { status })
    setSuccess(status === 'active' ? 'Branch activated successfully.' : 'Branch deactivated successfully.')
    await load(page)
  }

  async function confirmActivate() {
    if (!pendingActivate) return
    setBusy(true)
    try {
      await setStatus(pendingActivate, 'active')
      setPendingActivate(null)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Status update failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDeactivate() {
    if (!pendingDeactivate) return
    setBusy(true)
    try {
      await setStatus(pendingDeactivate, 'inactive')
      setPendingDeactivate(null)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Status update failed')
    } finally {
      setBusy(false)
    }
  }

  function resetFilters() {
    setStatusFilter('')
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Business</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Locations</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Branch Management
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Locations under this garage tenant — create, edit, and activate workshop sites used for scheduling,
              stock, and job cards.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/settings/garage"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Garage profile
            </Link>
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canManage ? (
              <Button type="button" onClick={openCreate}>
                New branch
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Total locations" value={String(summary.total)} hint="All branches on this garage" />
        <Kpi label="Active" value={String(summary.active)} hint="Open for operations" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Paused locations" tone="warn" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Code, name, city, phone…"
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
            <h2 className="font-display text-lg font-semibold">Locations</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} branch${meta.total === 1 ? '' : 'es'}`}
            </p>
          </div>
          {!canManage ? (
            <p className="text-xs text-ink-muted">You need branches.manage to create or edit locations.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No branches found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || statusFilter
                ? 'Try adjusting filters, or reset to see all locations.'
                : canManage
                  ? 'Add your first workshop location to start scheduling and stocking.'
                  : 'Ask an owner to provision a branch.'}
            </p>
            {canManage && !q && !statusFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                New branch
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Code', 'Name', 'Contact', 'Location', 'Status', '']}>
              {rows.map((b) => (
                <tr key={b.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 font-mono text-xs font-semibold">{b.code}</td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{b.name}</p>
                    {b.timezone ? <p className="text-[11px] text-ink-muted">{b.timezone}</p> : null}
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">
                    <p>{b.phone || '—'}</p>
                    {b.email ? <p className="text-[11px]">{b.email}</p> : null}
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">
                    <p>{[b.city, b.state].filter(Boolean).join(', ') || '—'}</p>
                    {b.address_line1 ? <p className="text-[11px]">{b.address_line1}</p> : null}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={statusTone(b.status || 'active')}>{statusLabel(b.status || 'active')}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    {canManage ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => openEdit(b)}
                        >
                          Edit
                        </Button>
                        {b.status === 'inactive' ? (
                          <Button
                            type="button"
                            variant="secondary"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingActivate(b)}
                          >
                            Activate
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingDeactivate(b)}
                          >
                            Deactivate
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
        title={editing ? `Edit ${editing.code}` : 'New branch'}
        onClose={() => {
          if (busy) return
          setOpen(false)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={onSave} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            {!editing ? (
              <Field label="Code" required error={fieldErrors.code} hint="Short unique code, e.g. HQ or NORTH">
                <Input
                  disabled={busy}
                  invalid={Boolean(fieldErrors.code)}
                  value={form.code}
                  onChange={(e) => {
                    setForm({ ...form, code: e.target.value })
                    setFieldErrors((f) => ({ ...f, code: '' }))
                  }}
                />
              </Field>
            ) : (
              <Field label="Code">
                <Input disabled value={form.code} />
              </Field>
            )}
            <Field label="Name" required error={fieldErrors.name}>
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.name)}
                value={form.name}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value })
                  setFieldErrors((f) => ({ ...f, name: '' }))
                }}
              />
            </Field>
            <Field label="Phone" error={fieldErrors.phone}>
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.phone)}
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
                onChange={(e) => {
                  setForm({ ...form, email: e.target.value })
                  setFieldErrors((f) => ({ ...f, email: '' }))
                }}
              />
            </Field>
            <Field label="Address">
              <Input
                disabled={busy}
                value={form.address_line1}
                onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
              />
            </Field>
            <Field label="City">
              <Input disabled={busy} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </Field>
            <Field label="State / region">
              <Input
                disabled={busy}
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
              />
            </Field>
            <Field label="Postal code">
              <Input
                disabled={busy}
                value={form.postal_code}
                onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
              />
            </Field>
            <Field label="Timezone">
              <Select
                disabled={busy}
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              >
                <option value="">Use garage default</option>
                {TIMEZONES.filter(Boolean).map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
                {form.timezone && !TIMEZONES.includes(form.timezone) ? (
                  <option value={form.timezone}>{form.timezone}</option>
                ) : null}
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create branch'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingActivate)}
        title="Activate branch?"
        message={`Activate “${pendingActivate?.code || ''} — ${pendingActivate?.name || ''}” so staff can use it for jobs and stock?`}
        confirmLabel="Activate"
        busy={busy}
        onClose={() => setPendingActivate(null)}
        onConfirm={confirmActivate}
      />

      <ConfirmDialog
        open={Boolean(pendingDeactivate)}
        title="Deactivate branch?"
        message={`“${pendingDeactivate?.code || ''} — ${pendingDeactivate?.name || ''}” will be marked inactive. Staff assigned only to this branch may lose access.`}
        confirmLabel="Deactivate"
        busy={busy}
        onClose={() => setPendingDeactivate(null)}
        onConfirm={confirmDeactivate}
      />
    </div>
  )
}

function Kpi({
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
