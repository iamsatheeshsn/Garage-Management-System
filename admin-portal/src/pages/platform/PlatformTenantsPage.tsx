import type { FormEvent } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import { usePlatformTenant } from '../../auth/PlatformTenantContext'
import type { Plan, PlatformTenant } from '../../api/types'
import { statusLabel, when } from '../../lib/format'
import {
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
  minLength,
  required,
  type FieldErrors,
} from '../../lib/form'
import { DEFAULT_PAGE_SIZE, paginateLocal } from '../../lib/pagination'
import { PlatformGarageDetail } from './PlatformGarageDetail'

const STATUSES = ['trial', 'active', 'past_due', 'suspended', 'cancelled', 'archived'] as const

const emptyForm = {
  slug: '',
  legal_name: '',
  trade_name: '',
  plan_code: 'starter',
  owner_name: '',
  owner_email: '',
  owner_password: '',
}

/** URL-safe slug from a display name (alpha_dash compatible). */
function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
}

/** Ensure slug is unique among existing garage slugs. */
function uniqueSlug(base: string, taken: Set<string>): string {
  const root = (base || 'garage').slice(0, 63)
  if (!taken.has(root)) return root
  let n = 2
  while (n < 1000) {
    const suffix = `-${n}`
    const candidate = `${root.slice(0, Math.max(1, 63 - suffix.length))}${suffix}`
    if (!taken.has(candidate)) return candidate
    n += 1
  }
  return `${root.slice(0, 55)}-${Date.now().toString(36)}`.slice(0, 63)
}

