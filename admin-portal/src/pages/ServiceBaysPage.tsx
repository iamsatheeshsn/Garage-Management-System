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
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { statusLabel } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type BayRow = {
  uuid: string
  code: string
  name: string
  is_active: boolean
  status: string
  branch?: { uuid: string; code: string; name: string } | null
}

type FormState = {
  branch_uuid: string
  code: string
  name: string
}

const emptyForm = (branchUuid = ''): FormState => ({
  branch_uuid: branchUuid,
  code: '',
  name: '',
})

export function ServiceBaysPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('tenants.settings') || hasPermission('work_orders.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [branches, setBranches] = useState<BranchRef[]>([])
  const [rows, setRows] = useState<BayRow[]>([])
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0 })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [branchFilter, setBranchFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<BayRow | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [pendingDeactivate, setPendingDeactivate] = useState<BayRow | null>(null)
  const [pendingActivate, setPendingActivate] = useState<BayRow | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRef.current.getPage<BranchRef[]>('/staff/branches', { per_page: 100 })
        setBranches(Array.isArray(res.data) ? res.data : [])
      } catch {
        /* branch filter optional */
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<BayRow[]>('/staff/bays', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(branchFilter ? { branch_uuid: branchFilter } : {}),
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
        setError(e instanceof ApiError ? e.message : 'Failed to load service bays')
      } finally {
        setLoading(false)
      }
    },
    [page, branchFilter, statusFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, branchFilter, statusFilter])

  useEffect(() => {
    setPage(1)
  }, [branchFilter, statusFilter])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm(branchFilter || branches[0]?.uuid || ''))
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(bay: BayRow) {
    setEditing(bay)
    setForm({
      branch_uuid: bay.branch?.uuid || '',
      code: bay.code,
      name: bay.name,
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      ...(editing ? {} : { branch_uuid: [required(form.branch_uuid, 'Branch')], code: [required(form.code, 'Code')] }),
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
    try {
      if (editing) {
        await api.put(`/staff/bays/${editing.uuid}`, {
          name: form.name.trim(),
          code: form.code.trim().toUpperCase(),
        })
      } else {
        await api.post('/staff/bays', {
          branch_uuid: form.branch_uuid,
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          is_active: true,
        })
      }
      setOpen(false)
      setEditing(null)
      setForm(emptyForm(branchFilter))
      setFieldErrors({})
      setSuccess(editing ? 'Service bay updated.' : 'Service bay created.')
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

  async function setActive(bay: BayRow, isActive: boolean) {
    await api.put(`/staff/bays/${bay.uuid}`, { is_active: isActive })
    setSuccess(isActive ? 'Bay activated.' : 'Bay deactivated.')
    await load(page)
  }

  async function confirmActivate() {
    if (!pendingActivate) return
    setBusy(true)
    try {
      await setActive(pendingActivate, true)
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
      await setActive(pendingDeactivate, false)
      setPendingDeactivate(null)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Status update failed')
    } finally {
      setBusy(false)
    }
  }

  function resetFilters() {
    setBranchFilter('')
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
              <Badge tone="neutral">Workshop</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Service Bays
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Define workshop stalls per branch for job-card assignment, capacity planning, and floor visibility.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/settings/hours"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Working hours
            </Link>
            <Link
              to="/settings/branches"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Branches
            </Link>
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canManage ? (
              <Button type="button" onClick={openCreate} disabled={branches.length === 0}>
                New bay
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Total bays" value={String(summary.total)} hint="Stalls for the selected filters" />
        <Kpi label="Active" value={String(summary.active)} hint="Available for assignment" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Paused or offline stalls" tone="warn" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Branch</label>
            <Select className="w-52" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
          </div>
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
              className="w-52"
              placeholder="Code or name…"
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
            <h2 className="font-display text-lg font-semibold">Bay directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} bay${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          {!canManage ? (
            <p className="text-xs text-ink-muted">You need permission to create or edit service bays.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No service bays found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || statusFilter || branchFilter
                ? 'Try adjusting filters, or reset to see all bays.'
                : canManage
                  ? 'Add stalls so advisors can assign vehicles on the shop floor.'
                  : 'Ask an owner or supervisor to configure workshop bays.'}
            </p>
            {canManage && !q && !statusFilter && !branchFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate} disabled={branches.length === 0}>
                New bay
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Code', 'Name', 'Branch', 'Status', '']}>
              {rows.map((bay) => (
                <tr key={bay.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 font-mono text-xs font-semibold">{bay.code}</td>
                  <td className="px-3 py-3 text-sm font-semibold">{bay.name}</td>
                  <td className="px-3 py-3 text-sm text-ink-muted">
                    {bay.branch ? (
                      <>
                        <span className="font-medium text-ink">{bay.branch.code}</span>
                        <span className="ml-1">{bay.branch.name}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={statusTone(bay.status)}>{statusLabel(bay.status)}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    {canManage ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => openEdit(bay)}
                        >
                          Edit
                        </Button>
                        {bay.is_active ? (
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingDeactivate(bay)}
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="secondary"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingActivate(bay)}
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
        onClose={() => {
          if (!busy) setOpen(false)
        }}
        title={editing ? 'Edit service bay' : 'New service bay'}
      >
        <form className="space-y-4" onSubmit={(e) => void onSave(e)}>
          <Field label="Branch" required error={fieldErrors.branch_uuid}>
            <Select
              disabled={busy || Boolean(editing)}
              value={form.branch_uuid}
              onChange={(e) => setForm({ ...form, branch_uuid: e.target.value })}
            >
              <option value="">Select branch…</option>
              {branches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Code" required error={fieldErrors.code} hint="Unique within the branch (e.g. B1, LIFT-02)">
            <Input
              disabled={busy}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              invalid={Boolean(fieldErrors.code)}
              placeholder="B1"
            />
          </Field>
          <Field label="Name" required error={fieldErrors.name}>
            <Input
              disabled={busy}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              invalid={Boolean(fieldErrors.name)}
              placeholder="Bay 1 — Alignment"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create bay'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingActivate)}
        title="Activate bay"
        message={
          pendingActivate
            ? `Activate “${pendingActivate.name}” (${pendingActivate.code}) so it can receive job assignments?`
            : ''
        }
        confirmLabel="Activate"
        busy={busy}
        onClose={() => setPendingActivate(null)}
        onConfirm={() => void confirmActivate()}
      />

      <ConfirmDialog
        open={Boolean(pendingDeactivate)}
        title="Deactivate bay"
        message={
          pendingDeactivate
            ? `Deactivate “${pendingDeactivate.name}” (${pendingDeactivate.code})? It will no longer be offered for new assignments.`
            : ''
        }
        confirmLabel="Deactivate"
        busy={busy}
        onClose={() => setPendingDeactivate(null)}
        onConfirm={() => void confirmDeactivate()}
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
