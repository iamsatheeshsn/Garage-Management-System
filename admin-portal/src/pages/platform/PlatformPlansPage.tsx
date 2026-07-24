import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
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
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../../lib/form'
import { money } from '../../lib/format'
import { DEFAULT_PAGE_SIZE, paginateLocal } from '../../lib/pagination'

type PlanEntitlement = { feature_key: string; is_enabled: boolean; limit_value?: number | null }

type PlanRow = {
  uuid: string
  code: string
  name: string
  max_branches: number
  max_users: number
  max_storage_mb: number
  is_active: boolean
  monthly_price?: number | null
  currency?: string
  garages_count?: number
  entitlements: PlanEntitlement[]
}

type FeatureCatalogItem = { feature_key: string; label: string }

type PlansPayload = {
  summary: {
    plans_total: number
    plans_active: number
    plans_inactive: number
    garages_on_plans: number
  }
  feature_catalog: FeatureCatalogItem[]
  plans: PlanRow[]
}

const emptyForm = {
  code: '',
  name: '',
  max_branches: '1',
  max_users: '10',
  max_storage_mb: '2048',
  monthly_price: '0',
  currency: 'INR',
  is_active: true,
  entitlements: {} as Record<string, boolean>,
}

const CURRENCIES = ['INR', 'USD', 'AED', 'EUR', 'GBP']

function featureLabel(key: string) {
  return key.replaceAll('.', ' · ').replaceAll('_', ' ')
}

