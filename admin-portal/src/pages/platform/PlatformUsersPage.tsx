import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import type { PageMeta } from '../../api/types'
import { useApi } from '../../api/useApi'
import { useAuth } from '../../auth/AuthContext'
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
import {
  collectErrors,
  email,
  hasErrors,
  mapApiFieldErrors,
  minLength,
  required,
  type FieldErrors,
} from '../../lib/form'
import { when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE } from '../../lib/pagination'

type RoleOption = { uuid: string; code: string; name: string; is_locked?: boolean }

type PlatformUserRow = {
  uuid: string
  name: string
  email: string
  role: string
  role_name: string
  is_active: boolean
  last_login_at?: string | null
  created_at?: string | null
}

type UsersPayload = {
  summary: { total: number; active: number; inactive: number; owners: number }
  roles: RoleOption[]
  users: PlatformUserRow[]
  generated_at?: string
}

const emptyForm = {
  name: '',
  email: '',
  password: '',
  role: 'platform_user',
  is_active: true,
}

export function PlatformUsersPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { platformUser } = useAuth()
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<UsersPayload['summary'] | null>(null)
  const [roles, setRoles] = useState<RoleOption[]>([])
  const [rows, setRows] = useState<PlatformUserRow[]>([])
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PlatformUserRow | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [pendingToggle, setPendingToggle] = useState<PlatformUserRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<PlatformUserRow | null>(null)
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)

  const load = useCallback(async (pageNum = page, search = q) => {
    setLoading(true)
    try {
      const res = await apiRef.current.getPage<UsersPayload>('/platform/users', {
        page: pageNum,
        per_page: DEFAULT_PAGE_SIZE,
        q: search || undefined,
        role: roleFilter || undefined,
        is_active: statusFilter === '' ? undefined : statusFilter,
      })
      setSummary(res.data?.summary || null)
      setRoles(Array.isArray(res.data?.roles) ? res.data.roles : [])
      setRows(Array.isArray(res.data?.users) ? res.data.users : [])
      setMeta(res.meta)
      setPage(res.meta.current_page)
      setGeneratedAt(res.data?.generated_at || null)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load platform users')
    } finally {
      setLoading(false)
    }
  }, [page, q, roleFilter, statusFilter])

  useEffect(() => {
    void load(page, q)
  }, [page, roleFilter, statusFilter])

  useEffect(() => {
    setPage(1)
  }, [roleFilter, statusFilter])

  const roleOptions = useMemo(() => {
    if (roles.length) return roles
    return [
      { uuid: 'owner', code: 'platform_owner', name: 'Platform Owner' },
      { uuid: 'user', code: 'platform_user', name: 'Platform User' },
    ]
  }, [roles])

  function search() {
    setPage(1)
    void load(1, q)
  }

  function openCreate() {
    setEditing(null)
    setForm({
      ...emptyForm,
      role: roleOptions.find((r) => r.code === 'platform_user')?.code || roleOptions[0]?.code || 'platform_user',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(u: PlatformUserRow) {
    setEditing(u)
    setForm({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
      is_active: u.is_active,
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      name: [required(form.name, 'Name')],
      email: [required(form.email, 'Email'), email(form.email)],
      password: editing
        ? form.password
          ? [minLength(form.password, 8, 'Password')]
          : []
        : [required(form.password, 'Password'), minLength(form.password, 8, 'Password')],
      role: [required(form.role, 'Role')],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      if (editing) {
        const payload: Record<string, unknown> = {
          name: form.name,
          email: form.email,
          role: form.role,
          is_active: form.is_active,
        }
        if (form.password) payload.password = form.password
        await api.put(`/platform/users/${editing.uuid}`, payload)
        setSuccess('Platform user updated successfully.')
      } else {
        await api.post('/platform/users', {
          name: form.name,
          email: form.email,
          password: form.password,
          role: form.role,
          is_active: form.is_active,
        })
        setSuccess('Platform user created successfully.')
      }
      setOpen(false)
      setEditing(null)
      setForm(emptyForm)
      setFieldErrors({})
      await load(editing ? page : 1, q)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmToggle() {
    if (!pendingToggle) return
    setBusy(true)
    try {
      await api.put(`/platform/users/${pendingToggle.uuid}`, {
        is_active: !pendingToggle.is_active,
      })
      setSuccess(
        pendingToggle.is_active
          ? `${pendingToggle.name} deactivated.`
          : `${pendingToggle.name} activated.`,
      )
      setPendingToggle(null)
      await load(page, q)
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
      await api.del(`/platform/users/${pendingDelete.uuid}`)
      setSuccess(`${pendingDelete.name} deleted.`)
      setPendingDelete(null)
      await load(page, q)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  const isSelf = (u: PlatformUserRow) => platformUser?.uuid === u.uuid

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">User management</p>
              <Badge tone="neutral">SaaS operators</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Platform Users
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Invite and manage GMS platform operators — assign Platform Owner or Platform User roles, activate
              accounts, and control who can administer the SaaS console.
            </p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/settings/rbac"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              RBAC
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page, q)}>
              Refresh
            </Button>
            <Button type="button" onClick={openCreate}>
              Add user
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total users" value={summary?.total ?? 0} />
        <StatCard label="Active" value={summary?.active ?? 0} tone="ok" />
        <StatCard label="Inactive" value={summary?.inactive ?? 0} tone="neutral" />
        <StatCard label="Owners" value={summary?.owners ?? 0} tone="brand" />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Operator directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} operator${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-52"
            placeholder="Search name or email…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && search()}
          />
          <Button type="button" variant="ghost" onClick={search}>
            Search
          </Button>
          <Select className="w-full sm:w-44" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All roles</option>
            {roleOptions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </Select>
          <Select className="w-full sm:w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </Select>
        </div>

        {loading ? (
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-ink">No platform users found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || roleFilter || statusFilter
                ? 'Try clearing search or filters.'
                : 'Add an operator to share access to the SaaS console.'}
            </p>
            {!q && !roleFilter && !statusFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate}>
                Add user
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table headers={['User', 'Role', 'Status', 'Last login', 'Actions']}>
                {rows.map((u) => (
                  <tr key={u.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                    <td className="px-3 py-3">
                      <p className="font-semibold text-ink">
                        {u.name}
                        {isSelf(u) ? (
                          <span className="ml-2 text-xs font-medium text-brand">(you)</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-ink-muted">{u.email}</p>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={u.role === 'platform_owner' ? 'brand' : 'neutral'}>{u.role_name}</Badge>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={u.is_active ? 'ok' : 'neutral'}>{u.is_active ? 'Active' : 'Inactive'}</Badge>
                    </td>
                    <td className="px-3 py-3 text-xs text-ink-muted">{when(u.last_login_at)}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => openEdit(u)}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-2.5 !py-1.5 !text-xs"
                          disabled={busy || isSelf(u)}
                          title={isSelf(u) ? 'You cannot change your own status here' : undefined}
                          onClick={() => setPendingToggle(u)}
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          className="!px-2.5 !py-1.5 !text-xs"
                          disabled={busy || isSelf(u)}
                          title={isSelf(u) ? 'You cannot delete your own account' : undefined}
                          onClick={() => setPendingDelete(u)}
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

      <Modal
        open={open}
        title={editing ? 'Edit platform user' : 'Add platform user'}
        onClose={() => {
          if (!busy) {
            setOpen(false)
            setFieldErrors({})
          }
        }}
      >
        <form className="grid gap-3" onSubmit={onSave} noValidate>
          <Field label="Full name" required error={fieldErrors.name}>
            <Input
              invalid={Boolean(fieldErrors.name)}
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value })
                setFieldErrors((f) => ({ ...f, name: '' }))
              }}
            />
          </Field>
          <Field label="Email" required error={fieldErrors.email}>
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
          <Field
            label={editing ? 'New password' : 'Password'}
            required={!editing}
            hint={editing ? 'Leave blank to keep the current password' : 'Minimum 8 characters'}
            error={fieldErrors.password}
          >
            <Input
              type="password"
              invalid={Boolean(fieldErrors.password)}
              value={form.password}
              onChange={(e) => {
                setForm({ ...form, password: e.target.value })
                setFieldErrors((f) => ({ ...f, password: '' }))
              }}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Role" required error={fieldErrors.role}>
            <Select
              value={form.role}
              onChange={(e) => {
                setForm({ ...form, role: e.target.value })
                setFieldErrors((f) => ({ ...f, role: '' }))
              }}
            >
              {roleOptions.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select
              value={form.is_active ? 'true' : 'false'}
              disabled={Boolean(editing && isSelf(editing))}
              onChange={(e) => setForm({ ...form, is_active: e.target.value === 'true' })}
            >
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Create user'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={pendingToggle?.is_active ? 'Deactivate user?' : 'Activate user?'}
        message={
          pendingToggle?.is_active
            ? `Deactivate “${pendingToggle?.name || ''}”? They will not be able to sign in to the platform console.`
            : `Activate “${pendingToggle?.name || ''}” and restore console access.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        busy={busy}
        onClose={() => setPendingToggle(null)}
        onConfirm={confirmToggle}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete platform user?"
        message={`Permanently remove “${pendingDelete?.name || ''}” (${pendingDelete?.email || ''}) from platform operators. This cannot be undone from the UI.`}
        confirmLabel="Delete user"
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
