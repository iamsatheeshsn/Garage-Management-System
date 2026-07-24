import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta } from '../api/types'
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

type CategoryRow = {
  uuid: string
  code: string
  name: string
  description?: string | null
  is_active: boolean
  sort_order: number
  service_count: number
}

const emptyForm = () => ({
  code: '',
  name: '',
  description: '',
  is_active: true,
  sort_order: '0',
})

export function ServiceCategoriesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('tenants.settings')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<CategoryRow[]>([])
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0 })
  const [meta, setMeta] = useState<PageMeta>({ current_page: 1, last_page: 1, total: 0, per_page: DEFAULT_PAGE_SIZE })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<CategoryRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<CategoryRow | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [form, setForm] = useState(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<CategoryRow[]>('/staff/service-categories', {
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
        setError(e instanceof ApiError ? e.message : 'Failed to load categories')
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
    setOpen(true)
  }

  function openEdit(row: CategoryRow) {
    setEditing(row)
    setForm({
      code: row.code,
      name: row.name,
      description: row.description || '',
      is_active: row.is_active,
      sort_order: String(row.sort_order ?? 0),
    })
    setFieldErrors({})
    setOpen(true)
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = collectErrors({
      code: [required(form.code, 'Code')],
      name: [required(form.name, 'Name')],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description.trim() || null,
        is_active: form.is_active,
        sort_order: Number(form.sort_order) || 0,
      }
      if (editing) {
        await api.put(`/staff/service-categories/${editing.uuid}`, payload)
        setSuccess(`Category “${payload.name}” updated.`)
      } else {
        await api.post('/staff/service-categories', payload)
        setSuccess(`Category “${payload.name}” created.`)
      }
      setOpen(false)
      setEditing(null)
      await load(page)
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
    if (!pendingDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/service-categories/${pendingDelete.uuid}`)
      setSuccess(`Category “${pendingDelete.name}” deleted.`)
      setPendingDelete(null)
      await load(1)
      setPage(1)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Delete failed')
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Service management</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Categories</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Service categories
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Organize labor and services into categories — labor, maintenance, diagnostics — for cleaner price books
              and reporting.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Link to="/labor-charges">
              <Button type="button" variant="ghost">Labor charges</Button>
            </Link>
            {canManage ? (
              <Button type="button" onClick={openCreate}>New category</Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Total" value={String(summary.total)} hint="All categories" />
        <Kpi label="Active" value={String(summary.active)} hint="In use" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Archived" />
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
            <Input className="w-56" placeholder="Name or code…" value={qDraft} onChange={(e) => setQDraft(e.target.value)} />
          </div>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-semibold">Category list</h2>
          <p className="text-sm text-ink-muted">{loading ? 'Loading…' : `${meta.total} categor${meta.total === 1 ? 'y' : 'ies'}`}</p>
        </div>
        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold">No categories</p>
            <p className="mt-1 text-sm text-ink-muted">Create categories to group labor charges.</p>
          </div>
        ) : (
          <>
            <Table headers={['Category', 'Services', 'Status', '']}>
              {rows.map((c) => (
                <tr key={c.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-[11px] text-ink-muted">
                      <span className="font-mono">{c.code}</span>
                      {c.description ? ` · ${c.description}` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-sm font-semibold">{c.service_count}</td>
                  <td className="px-3 py-3">
                    <Badge tone={c.is_active ? 'ok' : 'neutral'}>{c.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    {canManage ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button type="button" variant="secondary" className="!px-2.5 !py-1.5 !text-xs" onClick={() => openEdit(c)}>
                          Edit
                        </Button>
                        <Button type="button" variant="danger" className="!px-2.5 !py-1.5 !text-xs" onClick={() => setPendingDelete(c)}>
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
              disabled={loading}
            />
          </>
        )}
      </Panel>

      <Modal
        open={open}
        title={editing ? 'Edit category' : 'New category'}
        onClose={() => {
          if (busy) return
          setOpen(false)
          setEditing(null)
        }}
      >
        <form className="space-y-4" onSubmit={(e) => void onSave(e)} noValidate>
          <Field label="Code" required error={fieldErrors.code}>
            <Input disabled={busy} invalid={Boolean(fieldErrors.code)} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          </Field>
          <Field label="Name" required error={fieldErrors.name}>
            <Input disabled={busy} invalid={Boolean(fieldErrors.name)} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Description">
            <TextArea rows={2} disabled={busy} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Status">
            <Select disabled={busy} value={form.is_active ? '1' : '0'} onChange={(e) => setForm({ ...form, is_active: e.target.value === '1' })}>
              <option value="1">Active</option>
              <option value="0">Inactive</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create category'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete category?"
        message={`Delete “${pendingDelete?.name || 'this category'}”? Linked labor charges become uncategorized.`}
        confirmLabel="Delete"
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

function Kpi({ label, value, hint, tone = 'neutral' }: { label: string; value: string; hint: string; tone?: 'neutral' | 'ok' }) {
  const ring = tone === 'ok' ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white' : 'border-line bg-panel'
  return (
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${ring}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
