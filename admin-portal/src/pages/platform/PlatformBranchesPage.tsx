import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import type { PlatformTenant } from '../../api/types'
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
  statusTone,
  SuccessBanner,
  Table,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import {
  collectErrors,
  email,
  hasErrors,
  mapApiFieldErrors,
  required,
  type FieldErrors,
} from '../../lib/form'
import { statusLabel } from '../../lib/format'
import { DEFAULT_PAGE_SIZE, paginateLocal } from '../../lib/pagination'

type PlatformBranch = {
  uuid: string
  code: string
  name: string
  status: string
  phone?: string | null
  email?: string | null
  address_line1?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
  country_code?: string | null
  timezone?: string | null
  tenant?: {
    uuid: string
    slug: string
    legal_name: string
    plan?: { code: string; name: string } | null
  } | null
}

type BranchesPayload = {
  scope?: { mode: string; uuid?: string | null; slug?: string | null; legal_name?: string | null }
  summary: {
    branches_total: number
    branches_active: number
    branches_inactive: number
    garages_with_branches: number
  }
  branches: PlatformBranch[]
}

const emptyForm = {
  tenant_uuid: '',
  code: '',
  name: '',
  phone: '',
  email: '',
  city: '',
  address_line1: '',
  timezone: 'Asia/Kolkata',
  status: 'active',
}

const TIMEZONES = ['UTC', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'America/New_York']

