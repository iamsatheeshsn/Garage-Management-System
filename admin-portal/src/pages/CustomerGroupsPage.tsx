import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Customer, PageMeta } from '../api/types'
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
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { statusLabel } from '../lib/format'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type GroupRow = {
  uuid: string
  code: string
  name: string
  description?: string | null
  is_active: boolean
  status: string
  members_count: number
}

type MemberRow = {
  uuid: string
  display_name: string
  customer_type?: string
  phone?: string | null
  email?: string | null
}

type GroupDetail = GroupRow & { members: MemberRow[] }

type FormState = {
  code: string
  name: string
  description: string
}

const emptyForm = (): FormState => ({ code: '', name: '', description: '' })

export function CustomerGroupsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canWrite = hasPermission('customers.write')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<GroupRow[]>([])
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0, members: 0 })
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
  const [editing, setEditing] = useState<GroupRow | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [pendingDelete, setPendingDelete] = useState<GroupRow | null>(null)
  const [pendingDeactivate, setPendingDeactivate] = useState<GroupRow | null>(null)
  const [pendingActivate, setPendingActivate] = useState<GroupRow | null>(null)
  const [membersOpen, setMembersOpen] = useState(false)
  const [membersGroup, setMembersGroup] = useState<GroupDetail | null>(null)
  const [allCustomers, setAllCustomers] = useState<Customer[]>([])
  const [memberSearch, setMemberSearch] = useState('')
  const [selectedAdd, setSelectedAdd] = useState('')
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
        const res = await apiRef.current.getPage<GroupRow[]>('/staff/customer-groups', {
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
          members: res.meta.summary?.members ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load customer groups')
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

  function openEdit(g: GroupRow) {
    setEditing(g)
    setForm({
      code: g.code,
      name: g.name,
      description: g.description || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      ...(editing ? {} : { code: [required(form.code, 'Code')] }),
      name: [required(form.name, 'Name')],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canWrite) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        ...(editing ? { code: form.code.trim().toUpperCase() } : { code: form.code.trim().toUpperCase() }),
      }
      if (editing) await api.put(`/staff/customer-groups/${editing.uuid}`, payload)
      else await api.post('/staff/customer-groups', { ...payload, is_active: true })
      setOpen(false)
      setEditing(null)
      setForm(emptyForm())
      setFieldErrors({})
      setSuccess(editing ? 'Customer group updated.' : 'Customer group created.')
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

  async function setActive(g: GroupRow, isActive: boolean) {
    await api.put(`/staff/customer-groups/${g.uuid}`, { is_active: isActive })
    setSuccess(isActive ? 'Group activated.' : 'Group deactivated.')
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

  async function confirmDelete() {
    if (!pendingDelete) return
    setBusy(true)
    try {
      await api.del(`/staff/customer-groups/${pendingDelete.uuid}`)
      setPendingDelete(null)
      setSuccess('Customer group deleted.')
      await load(page)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  async function openMembers(g: GroupRow) {
    setBusy(true)
    setError(null)
    try {
      const detail = await api.get<GroupDetail>(`/staff/customer-groups/${g.uuid}`)
      const customers = await api.getPage<Customer[]>('/staff/customers', { per_page: 100 })
      setMembersGroup({ ...detail, members: detail.members || [] })
      setAllCustomers(Array.isArray(customers.data) ? customers.data : [])
      setMemberSearch('')
      setSelectedAdd('')
      setMembersOpen(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load members')
    } finally {
      setBusy(false)
    }
  }

  const memberIds = useMemo(
    () => new Set((membersGroup?.members || []).map((m) => m.uuid)),
    [membersGroup],
  )

  const availableCustomers = useMemo(() => {
    const term = memberSearch.trim().toLowerCase()
    return allCustomers
      .filter((c) => !memberIds.has(c.uuid))
      .filter((c) => {
        if (!term) return true
        return (
          c.display_name.toLowerCase().includes(term) ||
          (c.phone || '').toLowerCase().includes(term) ||
          (c.email || '').toLowerCase().includes(term)
        )
      })
  }, [allCustomers, memberIds, memberSearch])

  async function addMember() {
    if (!canWrite || !membersGroup || !selectedAdd) return
    setBusy(true)
    try {
      const added = await api.post<MemberRow>(`/staff/customer-groups/${membersGroup.uuid}/members`, {
        customer_uuid: selectedAdd,
      })
      setMembersGroup({
        ...membersGroup,
        members: [...membersGroup.members, added].sort((a, b) =>
          a.display_name.localeCompare(b.display_name),
        ),
        members_count: membersGroup.members_count + 1,
      })
      setSelectedAdd('')
      setSuccess('Customer added to group.')
      await load(page)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add member')
    } finally {
      setBusy(false)
    }
  }

  async function removeMember(customerUuid: string) {
    if (!canWrite || !membersGroup) return
    setBusy(true)
    try {
      await api.del(`/staff/customer-groups/${membersGroup.uuid}/members/${customerUuid}`)
      setMembersGroup({
        ...membersGroup,
        members: membersGroup.members.filter((m) => m.uuid !== customerUuid),
        members_count: Math.max(0, membersGroup.members_count - 1),
      })
      setSuccess('Customer removed from group.')
      await load(page)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to remove member')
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">CRM</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Segments</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Customer Groups
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Segment customers into reusable groups — VIP, fleet accounts, walk-ins, and more — for targeting and
              workshop workflows.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/customers"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Customers
            </Link>
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canWrite ? (
              <Button type="button" onClick={openCreate}>
                New group
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total groups" value={String(summary.total)} hint="Segments on this garage" />
        <Kpi label="Active" value={String(summary.active)} hint="Available for assignment" tone="ok" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Paused segments" tone="warn" />
        <Kpi label="Memberships" value={String(summary.members)} hint="Customer ↔ group links" />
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
              className="w-64"
              placeholder="Code, name, description…"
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
            <h2 className="font-display text-lg font-semibold">Group directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} group${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          {!canWrite ? (
            <p className="text-xs text-ink-muted">You need customers.write to create or edit groups.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No customer groups found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || statusFilter
                ? 'Try adjusting filters, or reset to see all groups.'
                : canWrite
                  ? 'Create segments like VIP, Fleet, or Walk-in to organize your CRM.'
                  : 'Ask an advisor to configure customer segments.'}
            </p>
            {canWrite && !q && !statusFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                New group
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Code', 'Name', 'Members', 'Status', '']}>
              {rows.map((g) => (
                <tr key={g.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 font-mono text-xs font-semibold">{g.code}</td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold text-ink">{g.name}</p>
                    {g.description ? (
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">{g.description}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-sm font-semibold">{g.members_count}</td>
                  <td className="px-3 py-3">
                    <Badge tone={statusTone(g.status)}>{statusLabel(g.status)}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => void openMembers(g)}
                      >
                        Members
                      </Button>
                      {canWrite ? (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => openEdit(g)}
                          >
                            Edit
                          </Button>
                          {g.is_active ? (
                            <Button
                              type="button"
                              variant="danger"
                              className="!px-2.5 !py-1.5 !text-xs"
                              onClick={() => setPendingDeactivate(g)}
                            >
                              Deactivate
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="secondary"
                              className="!px-2.5 !py-1.5 !text-xs"
                              onClick={() => setPendingActivate(g)}
                            >
                              Activate
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingDelete(g)}
                          >
                            Delete
                          </Button>
                        </>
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
              disabled={loading}
            />
          </>
        )}
      </Panel>

      <Modal
        open={open}
        title={editing ? 'Edit customer group' : 'New customer group'}
        onClose={() => {
          if (busy) return
          setOpen(false)
          setFieldErrors({})
        }}
      >
        <form className="space-y-4" onSubmit={(e) => void onSave(e)} noValidate>
          <Field label="Code" required error={fieldErrors.code} hint="Short unique code, e.g. VIP or FLEET">
            <Input
              disabled={busy}
              invalid={Boolean(fieldErrors.code)}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="VIP"
            />
          </Field>
          <Field label="Name" required error={fieldErrors.name}>
            <Input
              disabled={busy}
              invalid={Boolean(fieldErrors.name)}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="VIP customers"
            />
          </Field>
          <Field label="Description">
            <TextArea
              rows={3}
              disabled={busy}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="How this segment is used in the workshop…"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create group'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={membersOpen}
        title={membersGroup ? `Members · ${membersGroup.name}` : 'Members'}
        onClose={() => {
          if (busy) return
          setMembersOpen(false)
          setMembersGroup(null)
        }}
        wide
      >
        {membersGroup ? (
          <div className="space-y-4">
            <p className="text-sm text-ink-muted">
              {membersGroup.members_count} member{membersGroup.members_count === 1 ? '' : 's'} in{' '}
              <span className="font-semibold text-ink">{membersGroup.code}</span>
            </p>

            {canWrite ? (
              <div className="grid gap-3 rounded-xl border border-line bg-surface/50 p-3 sm:grid-cols-[1fr_auto]">
                <div className="space-y-2">
                  <Input
                    placeholder="Filter customers to add…"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                  />
                  <Select value={selectedAdd} onChange={(e) => setSelectedAdd(e.target.value)} disabled={busy}>
                    <option value="">Select a customer…</option>
                    {availableCustomers.map((c) => (
                      <option key={c.uuid} value={c.uuid}>
                        {c.display_name}
                        {c.phone ? ` · ${c.phone}` : ''}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button type="button" disabled={busy || !selectedAdd} onClick={() => void addMember()}>
                    Add member
                  </Button>
                </div>
              </div>
            ) : null}

            {membersGroup.members.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center">
                <p className="font-semibold text-ink">No members yet</p>
                <p className="mt-1 text-sm text-ink-muted">Add customers from your CRM directory to this segment.</p>
              </div>
            ) : (
              <Table headers={['Customer', 'Contact', '']}>
                {membersGroup.members.map((m) => (
                  <tr key={m.uuid} className="border-b border-line/70 last:border-0">
                    <td className="px-3 py-2.5 text-sm">
                      <p className="font-semibold">{m.display_name}</p>
                      <p className="text-[11px] capitalize text-ink-muted">{m.customer_type || '—'}</p>
                    </td>
                    <td className="px-3 py-2.5 text-sm text-ink-muted">
                      <p>{m.phone || '—'}</p>
                      {m.email ? <p className="text-[11px]">{m.email}</p> : null}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {canWrite ? (
                        <Button
                          type="button"
                          variant="danger"
                          className="!px-2.5 !py-1.5 !text-xs"
                          disabled={busy}
                          onClick={() => void removeMember(m.uuid)}
                        >
                          Remove
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingActivate)}
        title="Activate group"
        message={
          pendingActivate
            ? `Activate “${pendingActivate.name}” so it can be used for segmentation again?`
            : ''
        }
        confirmLabel="Activate"
        busy={busy}
        onClose={() => setPendingActivate(null)}
        onConfirm={() => void confirmActivate()}
      />

      <ConfirmDialog
        open={Boolean(pendingDeactivate)}
        title="Deactivate group"
        message={
          pendingDeactivate
            ? `Deactivate “${pendingDeactivate.name}”? Existing memberships are kept but the group is paused.`
            : ''
        }
        confirmLabel="Deactivate"
        busy={busy}
        onClose={() => setPendingDeactivate(null)}
        onConfirm={() => void confirmDeactivate()}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete group?"
        message={
          pendingDelete
            ? `Delete “${pendingDelete.name}” (${pendingDelete.code})? Memberships will be removed from this segment.`
            : ''
        }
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
