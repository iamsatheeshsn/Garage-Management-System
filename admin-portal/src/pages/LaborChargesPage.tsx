import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, ServiceItem } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PaginationBar,
  Panel,
  Select,
  SuccessBanner,
  Table,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, positiveNumber, required, type FieldErrors } from '../lib/form'
import { money } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type CategoryOption = { uuid: string; code: string; name: string; is_active: boolean }

type LaborRow = ServiceItem & {
  category?: { uuid: string; code: string; name: string } | null
}

export function LaborChargesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('tenants.settings')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<LaborRow[]>([])
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0 })
  const [meta, setMeta] = useState<PageMeta>({ current_page: 1, last_page: 1, total: 0, per_page: DEFAULT_PAGE_SIZE })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [form, setForm] = useState({
    code: '',
    name: '',
    default_price: '0',
    duration_minutes: '60',
    category_uuid: '',
  })

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRef.current.getPage<CategoryOption[]>('/staff/service-categories', {
          per_page: 100,
          status: 'active',
        })
        setCategories(Array.isArray(res.data) ? res.data : [])
      } catch {
        /* optional */
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<LaborRow[]>('/staff/services', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(categoryFilter ? { category_uuid: categoryFilter } : {}),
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
        setError(e instanceof ApiError ? e.message : 'Failed to load labor charges')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, categoryFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, categoryFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, categoryFilter])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = collectErrors({
      code: [required(form.code, 'Code')],
      name: [required(form.name, 'Name')],
      default_price: [required(form.default_price, 'Rate'), positiveNumber(form.default_price, 'Rate')],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      await api.post('/staff/services', {
        code: form.code.trim(),
        name: form.name.trim(),
        default_price: Number(form.default_price),
        duration_minutes: form.duration_minutes !== '' ? Number(form.duration_minutes) : null,
        category_uuid: form.category_uuid || null,
      })
      setOpen(false)
      setForm({ code: '', name: '', default_price: '0', duration_minutes: '60', category_uuid: '' })
      setSuccess('Labor charge created.')
      await load(1)
      setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Create failed')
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
              <Badge tone="neutral">Labor</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Labor charges
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Price book for billable labor and shop services — rates, duration, and category for job-card lines.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            <Link to="/service-categories">
              <Button type="button" variant="ghost">Categories</Button>
            </Link>
            {canManage ? (
              <Button type="button" onClick={() => { setFieldErrors({}); setOpen(true) }}>
                New labor charge
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Total" value={String(summary.total)} hint="All labor / services" />
        <Kpi label="Active" value={String(summary.active)} hint="Available on jobs" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Retired rates" />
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
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Category</label>
            <Select className="w-48" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.uuid} value={c.uuid}>{c.name}</option>
              ))}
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
          <h2 className="font-display text-lg font-semibold">Labor rate book</h2>
          <p className="text-sm text-ink-muted">{loading ? 'Loading…' : `${meta.total} charge${meta.total === 1 ? '' : 's'}`}</p>
        </div>
        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold">No labor charges</p>
            <p className="mt-1 text-sm text-ink-muted">Add rates to bill on job cards.</p>
          </div>
        ) : (
          <>
            <Table headers={['Charge', 'Category', 'Rate', 'Duration', 'Status']}>
              {rows.map((s) => (
                <tr key={s.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{s.name}</p>
                    <p className="font-mono text-[11px] text-ink-muted">{s.code}</p>
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">{s.category?.name || '—'}</td>
                  <td className="px-3 py-3 text-sm font-semibold">{money(s.default_price)}</td>
                  <td className="px-3 py-3 text-sm text-ink-muted">{s.duration_minutes ? `${s.duration_minutes} min` : '—'}</td>
                  <td className="px-3 py-3">
                    <Badge tone={s.is_active ? 'ok' : 'neutral'}>{s.is_active ? 'Active' : 'Inactive'}</Badge>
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

      <Modal open={open} title="New labor charge" onClose={() => !busy && setOpen(false)} wide>
        <form className="space-y-4" onSubmit={(e) => void onCreate(e)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" required error={fieldErrors.code}>
              <Input disabled={busy} invalid={Boolean(fieldErrors.code)} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </Field>
            <Field label="Name" required error={fieldErrors.name}>
              <Input disabled={busy} invalid={Boolean(fieldErrors.name)} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Default rate" required error={fieldErrors.default_price}>
              <Input type="number" step="0.01" disabled={busy} invalid={Boolean(fieldErrors.default_price)} value={form.default_price} onChange={(e) => setForm({ ...form, default_price: e.target.value })} />
            </Field>
            <Field label="Duration (min)">
              <Input type="number" disabled={busy} value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} />
            </Field>
            <Field label="Category">
              <Select disabled={busy} value={form.category_uuid} onChange={(e) => setForm({ ...form, category_uuid: e.target.value })}>
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.uuid} value={c.uuid}>{c.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Create charge'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function Kpi({ label, value, hint, tone = 'neutral' }: { label: string; value: string; hint: string; tone?: 'neutral' | 'ok' | 'warn' }) {
  const ring =
    tone === 'ok'
      ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white'
      : 'border-line bg-panel'
  return (
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${ring}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}