export function PlatformBranchesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { selectedTenantUuid, selectedTenant, setSelectedTenantUuid, tenantQuery, tenants, reloadTenants } =
    usePlatformTenant()
  const tenantQueryRef = useRef(tenantQuery)
  tenantQueryRef.current = tenantQuery
  const { success, setSuccess } = useSuccessMessage()

  const [data, setData] = useState<BranchesPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PlatformBranch | null>(null)
  const [pendingDelete, setPendingDelete] = useState<PlatformBranch | null>(null)
  const [pendingStatus, setPendingStatus] = useState<{
    branch: PlatformBranch
    status: 'active' | 'inactive'
  } | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [page, setPage] = useState(1)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const d = await apiRef.current.get<BranchesPayload>('/platform/branches', tenantQueryRef.current)
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load branches')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, selectedTenantUuid])

  useEffect(() => {
    if (tenants.length === 0) void reloadTenants()
  }, [])

  const rows = data?.branches || []
  const summary = data?.summary
  const scoped = Boolean(selectedTenant)

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return rows.filter((b) => {
      if (statusFilter && b.status !== statusFilter) return false
      if (!needle) return true
      return (
        b.name.toLowerCase().includes(needle) ||
        b.code.toLowerCase().includes(needle) ||
        (b.city || '').toLowerCase().includes(needle) ||
        (b.tenant?.legal_name || '').toLowerCase().includes(needle) ||
        (b.tenant?.slug || '').toLowerCase().includes(needle)
      )
    })
  }, [rows, q, statusFilter])

  const { rows: pageRows, meta } = useMemo(
    () => paginateLocal(filtered, page, DEFAULT_PAGE_SIZE),
    [filtered, page],
  )

  useEffect(() => {
    setPage(1)
  }, [q, statusFilter, selectedTenantUuid])

  const subtitle = selectedTenant
    ? `Manage workshop locations for ${selectedTenant.legal_name} — add, edit, or deactivate branches within plan limits.`
    : 'Manage workshop locations across all garages — add, edit, and deactivate branches platform-wide.'

  function openCreate() {
    setEditing(null)
    setFieldErrors({})
    setForm({
      ...emptyForm,
      tenant_uuid: selectedTenantUuid || tenants[0]?.uuid || '',
    })
    setOpen(true)
  }

  function openEdit(b: PlatformBranch) {
    setEditing(b)
    setFieldErrors({})
    setForm({
      tenant_uuid: b.tenant?.uuid || '',
      code: b.code,
      name: b.name,
      phone: b.phone || '',
      email: b.email || '',
      city: b.city || '',
      address_line1: b.address_line1 || '',
      timezone: b.timezone || 'Asia/Kolkata',
      status: b.status || 'active',
    })
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      tenant_uuid: editing ? [] : [required(form.tenant_uuid, 'Garage')],
      code: editing ? [] : [required(form.code, 'Code')],
      name: [required(form.name, 'Name')],
      email: form.email ? [email(form.email)] : [],
    })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    setError(null)
    try {
      if (editing) {
        await api.put(`/platform/branches/${editing.uuid}`, {
          name: form.name,
          phone: form.phone || null,
          email: form.email || null,
          city: form.city || null,
          address_line1: form.address_line1 || null,
          timezone: form.timezone || null,
          status: form.status,
        })
        setSuccess('Branch updated successfully.')
      } else {
        await api.post('/platform/branches', {
          tenant_uuid: form.tenant_uuid,
          code: form.code.trim().toUpperCase(),
          name: form.name,
          phone: form.phone || null,
          email: form.email || null,
          city: form.city || null,
          address_line1: form.address_line1 || null,
          timezone: form.timezone || null,
          status: form.status,
        })
        setSuccess('Branch created successfully.')
      }
      setOpen(false)
      setEditing(null)
      await load()
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError(editing ? 'Update failed' : 'Create failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setBusy(true)
    try {
      await api.del(`/platform/branches/${pendingDelete.uuid}`)
      setPendingDelete(null)
      setSuccess('Branch deleted successfully.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmStatus() {
    if (!pendingStatus) return
    setBusy(true)
    try {
      await api.put(`/platform/branches/${pendingStatus.branch.uuid}`, { status: pendingStatus.status })
      setSuccess(pendingStatus.status === 'active' ? 'Branch activated.' : 'Branch deactivated.')
      setPendingStatus(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Status update failed')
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Tenant management</p>
              {scoped ? (
                <Badge tone="brand">{selectedTenant?.slug}</Badge>
              ) : (
                <Badge tone="neutral">All garages</Badge>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">Branches</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/tenants"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Garages
            </Link>
            <Button type="button" onClick={openCreate} disabled={tenants.length === 0}>
              Add branch
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total branches" value={summary?.branches_total ?? 0} />
        <StatCard label="Active" value={summary?.branches_active ?? 0} tone="ok" />
        <StatCard label="Inactive" value={summary?.branches_inactive ?? 0} tone="danger" />
        <StatCard label="Garages covered" value={summary?.garages_with_branches ?? 0} tone="brand" />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Branch directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `Showing ${filtered.length} of ${rows.length}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-56"
            placeholder="Search branch, garage, city…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select className="w-full sm:w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <Button type="button" variant="secondary" onClick={openCreate} disabled={tenants.length === 0}>
            Add branch
          </Button>
        </div>

        {loading ? (
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-ink-muted">
              {rows.length === 0
                ? scoped
                  ? 'This garage has no branches yet.'
                  : 'No branches found. Add a branch to a garage to get started.'
                : 'No branches match your filters.'}
            </p>
            {rows.length === 0 ? (
              <Button type="button" className="mt-4" onClick={openCreate} disabled={tenants.length === 0}>
                Add branch
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table headers={['Branch', 'Garage', 'Location', 'Status', 'Actions']}>
                {pageRows.map((b) => (
                  <tr key={b.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                    <td className="px-3 py-3">
                      <p className="font-semibold text-ink">{b.name}</p>
                      <p className="font-mono text-[11px] text-ink-muted">{b.code}</p>
                    </td>
                    <td className="px-3 py-3">
                      {b.tenant ? (
                        <button
                          type="button"
                          className="text-left text-sm font-semibold text-ink hover:text-brand hover:underline"
                          onClick={() => setSelectedTenantUuid(b.tenant!.uuid)}
                        >
                          {b.tenant.legal_name}
                        </button>
                      ) : (
                        '—'
                      )}
                      <p className="font-mono text-[11px] text-ink-muted">{b.tenant?.slug || ''}</p>
                    </td>
                    <td className="px-3 py-3 text-sm text-ink-muted">
                      {[b.city, b.state].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => openEdit(b)}
                        >
                          Edit
                        </Button>
                        {b.status === 'active' ? (
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            disabled={busy}
                          onClick={() => setPendingStatus({ branch: b, status: 'inactive' })}
                        >
                          Deactivate
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-2.5 !py-1.5 !text-xs"
                          disabled={busy}
                          onClick={() => setPendingStatus({ branch: b, status: 'active' })}
                        >
                          Activate
                        </Button>
                      )}
                        <Button
                          type="button"
                          variant="danger"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => setPendingDelete(b)}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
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

      <Modal open={open} title={editing ? 'Edit branch' : 'Add branch'} onClose={() => setOpen(false)} wide>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSubmit} noValidate>
          {!editing ? (
            <Field label="Garage" required error={fieldErrors.tenant_uuid}>
              <Select
                invalid={Boolean(fieldErrors.tenant_uuid)}
                value={form.tenant_uuid}
                onChange={(e) => {
                  setForm({ ...form, tenant_uuid: e.target.value })
                  setFieldErrors((f) => ({ ...f, tenant_uuid: '' }))
                }}
              >
                <option value="">Select garage…</option>
                {tenants.map((t: PlatformTenant) => (
                  <option key={t.uuid} value={t.uuid}>
                    {t.legal_name} ({t.slug})
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="Garage">
              <Input value={editing.tenant ? `${editing.tenant.legal_name} (${editing.tenant.slug})` : '—'} disabled />
            </Field>
          )}
          <Field label="Code" required={!editing} hint={editing ? 'Code cannot be changed' : 'Unique per garage'} error={fieldErrors.code}>
            <Input
              invalid={Boolean(fieldErrors.code)}
              value={form.code}
              disabled={Boolean(editing)}
              onChange={(e) => {
                setForm({ ...form, code: e.target.value.toUpperCase() })
                setFieldErrors((f) => ({ ...f, code: '' }))
              }}
            />
          </Field>
          <Field label="Name" required error={fieldErrors.name}>
            <Input
              invalid={Boolean(fieldErrors.name)}
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value })
                setFieldErrors((f) => ({ ...f, name: '' }))
              }}
            />
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Email" error={fieldErrors.email}>
            <Input
              type="email"
              invalid={Boolean(fieldErrors.email)}
              value={form.email}
              onChange={(e) => {
                setForm({ ...form, email: e.target.value })
                setFieldErrors((f) => ({ ...f, email: '' }))
              }}
            />
          </Field>
          <Field label="City">
            <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </Field>
          <Field label="Timezone">
            <Select value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Address">
            <Input
              value={form.address_line1}
              onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
            />
          </Field>
          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create branch'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        title={pendingStatus?.status === 'active' ? 'Activate branch?' : 'Deactivate branch?'}
        message={
          pendingStatus?.status === 'active'
            ? `Activate “${pendingStatus?.branch.code || ''} — ${pendingStatus?.branch.name || ''}”?`
            : `Deactivate “${pendingStatus?.branch.code || ''} — ${pendingStatus?.branch.name || ''}”? Staff may lose access to this location.`
        }
        confirmLabel={pendingStatus?.status === 'active' ? 'Activate' : 'Deactivate'}
        busy={busy}
        onClose={() => setPendingStatus(null)}
        onConfirm={confirmStatus}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete branch?"
        message={`Delete “${pendingDelete?.code || ''} — ${pendingDelete?.name || ''}”? Staff assigned only to this branch may lose access.`}
        confirmLabel="Delete branch"
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

function StatCard({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: number
  tone?: 'neutral' | 'ok' | 'brand' | 'danger'
}) {
  const bar =
    tone === 'ok'
      ? 'from-emerald-500 to-emerald-700'
      : tone === 'brand'
        ? 'from-brand to-brand-deep'
        : tone === 'danger'
          ? 'from-rose-500 to-rose-700'
          : 'from-brand to-brand-deep'

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${bar}`} />
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-3xl font-bold tabular-nums">{value}</p>
    </div>
  )
}
