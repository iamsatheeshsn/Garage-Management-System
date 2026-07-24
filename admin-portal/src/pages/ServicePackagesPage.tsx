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

type PackageRow = {
  uuid: string
  code: string
  name: string
  package_price?: number | string | null
  is_active: boolean
  item_count?: number
  items?: { service_uuid?: string | null; service_name?: string | null; qty?: number | string }[]
}

type ServiceOption = { uuid: string; code: string; name: string; default_price: number | string }

export function ServicePackagesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('tenants.settings')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<PackageRow[]>([])
  const [services, setServices] = useState<ServiceOption[]>([])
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
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [form, setForm] = useState({
    code: '',
    name: '',
    package_price: '',
    service_uuid: '',
    qty: '1',
  })

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRef.current.getPage<ServiceOption[]>('/staff/services', { per_page: 100, status: 'active' })
        setServices(Array.isArray(res.data) ? res.data : [])
      } catch {
        /* optional */
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<PackageRow[]>('/staff/packages', {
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
        setError(e instanceof ApiError ? e.message : 'Failed to load packages')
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

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = collectErrors({
      code: [required(form.code, 'Code')],
      name: [required(form.name, 'Name')],
      package_price: form.package_price
        ? [positiveNumber(form.package_price, 'Package price')]
        : [],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      await api.post('/staff/packages', {
        code: form.code.trim(),
        name: form.name.trim(),
        package_price: form.package_price !== '' ? Number(form.package_price) : null,
        items: form.service_uuid
          ? [{ service_uuid: form.service_uuid, qty: Number(form.qty) || 1 }]
          : [],
      })
      setOpen(false)
      setForm({ code: '', name: '', package_price: '', service_uuid: '', qty: '1' })
      setSuccess('Service package created.')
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
              <Badge tone="neutral">Packages</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Service packages
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Bundle labor and services into priced packages — oil change combos, detailing kits, and shop specials.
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
              <Button type="button" onClick={() => { setFieldErrors({}); setOpen(true) }}>
                New package
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Total" value={String(summary.total)} hint="All packages" />
        <Kpi label="Active" value={String(summary.active)} hint="Sellable" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Hidden from sales" />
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
          <h2 className="font-display text-lg font-semibold">Package catalog</h2>
          <p className="text-sm text-ink-muted">{loading ? 'Loading…' : `${meta.total} package${meta.total === 1 ? '' : 's'}`}</p>
        </div>
        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold">No packages yet</p>
            <p className="mt-1 text-sm text-ink-muted">Create a bundle from labor charges.</p>
          </div>
        ) : (
          <>
            <Table headers={['Package', 'Price', 'Items', 'Status']}>
              {rows.map((p) => (
                <tr key={p.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{p.name}</p>
                    <p className="font-mono text-[11px] text-ink-muted">{p.code}</p>
                  </td>
                  <td className="px-3 py-3 text-sm font-semibold">{p.package_price != null ? money(p.package_price) : '—'}</td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{p.item_count ?? p.items?.length ?? 0}</p>
                    {p.items?.[0]?.service_name ? (
                      <p className="line-clamp-1 text-[11px] text-ink-muted">{p.items[0].service_name}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={p.is_active ? 'ok' : 'neutral'}>{p.is_active ? 'Active' : 'Inactive'}</Badge>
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

      <Modal open={open} title="New service package" onClose={() => !busy && setOpen(false)} wide>
        <form className="space-y-4" onSubmit={(e) => void onCreate(e)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" required error={fieldErrors.code}>
              <Input disabled={busy} invalid={Boolean(fieldErrors.code)} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </Field>
            <Field label="Name" required error={fieldErrors.name}>
              <Input disabled={busy} invalid={Boolean(fieldErrors.name)} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Package price" error={fieldErrors.package_price}>
              <Input type="number" step="0.01" disabled={busy} value={form.package_price} onChange={(e) => setForm({ ...form, package_price: e.target.value })} />
            </Field>
            <Field label="Included service" hint="Optional starter line">
              <Select disabled={busy} value={form.service_uuid} onChange={(e) => setForm({ ...form, service_uuid: e.target.value })}>
                <option value="">None</option>
                {services.map((s) => (
                  <option key={s.uuid} value={s.uuid}>{s.code} — {s.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Create package'}</Button>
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
