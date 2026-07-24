import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, ServiceItem, WarrantyService } from '../api/types'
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
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  code: string
  name: string
  description: string
  coverage_months: string
  coverage_km: string
  service_uuid: string
  is_active: boolean
  notes: string
}

const emptyForm = (): FormState => ({
  code: '',
  name: '',
  description: '',
  coverage_months: '12',
  coverage_km: '',
  service_uuid: '',
  is_active: true,
  notes: '',
})

function coverageLabel(row: WarrantyService) {
  const parts: string[] = []
  if (row.coverage_months) parts.push(`${row.coverage_months} mo`)
  if (row.coverage_km) parts.push(`${row.coverage_km.toLocaleString()} km`)
  return parts.join(' · ') || '—'
}

export function WarrantyServicesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('work_orders.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<WarrantyService[]>([])
  const [catalogServices, setCatalogServices] = useState<ServiceItem[]>([])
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
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<WarrantyService | null>(null)
  const [pendingStatus, setPendingStatus] = useState<{ row: WarrantyService; active: boolean } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<WarrantyService | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRef.current.getPage<ServiceItem[]>('/staff/services', {
          page: 1,
          per_page: 100,
          status: 'active',
        })
        setCatalogServices(Array.isArray(res.data) ? res.data : [])
      } catch {
        /* optional */
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<WarrantyService[]>('/staff/warranty/services', {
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
        setError(e instanceof ApiError ? e.message : 'Failed to load warranty services')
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

  function openEdit(row: WarrantyService) {
    setEditing(row)
    setForm({
      code: row.code,
      name: row.name,
      description: row.description || '',
      coverage_months: row.coverage_months != null ? String(row.coverage_months) : '',
      coverage_km: row.coverage_km != null ? String(row.coverage_km) : '',
      service_uuid: row.catalog_service?.uuid || '',
      is_active: row.is_active,
      notes: row.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      code: editing ? [] : [required(form.code, 'Code')],
      name: [required(form.name, 'Name')],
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
      description: form.description.trim() || null,
      coverage_months: form.coverage_months ? Number(form.coverage_months) : null,
      coverage_km: form.coverage_km ? Number(form.coverage_km) : null,
      service_uuid: form.service_uuid || null,
      is_active: form.is_active,
      notes: form.notes.trim() || null,
    }
    try {
      if (editing) {
        await api.put(`/staff/warranty/services/${editing.uuid}`, payload)
        setSuccess(`Warranty service “${form.name.trim()}” updated.`)
      } else {
        await api.post('/staff/warranty/services', {
          ...payload,
          code: form.code.trim().toUpperCase(),
        })
        setSuccess('Warranty service created.')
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

  async function confirmStatus() {
    if (!pendingStatus || !canManage) return
    setBusy(true)
    try {
      await api.put(`/staff/warranty/services/${pendingStatus.row.uuid}`, {
        is_active: pendingStatus.active,
      })
      setSuccess(
        pendingStatus.active
          ? `“${pendingStatus.row.name}” activated.`
          : `“${pendingStatus.row.name}” deactivated.`,
      )
      setPendingStatus(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/warranty/services/${pendingDelete.uuid}`)
      setSuccess(`“${pendingDelete.name}” deleted.`)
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
        <ErrorBanner message="You need work_orders.manage to manage warranty services." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Warranty</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Coverage catalog</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Warranty services
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Define covered repairs and plans — months and kilometre limits your advisors use when opening warranty
              claims for customer vehicles.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/warranty/claims" className="font-medium text-brand hover:underline">
                Warranty claims
              </Link>
              {' · '}
              <Link to="/catalog" className="font-medium text-brand hover:underline">
                Service catalog
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Button type="button" onClick={openCreate}>
              Add warranty service
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-3">
        <Kpi label="All services" value={String(summary.total)} hint="Coverage definitions" />
        <Kpi label="Active" value={String(summary.active)} hint="Selectable on claims" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Retired coverage" />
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
              placeholder="Code or name…"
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
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-semibold">Coverage register</h2>
          <p className="text-sm text-ink-muted">
            {loading ? 'Loading…' : `${meta.total} service${meta.total === 1 ? '' : 's'}`}
          </p>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No warranty services</p>
            <p className="mt-1 text-sm text-ink-muted">Add OEM or garage coverage plans your team can claim against.</p>
            <Button className="mt-4" type="button" onClick={openCreate}>
              Add warranty service
            </Button>
          </div>
        ) : (
          <>
            <Table headers={['Code', 'Name', 'Coverage', 'Linked service', 'Claims', 'Status', '']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5 font-semibold">{row.code}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{row.name}</p>
                    {row.description ? (
                      <p className="text-xs text-ink-muted line-clamp-1">{row.description}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 text-sm">{coverageLabel(row)}</td>
                  <td className="px-3 py-2.5 text-sm text-ink-muted">
                    {row.catalog_service ? row.catalog_service.code : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-sm">{row.claims_count ?? 0}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={row.is_active ? 'ok' : 'neutral'}>{row.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openEdit(row)}>
                        Edit
                      </Button>
                      <Button
                        className="!px-2 !py-1 text-xs"
                        variant="ghost"
                        onClick={() => setPendingStatus({ row, active: !row.is_active })}
                      >
                        {row.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                      {(row.claims_count ?? 0) === 0 ? (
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
        title={editing ? `Edit · ${editing.code}` : 'New warranty service'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSave} noValidate>
          {!editing ? (
            <Field label="Code" required error={fieldErrors.code}>
              <Input
                invalid={Boolean(fieldErrors.code)}
                placeholder="e.g. OEM-ENG"
                value={form.code}
                onChange={(e) => {
                  setForm({ ...form, code: e.target.value })
                  setFieldErrors((f) => ({ ...f, code: '' }))
                }}
              />
            </Field>
          ) : (
            <p className="md:col-span-2 text-sm text-ink-muted">
              Code: <strong>{editing.code}</strong>
            </p>
          )}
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
          <Field label="Coverage months">
            <Input
              type="number"
              min={1}
              max={120}
              value={form.coverage_months}
              onChange={(e) => setForm({ ...form, coverage_months: e.target.value })}
            />
          </Field>
          <Field label="Coverage km">
            <Input
              type="number"
              min={1}
              value={form.coverage_km}
              onChange={(e) => setForm({ ...form, coverage_km: e.target.value })}
            />
          </Field>
          <div className="md:col-span-2">
            <Field label="Linked catalog service" hint="Optional — map to a billable service item.">
              <Select
                value={form.service_uuid}
                onChange={(e) => setForm({ ...form, service_uuid: e.target.value })}
              >
                <option value="">None</option>
                {catalogServices.map((s) => (
                  <option key={s.uuid} value={s.uuid}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Description">
              <TextArea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Internal notes">
              <TextArea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Active — available when filing claims
          </label>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create service'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        title={pendingStatus?.active ? 'Activate warranty service?' : 'Deactivate warranty service?'}
        message={
          pendingStatus?.active
            ? `“${pendingStatus.row.name}” will be selectable on new claims.`
            : `“${pendingStatus?.row.name || ''}” will be hidden from new claims.`
        }
        confirmLabel={pendingStatus?.active ? 'Activate' : 'Deactivate'}
        busy={busy}
        onClose={() => setPendingStatus(null)}
        onConfirm={() => void confirmStatus()}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete warranty service?"
        message={`Permanently remove “${pendingDelete?.name || ''}”? Only services with no claims can be deleted.`}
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
