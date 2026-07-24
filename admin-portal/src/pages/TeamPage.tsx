import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { BranchRef, PageMeta, Role, StaffMember } from '../api/types'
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
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import {
  collectErrors,
  email,
  hasErrors,
  mapApiFieldErrors,
  minLength,
  required,
  type FieldErrors,
} from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type InviteForm = {
  name: string
  email: string
  phone: string
  password: string
  role_codes: string[]
  branch_uuids: string[]
}

type EditForm = {
  name: string
  phone: string
  status: string
  role_codes: string[]
  branch_uuids: string[]
}

const emptyInvite = (): InviteForm => ({
  name: '',
  email: '',
  phone: '',
  password: '',
  role_codes: ['service_advisor'],
  branch_uuids: [],
})

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' {
  if (status === 'active') return 'ok'
  if (status === 'invited') return 'warn'
  if (status === 'disabled') return 'danger'
  return 'neutral'
}

function statusLabel(status: string) {
  if (status === 'active') return 'Active'
  if (status === 'invited') return 'Invited'
  if (status === 'disabled') return 'Disabled'
  return status
}

export function TeamPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('users.manage')
  const { success, setSuccess } = useSuccessMessage()

  const [users, setUsers] = useState<StaffMember[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [branches, setBranches] = useState<BranchRef[]>([])
  const [summary, setSummary] = useState({ total: 0, active: 0, invited: 0, disabled: 0 })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editUser, setEditUser] = useState<StaffMember | null>(null)
  const [inviteForm, setInviteForm] = useState<InviteForm>(emptyInvite())
  const [editForm, setEditForm] = useState<EditForm>({
    name: '',
    phone: '',
    status: 'active',
    role_codes: [],
    branch_uuids: [],
  })
  const [pendingStatus, setPendingStatus] = useState<{ user: StaffMember; status: 'active' | 'disabled' } | null>(
    null,
  )

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const [r, b] = await Promise.all([
          apiRef.current.get<Role[]>('/staff/roles'),
          apiRef.current.getPage<BranchRef[]>('/staff/branches', { page: 1, per_page: 100 }),
        ])
        setRoles(Array.isArray(r) ? r : [])
        setBranches(Array.isArray(b.data) ? b.data : [])
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load options')
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<StaffMember[]>('/staff/users', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(roleFilter ? { role_code: roleFilter } : {}),
          ...(branchFilter ? { branch_uuid: branchFilter } : {}),
          ...(q ? { q } : {}),
        })
        setUsers(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          active: res.meta.summary?.active ?? 0,
          invited: res.meta.summary?.invited ?? 0,
          disabled: res.meta.summary?.disabled ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load team')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, roleFilter, branchFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, statusFilter, roleFilter, branchFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, roleFilter, branchFilter])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function toggleMulti(list: string[], value: string) {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
  }

  function openInvite() {
    setInviteForm({
      ...emptyInvite(),
      branch_uuids: branches[0] ? [branches[0].uuid] : [],
      role_codes: roles.find((r) => r.code === 'service_advisor')
        ? ['service_advisor']
        : roles[0]
          ? [roles[0].code]
          : [],
    })
    setFieldErrors({})
    setError(null)
    setInviteOpen(true)
  }

  function openEdit(u: StaffMember) {
    setEditUser(u)
    setEditForm({
      name: u.name,
      phone: u.phone || '',
      status: u.status,
      role_codes: u.roles.map((r) => r.code),
      branch_uuids: u.branches.map((b) => b.uuid),
    })
    setFieldErrors({})
    setError(null)
  }

  function validateInvite() {
    return collectErrors({
      name: [required(inviteForm.name, 'Full name')],
      email: [required(inviteForm.email, 'Email'), email(inviteForm.email)],
      password: [required(inviteForm.password, 'Password'), minLength(inviteForm.password, 8, 'Password')],
      role_codes: [inviteForm.role_codes.length ? null : 'Select at least one role.'],
      branch_uuids: [inviteForm.branch_uuids.length ? null : 'Assign at least one branch.'],
    })
  }

  function validateEdit() {
    return collectErrors({
      name: [required(editForm.name, 'Full name')],
      role_codes: [editForm.role_codes.length ? null : 'Select at least one role.'],
      branch_uuids: [editForm.branch_uuids.length ? null : 'Assign at least one branch.'],
    })
  }

  async function onInvite(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = validateInvite()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      await api.post('/staff/users', {
        name: inviteForm.name.trim(),
        email: inviteForm.email.trim(),
        phone: inviteForm.phone.trim() || null,
        password: inviteForm.password,
        role_codes: inviteForm.role_codes,
        branch_uuids: inviteForm.branch_uuids,
        default_branch_uuid: inviteForm.branch_uuids[0],
      })
      setInviteOpen(false)
      setInviteForm(emptyInvite())
      setSuccess('Staff member invited and ready to sign in.')
      await load(1)
      setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Invite failed')
    } finally {
      setBusy(false)
    }
  }

  async function onSaveEdit(e: FormEvent) {
    e.preventDefault()
    if (!canManage || !editUser) return
    const errs = validateEdit()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      await api.put(`/staff/users/${editUser.uuid}`, {
        name: editForm.name.trim(),
        phone: editForm.phone.trim() || null,
        status: editForm.status,
        role_codes: editForm.role_codes,
        branch_uuids: editForm.branch_uuids,
        default_branch_uuid: editForm.branch_uuids[0],
      })
      setEditUser(null)
      setSuccess(`Updated access for “${editForm.name.trim()}”.`)
      await load(page)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Update failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmStatus() {
    if (!pendingStatus || !canManage) return
    setBusy(true)
    try {
      await api.put(`/staff/users/${pendingStatus.user.uuid}`, { status: pendingStatus.status })
      setSuccess(
        pendingStatus.status === 'active'
          ? `“${pendingStatus.user.name}” reactivated.`
          : `“${pendingStatus.user.name}” disabled.`,
      )
      setPendingStatus(null)
      await load(page)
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
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">People</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Access control</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">Employees</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Invite garage staff, assign roles and branches, and control who can sign in. Non-owner users only see
              data for their assigned branches.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/roles" className="font-medium text-brand hover:underline">
                Roles &amp; permissions
              </Link>
              {' · '}
              <Link to="/staff/attendance" className="font-medium text-brand hover:underline">
                Attendance
              </Link>
              {' · '}
              <Link to="/staff/shifts" className="font-medium text-brand hover:underline">
                Shifts
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canManage ? (
              <Button type="button" onClick={openInvite}>
                Invite staff
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Team size" value={String(summary.total)} hint="All staff accounts" />
        <Kpi label="Active" value={String(summary.active)} hint="Can sign in" tone="ok" />
        <Kpi label="Invited" value={String(summary.invited)} hint="Pending activation" tone="warn" />
        <Kpi label="Disabled" value={String(summary.disabled)} hint="Access revoked" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
              <option value="disabled">Disabled</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Role</label>
            <Select className="w-48" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">All roles</option>
              {roles.map((r) => (
                <option key={r.uuid} value={r.code}>
                  {r.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Branch</label>
            <Select className="w-48" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Name, email, phone…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setRoleFilter('')
              setBranchFilter('')
              setQDraft('')
              setQ('')
            }}
          >
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Staff directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} member${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          {!canManage ? (
            <p className="text-xs text-ink-muted">You need users.manage to invite or edit staff.</p>
          ) : null}
        </div>

        {users.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No staff found</p>
            <p className="mt-1 text-sm text-ink-muted">
              Invite your first team member or clear filters to see everyone.
            </p>
            {canManage ? (
              <Button className="mt-4" type="button" onClick={openInvite}>
                Invite staff
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Name', 'Contact', 'Roles', 'Branches', 'Status', '']}>
              {users.map((u) => {
                const isOwner = u.roles.some((r) => r.code === 'tenant_owner')
                return (
                  <tr key={u.uuid} className="border-b border-line/70">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-ink">{u.name}</p>
                      <p className="text-xs text-ink-muted">{u.email}</p>
                    </td>
                    <td className="px-3 py-2.5 text-sm text-ink-muted">{u.phone || '—'}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <Badge key={r.code} tone={r.code === 'tenant_owner' ? 'brand' : 'neutral'}>
                            {r.name}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ink-muted">
                      {isOwner ? 'All branches' : u.branches.map((b) => b.code).join(', ') || '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={statusTone(u.status)}>{statusLabel(u.status)}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {canManage ? (
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openEdit(u)}>
                            Edit access
                          </Button>
                          {u.status !== 'disabled' ? (
                            <Button
                              className="!px-2 !py-1 text-xs"
                              variant="ghost"
                              onClick={() => setPendingStatus({ user: u, status: 'disabled' })}
                            >
                              Disable
                            </Button>
                          ) : (
                            <Button
                              className="!px-2 !py-1 text-xs"
                              variant="ghost"
                              onClick={() => setPendingStatus({ user: u, status: 'active' })}
                            >
                              Activate
                            </Button>
                          )}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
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
        open={inviteOpen}
        title="Invite staff"
        onClose={() => {
          setInviteOpen(false)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onInvite} noValidate>
          <Field label="Full name" required error={fieldErrors.name}>
            <Input
              invalid={Boolean(fieldErrors.name)}
              value={inviteForm.name}
              onChange={(e) => {
                setInviteForm({ ...inviteForm, name: e.target.value })
                setFieldErrors((f) => ({ ...f, name: '' }))
              }}
            />
          </Field>
          <Field label="Email" required error={fieldErrors.email}>
            <Input
              type="email"
              invalid={Boolean(fieldErrors.email)}
              value={inviteForm.email}
              onChange={(e) => {
                setInviteForm({ ...inviteForm, email: e.target.value })
                setFieldErrors((f) => ({ ...f, email: '' }))
              }}
            />
          </Field>
          <Field label="Phone">
            <Input
              value={inviteForm.phone}
              onChange={(e) => setInviteForm({ ...inviteForm, phone: e.target.value })}
            />
          </Field>
          <Field label="Temporary password" required error={fieldErrors.password}>
            <Input
              type="password"
              invalid={Boolean(fieldErrors.password)}
              value={inviteForm.password}
              onChange={(e) => {
                setInviteForm({ ...inviteForm, password: e.target.value })
                setFieldErrors((f) => ({ ...f, password: '' }))
              }}
            />
          </Field>
          <div className="md:col-span-2">
            <Field
              label="Roles"
              required
              error={fieldErrors.role_codes}
              hint="Tenant Owner gets entire-tenant access. Other roles are branch-scoped."
            >
              <div className="flex flex-wrap gap-2">
                {roles.map((r) => {
                  const on = inviteForm.role_codes.includes(r.code)
                  return (
                    <button
                      key={r.uuid}
                      type="button"
                      onClick={() => {
                        setInviteForm({ ...inviteForm, role_codes: toggleMulti(inviteForm.role_codes, r.code) })
                        setFieldErrors((f) => ({ ...f, role_codes: '' }))
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-sm font-semibold ${
                        on ? 'border-brand bg-orange-50 text-brand' : 'border-line bg-white text-ink'
                      }`}
                    >
                      {r.name}
                    </button>
                  )
                })}
              </div>
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field
              label="Assigned branches"
              required
              error={fieldErrors.branch_uuids}
              hint="Required for non-owner staff — they only see data for these branches."
            >
              <div className="flex flex-wrap gap-2">
                {branches.map((b) => {
                  const on = inviteForm.branch_uuids.includes(b.uuid)
                  return (
                    <button
                      key={b.uuid}
                      type="button"
                      onClick={() => {
                        setInviteForm({
                          ...inviteForm,
                          branch_uuids: toggleMulti(inviteForm.branch_uuids, b.uuid),
                        })
                        setFieldErrors((f) => ({ ...f, branch_uuids: '' }))
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-sm font-semibold ${
                        on ? 'border-brand bg-orange-50 text-brand' : 'border-line bg-white text-ink'
                      }`}
                    >
                      {b.code} — {b.name}
                    </button>
                  )
                })}
              </div>
            </Field>
          </div>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Inviting…' : 'Send invite'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editUser)}
        title={`Edit access · ${editUser?.name || ''}`}
        onClose={() => {
          setEditUser(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSaveEdit} noValidate>
          <Field label="Full name" required error={fieldErrors.name}>
            <Input
              invalid={Boolean(fieldErrors.name)}
              value={editForm.name}
              onChange={(e) => {
                setEditForm({ ...editForm, name: e.target.value })
                setFieldErrors((f) => ({ ...f, name: '' }))
              }}
            />
          </Field>
          <Field label="Phone">
            <Input
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            />
          </Field>
          <Field label="Status">
            <Select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Roles" required error={fieldErrors.role_codes}>
              <div className="flex flex-wrap gap-2">
                {roles.map((r) => {
                  const on = editForm.role_codes.includes(r.code)
                  return (
                    <button
                      key={r.uuid}
                      type="button"
                      onClick={() => {
                        setEditForm({ ...editForm, role_codes: toggleMulti(editForm.role_codes, r.code) })
                        setFieldErrors((f) => ({ ...f, role_codes: '' }))
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-sm font-semibold ${
                        on ? 'border-brand bg-orange-50 text-brand' : 'border-line bg-white text-ink'
                      }`}
                    >
                      {r.name}
                    </button>
                  )
                })}
              </div>
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Assigned branches" required error={fieldErrors.branch_uuids}>
              <div className="flex flex-wrap gap-2">
                {branches.map((b) => {
                  const on = editForm.branch_uuids.includes(b.uuid)
                  return (
                    <button
                      key={b.uuid}
                      type="button"
                      onClick={() => {
                        setEditForm({
                          ...editForm,
                          branch_uuids: toggleMulti(editForm.branch_uuids, b.uuid),
                        })
                        setFieldErrors((f) => ({ ...f, branch_uuids: '' }))
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-sm font-semibold ${
                        on ? 'border-brand bg-orange-50 text-brand' : 'border-line bg-white text-ink'
                      }`}
                    >
                      {b.code} — {b.name}
                    </button>
                  )
                })}
              </div>
            </Field>
          </div>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditUser(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        title={pendingStatus?.status === 'active' ? 'Activate staff member?' : 'Disable staff member?'}
        message={
          pendingStatus?.status === 'active'
            ? `“${pendingStatus.user.name}” will be able to sign in again.`
            : `“${pendingStatus?.user.name || ''}” will lose portal access until reactivated.`
        }
        confirmLabel={pendingStatus?.status === 'active' ? 'Activate' : 'Disable'}
        busy={busy}
        onClose={() => setPendingStatus(null)}
        onConfirm={() => void confirmStatus()}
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