export function PlatformPlansPage() {
  const api = useApi()
  const { success, setSuccess } = useSuccessMessage()
  const [payload, setPayload] = useState<PlansPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PlanRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<PlanRow | null>(null)
  const [pendingToggle, setPendingToggle] = useState<PlanRow | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [page, setPage] = useState(1)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const d = await api.get<PlansPayload>('/platform/plans', { include_inactive: 1 })
      setPayload(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load plans')
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    void load()
  }, [load])

  const catalog = payload?.feature_catalog?.length
    ? payload.feature_catalog
    : [
        'inventory.transfers',
        'billing.cashier_sessions',
        'notifications.sms',
        'reports.advanced',
        'multi_currency',
      ].map((feature_key) => ({ feature_key, label: featureLabel(feature_key) }))

  const plans = payload?.plans || []
  const summary = payload?.summary

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return plans.filter((p) => {
      if (statusFilter === 'active' && !p.is_active) return false
      if (statusFilter === 'inactive' && p.is_active) return false
      if (!needle) return true
      return (
        p.name.toLowerCase().includes(needle) ||
        p.code.toLowerCase().includes(needle) ||
        p.entitlements.some((e) => e.is_enabled && e.feature_key.toLowerCase().includes(needle))
      )
    })
  }, [plans, q, statusFilter])

  const { rows: pageRows, meta } = useMemo(
    () => paginateLocal(filtered, page, DEFAULT_PAGE_SIZE),
    [filtered, page],
  )

  useEffect(() => {
    setPage(1)
  }, [q, statusFilter])

  function openCreate() {
    setEditing(null)
    setFieldErrors({})
    const entitlements: Record<string, boolean> = {}
    for (const f of catalog) entitlements[f.feature_key] = false
    setForm({ ...emptyForm, entitlements })
    setOpen(true)
  }

  function openEdit(p: PlanRow) {
    setEditing(p)
    setFieldErrors({})
    const entitlements: Record<string, boolean> = {}
    for (const f of catalog) {
      entitlements[f.feature_key] = p.entitlements.some((e) => e.feature_key === f.feature_key && e.is_enabled)
    }
    setForm({
      code: p.code,
      name: p.name,
      max_branches: String(p.max_branches ?? 1),
      max_users: String(p.max_users ?? 10),
      max_storage_mb: String(p.max_storage_mb ?? 2048),
      monthly_price: String(p.monthly_price ?? 0),
      currency: p.currency || 'INR',
      is_active: p.is_active,
      entitlements,
    })
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      name: [required(form.name, 'Name')],
      code: editing ? [] : [required(form.code, 'Code')],
      max_branches: [required(form.max_branches, 'Max branches')],
      max_users: [required(form.max_users, 'Max users')],
      max_storage_mb: [required(form.max_storage_mb, 'Storage')],
    })
  }

  function entitlementPayload() {
    return catalog.map((f) => ({
      feature_key: f.feature_key,
      is_enabled: Boolean(form.entitlements[f.feature_key]),
    }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    setError(null)
    try {
      const body = {
        name: form.name,
        max_branches: Number(form.max_branches),
        max_users: Number(form.max_users),
        max_storage_mb: Number(form.max_storage_mb),
        monthly_price: Number(form.monthly_price || 0),
        currency: form.currency,
        is_active: form.is_active,
        entitlements: entitlementPayload(),
        ...(editing ? {} : { code: form.code.trim().toLowerCase() }),
      }
      if (editing) {
        await api.put(`/platform/plans/${editing.uuid}`, body)
        setSuccess('Plan updated successfully.')
      } else {
        await api.post('/platform/plans', body)
        setSuccess('Plan created successfully.')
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

  async function confirmToggle() {
    if (!pendingToggle) return
    setBusy(true)
    try {
      await api.put(`/platform/plans/${pendingToggle.uuid}`, { is_active: !pendingToggle.is_active })
      setSuccess(pendingToggle.is_active ? 'Plan deactivated.' : 'Plan activated.')
      setPendingToggle(null)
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
      await api.del(`/platform/plans/${pendingDelete.uuid}`)
      setPendingDelete(null)
      setSuccess('Plan deleted successfully.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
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
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Subscription Plans
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Define commercial packages for garages — pricing, seat limits, storage, and feature entitlements used
              when provisioning tenants.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/tenants"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Garages
            </Link>
            <Button type="button" onClick={openCreate}>
              Add plan
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total plans" value={summary?.plans_total ?? plans.length} />
        <StatCard label="Active" value={summary?.plans_active ?? plans.filter((p) => p.is_active).length} tone="ok" />
        <StatCard
          label="Inactive"
          value={summary?.plans_inactive ?? plans.filter((p) => !p.is_active).length}
          tone="danger"
        />
        <StatCard label="Garages assigned" value={summary?.garages_on_plans ?? 0} tone="brand" />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Plan catalog</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `Showing ${filtered.length} of ${plans.length}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-52"
            placeholder="Search plan or feature…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select
            className="w-full sm:w-36"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <Button type="button" variant="secondary" onClick={openCreate}>
            Add plan
          </Button>
        </div>

        {loading ? (
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-ink-muted">
              {plans.length === 0 ? 'No plans yet. Create a subscription plan to get started.' : 'No plans match your filters.'}
            </p>
            {plans.length === 0 ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                Add plan
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table headers={['Plan', 'Price', 'Limits', 'Features', 'Garages', 'Status', 'Actions']}>
                {pageRows.map((p) => {
                  const enabled = p.entitlements.filter((e) => e.is_enabled)
                  return (
                    <tr key={p.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                      <td className="px-3 py-3">
                        <p className="font-semibold text-ink">{p.name}</p>
                        <p className="font-mono text-[11px] text-ink-muted">{p.code}</p>
                      </td>
                      <td className="px-3 py-3 text-sm font-semibold tabular-nums">
                        {money(p.monthly_price ?? 0, p.currency || 'INR')}
                        <span className="text-xs font-medium text-ink-muted">/mo</span>
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-muted">
                        <p>{p.max_branches} branches</p>
                        <p>{p.max_users} users</p>
                        <p>{p.max_storage_mb} MB</p>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex max-w-xs flex-wrap gap-1">
                          {enabled.length === 0 ? (
                            <span className="text-xs text-ink-muted">Core only</span>
                          ) : (
                            enabled.slice(0, 4).map((e) => (
                              <Badge key={e.feature_key} tone="brand" className="!normal-case">
                                {featureLabel(e.feature_key)}
                              </Badge>
                            ))
                          )}
                          {enabled.length > 4 ? (
                            <span className="text-xs text-ink-muted">+{enabled.length - 4}</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums">{p.garages_count ?? 0}</td>
                      <td className="px-3 py-3">
                        <Badge tone={p.is_active ? 'ok' : 'neutral'}>{p.is_active ? 'Active' : 'Inactive'}</Badge>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            variant="secondary"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => openEdit(p)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            disabled={busy}
                          onClick={() => setPendingToggle(p)}
                        >
                          {p.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            disabled={(p.garages_count || 0) > 0}
                            title={
                              (p.garages_count || 0) > 0
                                ? 'Reassign or remove garages before deleting this plan'
                                : 'Delete plan'
                            }
                            onClick={() => setPendingDelete(p)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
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

      <Modal open={open} title={editing ? 'Edit plan' : 'Add plan'} onClose={() => setOpen(false)} wide>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSubmit} noValidate>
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
          <Field label="Code" required={!editing} hint={editing ? 'Code cannot be changed here' : 'Unique slug'} error={fieldErrors.code}>
            <Input
              invalid={Boolean(fieldErrors.code)}
              value={form.code}
              disabled={Boolean(editing)}
              onChange={(e) => {
                setForm({ ...form, code: e.target.value.toLowerCase().replace(/\s+/g, '_') })
                setFieldErrors((f) => ({ ...f, code: '' }))
              }}
            />
          </Field>
          <Field label="Monthly price" error={fieldErrors.monthly_price}>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.monthly_price}
              onChange={(e) => setForm({ ...form, monthly_price: e.target.value })}
            />
          </Field>
          <Field label="Currency">
            <Select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Max branches" required error={fieldErrors.max_branches}>
            <Input
              type="number"
              min={1}
              invalid={Boolean(fieldErrors.max_branches)}
              value={form.max_branches}
              onChange={(e) => {
                setForm({ ...form, max_branches: e.target.value })
                setFieldErrors((f) => ({ ...f, max_branches: '' }))
              }}
            />
          </Field>
          <Field label="Max users" required error={fieldErrors.max_users}>
            <Input
              type="number"
              min={1}
              invalid={Boolean(fieldErrors.max_users)}
              value={form.max_users}
              onChange={(e) => {
                setForm({ ...form, max_users: e.target.value })
                setFieldErrors((f) => ({ ...f, max_users: '' }))
              }}
            />
          </Field>
          <Field label="Storage (MB)" required error={fieldErrors.max_storage_mb}>
            <Input
              type="number"
              min={1}
              invalid={Boolean(fieldErrors.max_storage_mb)}
              value={form.max_storage_mb}
              onChange={(e) => {
                setForm({ ...form, max_storage_mb: e.target.value })
                setFieldErrors((f) => ({ ...f, max_storage_mb: '' }))
              }}
            />
          </Field>
          <Field label="Status">
            <Select
              value={form.is_active ? 'active' : 'inactive'}
              onChange={(e) => setForm({ ...form, is_active: e.target.value === 'active' })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>

          <div className="md:col-span-2 rounded-xl border border-line bg-surface/50 p-4">
            <p className="text-sm font-semibold text-ink">Feature entitlements</p>
            <p className="mt-0.5 text-xs text-ink-muted">Toggle modules included with this plan</p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {catalog.map((f) => (
                <li key={f.feature_key}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-line text-brand"
                      checked={Boolean(form.entitlements[f.feature_key])}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          entitlements: { ...form.entitlements, [f.feature_key]: e.target.checked },
                        })
                      }
                    />
                    <span className="capitalize">{f.label || featureLabel(f.feature_key)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create plan'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={pendingToggle?.is_active ? 'Deactivate plan?' : 'Activate plan?'}
        message={
          pendingToggle?.is_active
            ? `Deactivate “${pendingToggle?.name || ''}”? It will be hidden from new garage assignments.`
            : `Activate “${pendingToggle?.name || ''}” so it can be assigned to garages.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        busy={busy}
        onClose={() => setPendingToggle(null)}
        onConfirm={confirmToggle}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete plan?"
        message={`Delete “${pendingDelete?.name || ''}” (${pendingDelete?.code || ''})? This cannot be undone.`}
        confirmLabel="Delete plan"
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