export function PlatformTenantsPage() {
  const api = useApi()
  const { selectedTenantUuid, setSelectedTenantUuid, reloadTenants } = usePlatformTenant()
  const { success, setSuccess } = useSuccessMessage()
  const [rows, setRows] = useState<PlatformTenant[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [editingUuid, setEditingUuid] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pendingStatus, setPendingStatus] = useState<{ tenant: PlatformTenant; status: string } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<PlatformTenant | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [slugManual, setSlugManual] = useState(false)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)

  const takenSlugs = useMemo(() => new Set(rows.map((t) => t.slug.toLowerCase())), [rows])

  async function load() {
    try {
      const [t, p] = await Promise.all([
        api.get<PlatformTenant[]>('/platform/tenants'),
        api.get<{ plans?: Plan[] } | Plan[]>('/platform/plans'),
      ])
      setRows(Array.isArray(t) ? t : [])
      const planList = Array.isArray(p) ? p : Array.isArray(p?.plans) ? p.plans : []
      setPlans(planList)
      setError(null)
      await reloadTenants()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load garages')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return rows.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false
      if (!needle) return true
      return (
        t.legal_name.toLowerCase().includes(needle) ||
        t.slug.toLowerCase().includes(needle) ||
        (t.plan?.name || '').toLowerCase().includes(needle)
      )
    })
  }, [rows, q, statusFilter])

  const { rows: pageRows, meta } = useMemo(
    () => paginateLocal(filtered, page, DEFAULT_PAGE_SIZE),
    [filtered, page],
  )

  useEffect(() => {
    setPage(1)
  }, [q, statusFilter])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length }
    for (const t of rows) c[t.status] = (c[t.status] || 0) + 1
    return c
  }, [rows])

  if (editingUuid) {
    return (
      <PlatformGarageDetail
        tenantUuid={editingUuid}
        plans={plans}
        onBack={() => {
          setEditingUuid(null)
          void load()
        }}
        onDeleted={() => {
          if (selectedTenantUuid === editingUuid) setSelectedTenantUuid(null)
          setEditingUuid(null)
          void load()
        }}
      />
    )
  }

  function openCreate() {
    setForm({
      ...emptyForm,
      plan_code: plans[0]?.code || 'starter',
    })
    setSlugManual(false)
    setFieldErrors({})
    setCreateOpen(true)
  }

  function onLegalNameChange(value: string) {
    if (slugManual) {
      setForm((f) => ({ ...f, legal_name: value }))
    } else {
      const slug = uniqueSlug(slugifyName(value), takenSlugs)
      setForm((f) => ({ ...f, legal_name: value, slug }))
    }
    setFieldErrors((f) => ({ ...f, legal_name: '', slug: slugManual ? f.slug : '' }))
  }

  function onSlugChange(value: string) {
    setSlugManual(true)
    const normalized = value
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 63)
    setForm((f) => ({ ...f, slug: normalized }))
    setFieldErrors((f) => ({ ...f, slug: '' }))
  }

  function validateCreate() {
    const slugTaken =
      form.slug && takenSlugs.has(form.slug.toLowerCase()) ? 'This slug is already in use' : null
    return collectErrors({
      legal_name: [required(form.legal_name, 'Legal name')],
      slug: [required(form.slug, 'Slug'), slugTaken],
      owner_name: [required(form.owner_name, 'Owner name')],
      owner_email: [required(form.owner_email, 'Owner email'), email(form.owner_email)],
      owner_password: [
        required(form.owner_password, 'Owner password'),
        minLength(form.owner_password, 8, 'Owner password'),
      ],
    })
  }

  async function createGarage(e: FormEvent) {
    e.preventDefault()
    const errs = validateCreate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const created = await api.post<PlatformTenant>('/platform/tenants', {
        ...form,
        trade_name: form.trade_name || null,
      })
      setCreateOpen(false)
      setForm(emptyForm)
      setFieldErrors({})
      setSuccess('Garage created successfully.')
      await load()
      if (created?.uuid) setEditingUuid(created.uuid)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Failed to create garage')
    } finally {
      setBusy(false)
    }
  }

  async function confirmStatus() {
    if (!pendingStatus) return
    setBusy(true)
    try {
      await api.patch(`/platform/tenants/${pendingStatus.tenant.uuid}/status`, {
        status: pendingStatus.status,
      })
      setPendingStatus(null)
      setSuccess('Garage status updated successfully.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Status update failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setBusy(true)
    try {
      await api.del(`/platform/tenants/${pendingDelete.uuid}`)
      if (selectedTenantUuid === pendingDelete.uuid) setSelectedTenantUuid(null)
      setPendingDelete(null)
      setSuccess('Garage deleted successfully.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete garage')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Tenant management</p>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">Garages</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Add, edit, and delete garage tenants. Use Set context to scope the Super Admin console to a garage.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/trials"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Trial accounts
            </Link>
            <Button type="button" onClick={openCreate}>
              Add garage
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="All garages" value={counts.all || 0} />
        <StatCard label="Active" value={counts.active || 0} tone="ok" />
        <StatCard label="Trial" value={counts.trial || 0} tone="brand" />
        <StatCard label="Suspended" value={counts.suspended || 0} tone="danger" />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Garage directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `Showing ${filtered.length} of ${rows.length}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-56"
            placeholder="Search name, slug, plan…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select className="w-full sm:w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </Select>
          <Button type="button" variant="secondary" onClick={openCreate}>
            Add garage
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
              {rows.length === 0 ? 'No garages yet. Add your first garage to get started.' : 'No garages match your filters.'}
            </p>
            {rows.length === 0 ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                Add garage
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table headers={['Garage', 'Slug', 'Plan', 'Trial ends', 'Status', 'Actions']}>
                {pageRows.map((t) => (
                  <tr
                    key={t.uuid}
                    className={`border-b border-line/70 last:border-0 hover:bg-surface/60 ${
                      selectedTenantUuid === t.uuid ? 'bg-orange-50/70' : ''
                    }`}
                  >
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        className="text-left font-semibold text-ink hover:text-brand hover:underline"
                        onClick={() => setEditingUuid(t.uuid)}
                      >
                        {t.legal_name}
                      </button>
                      {t.trade_name ? <p className="text-xs text-ink-muted">{t.trade_name}</p> : null}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-ink-muted">{t.slug}</td>
                    <td className="px-3 py-3 text-sm">{t.plan?.name || '—'}</td>
                    <td className="px-3 py-3 text-xs text-ink-muted">{t.trial_ends_at ? when(t.trial_ends_at) : '—'}</td>
                    <td className="px-3 py-3 align-middle">
                      <div className="flex w-[10.5rem] items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            statusTone(t.status) === 'ok'
                              ? 'bg-emerald-500'
                              : statusTone(t.status) === 'warn'
                                ? 'bg-amber-500'
                                : statusTone(t.status) === 'danger'
                                  ? 'bg-rose-500'
                                  : statusTone(t.status) === 'brand'
                                    ? 'bg-orange-500'
                                    : 'bg-slate-400'
                          }`}
                          aria-hidden
                        />
                        <Select
                          className="!w-full min-w-0 !py-1.5 text-xs"
                          value={t.status}
                          aria-label={`Status for ${t.legal_name}`}
                          onChange={(e) => {
                            if (e.target.value === t.status) return
                            setPendingStatus({ tenant: t, status: e.target.value })
                          }}
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {statusLabel(s)}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => setEditingUuid(t.uuid)}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => setSelectedTenantUuid(t.uuid)}
                        >
                          {selectedTenantUuid === t.uuid ? 'Scoped' : 'Set context'}
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => setPendingDelete(t)}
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

      <Modal open={createOpen} title="Add garage" onClose={() => setCreateOpen(false)} wide>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={createGarage} noValidate>
          <Field label="Legal name" required error={fieldErrors.legal_name}>
            <Input
              invalid={Boolean(fieldErrors.legal_name)}
              value={form.legal_name}
              onChange={(e) => onLegalNameChange(e.target.value)}
              placeholder="e.g. Acme Motors Pvt Ltd"
            />
          </Field>
          <Field label="Trade name">
            <Input value={form.trade_name} onChange={(e) => setForm({ ...form, trade_name: e.target.value })} />
          </Field>
          <Field
            label="Slug"
            required
            hint="Auto-filled from legal name; must be unique for portal URLs"
            error={fieldErrors.slug}
          >
            <Input
              invalid={Boolean(fieldErrors.slug)}
              value={form.slug}
              onChange={(e) => onSlugChange(e.target.value)}
              placeholder="acme-motors"
            />
          </Field>
          <Field label="Plan">
            <Select value={form.plan_code} onChange={(e) => setForm({ ...form, plan_code: e.target.value })}>
              {plans.map((p) => (
                <option key={p.uuid} value={p.code}>
                  {p.name}
                  {p.monthly_price != null ? ` · ${p.currency || 'INR'} ${p.monthly_price}/mo` : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Owner name" required error={fieldErrors.owner_name}>
            <Input
              invalid={Boolean(fieldErrors.owner_name)}
              value={form.owner_name}
              onChange={(e) => {
                setForm({ ...form, owner_name: e.target.value })
                setFieldErrors((f) => ({ ...f, owner_name: '' }))
              }}
            />
          </Field>
          <Field label="Owner email" required error={fieldErrors.owner_email}>
            <Input
              type="email"
              invalid={Boolean(fieldErrors.owner_email)}
              value={form.owner_email}
              onChange={(e) => {
                setForm({ ...form, owner_email: e.target.value })
                setFieldErrors((f) => ({ ...f, owner_email: '' }))
              }}
            />
          </Field>
          <Field label="Owner password" required hint="Min. 8 characters" error={fieldErrors.owner_password}>
            <Input
              type="password"
              invalid={Boolean(fieldErrors.owner_password)}
              value={form.owner_password}
              onChange={(e) => {
                setForm({ ...form, owner_password: e.target.value })
                setFieldErrors((f) => ({ ...f, owner_password: '' }))
              }}
            />
          </Field>
          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Creating…' : 'Create garage'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        title="Change garage status?"
        message={`Set “${pendingStatus?.tenant.legal_name || ''}” to ${statusLabel(pendingStatus?.status || '')}. Suspended garages lose staff access.`}
        confirmLabel="Update status"
        busy={busy}
        onClose={() => setPendingStatus(null)}
        onConfirm={confirmStatus}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete garage?"
        message={`Delete “${pendingDelete?.legal_name || ''}” (${pendingDelete?.slug || ''})? The garage will be removed from the platform directory. This cannot be undone from the UI.`}
        confirmLabel="Delete garage"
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
