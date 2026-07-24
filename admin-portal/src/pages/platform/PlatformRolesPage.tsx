import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import { useAuth } from '../../auth/AuthContext'
import type { PermissionGroup, Role } from '../../api/types'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  Panel,
  SuccessBanner,
  Switch,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import { when } from '../../lib/format'

type RolesPayload = {
  summary?: { total: number; platform: number; garage_templates: number }
  roles: Role[]
  permissions: {
    grouped: PermissionGroup[]
    platform?: { grouped: PermissionGroup[] }
    tenant?: { grouped: PermissionGroup[] }
  }
  generated_at?: string
}

type SyncResult = {
  role: Role
  updated_tenants?: number
}

const MODULE_LABELS: Record<string, string> = {
  platform: 'Platform console',
  tenancy: 'Garage settings',
  organization: 'Branches & org',
  identity: 'Users & security',
  crm: 'Customers',
  vehicle: 'Vehicles',
  scheduling: 'Appointments',
  work_order: 'Work orders',
  inventory: 'Inventory',
  billing: 'Billing',
  reporting: 'Reports',
  audit: 'Audit',
}

type RealmFilter = 'all' | 'platform' | 'tenant'

export function PlatformRolesPage({ embedded = false }: { embedded?: boolean }) {
  const api = useApi()
  const { platformUser, refreshMe } = useAuth()
  const { success, setSuccess } = useSuccessMessage()
  const [roles, setRoles] = useState<Role[]>([])
  const [summary, setSummary] = useState<RolesPayload['summary'] | null>(null)
  const [platformGroups, setPlatformGroups] = useState<PermissionGroup[]>([])
  const [tenantGroups, setTenantGroups] = useState<PermissionGroup[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [draft, setDraft] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [q, setQ] = useState('')
  const [realmFilter, setRealmFilter] = useState<RealmFilter>('all')
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    try {
      const data = await api.get<RolesPayload>('/platform/roles')
      const list = Array.isArray(data?.roles) ? data.roles : []
      setRoles(list)
      setSummary(data?.summary || null)
      setPlatformGroups(data?.permissions?.platform?.grouped || data?.permissions?.grouped || [])
      setTenantGroups(data?.permissions?.tenant?.grouped || [])
      setGeneratedAt(data?.generated_at || null)
      setSelected((prev) => {
        if (prev && list.some((r) => r.uuid === prev)) return prev
        return (
          list.find((r) => r.code === 'platform_user')?.uuid ||
          list.find((r) => r.code === 'platform_owner')?.uuid ||
          list[0]?.uuid ||
          null
        )
      })
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load roles')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return roles.filter((r) => {
      if (realmFilter === 'platform' && r.realm !== 'platform') return false
      if (realmFilter === 'tenant' && r.realm !== 'tenant') return false
      if (!needle) return true
      return r.name.toLowerCase().includes(needle) || r.code.toLowerCase().includes(needle)
    })
  }, [roles, q, realmFilter])

  const active = useMemo(() => roles.find((r) => r.uuid === selected) || null, [roles, selected])

  useEffect(() => {
    if (active) setDraft([...(active.permissions || [])])
    // Reset draft only when switching roles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.uuid])

  const activeGroups = useMemo(() => {
    if (!active) return []
    return active.realm === 'platform' ? platformGroups : tenantGroups
  }, [active, platformGroups, tenantGroups])

  const grantedCount = draft.length
  const catalogCount = useMemo(
    () => activeGroups.reduce((n, g) => n + g.permissions.length, 0),
    [activeGroups],
  )

  const dirty =
    Boolean(active) &&
    !active?.is_locked &&
    JSON.stringify([...draft].sort()) !== JSON.stringify([...(active?.permissions || [])].sort())

  function toggle(code: string) {
    if (!active || active.is_locked) return
    setDraft((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]))
  }

  function selectAllModule(modulePerms: string[], on: boolean) {
    if (!active || active.is_locked) return
    setDraft((prev) => {
      if (on) return Array.from(new Set([...prev, ...modulePerms]))
      return prev.filter((c) => !modulePerms.includes(c))
    })
  }

  async function save() {
    if (!active || active.is_locked || !dirty) return
    setSaving(true)
    try {
      const result = await api.put<SyncResult>(`/platform/roles/${encodeURIComponent(active.uuid)}/permissions`, {
        permissions: draft,
      })
      const updated = result.role
      setRoles((prev) => prev.map((r) => (r.uuid === updated.uuid ? { ...r, ...updated } : r)))
      setDraft([...(updated.permissions || [])])
      const tenantNote =
        result.updated_tenants && result.updated_tenants > 0
          ? ` Applied to ${result.updated_tenants} garage(s).`
          : ''
      setSuccess(`Permissions saved for ${updated.name}.${tenantNote}`)
      setError(null)

      if (platformUser?.role === updated.code) {
        await refreshMe()
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save permissions')
    } finally {
      setSaving(false)
    }
  }

  const body = (
    <>
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {!embedded ? (
        <section className="mb-6 grid gap-3 sm:grid-cols-3">
          <StatCard label="All roles" value={summary?.total ?? roles.length} />
          <StatCard label="Platform operators" value={summary?.platform ?? 0} tone="brand" />
          <StatCard label="Garage templates" value={summary?.garage_templates ?? 0} tone="ok" />
        </section>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(16rem,18rem)_1fr]">
        <Panel className="!p-0 overflow-hidden self-start">
          <div className="border-b border-line px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">Role catalog</p>
            <p className="mt-1 text-xs text-ink-muted">
              {loading ? 'Loading…' : `${filtered.length} of ${roles.length}`}
            </p>
          </div>
          <div className="space-y-2 border-b border-line px-3 py-3">
            <Input
              className="!py-2 text-sm"
              placeholder="Search roles…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'All'],
                  ['platform', 'Platform'],
                  ['tenant', 'Garage'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRealmFilter(value)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    realmFilter === value
                      ? 'bg-brand text-white'
                      : 'bg-surface text-ink-muted hover:bg-line/60'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-[min(32rem,70vh)] overflow-y-auto p-2">
            {loading ? (
              <div className="space-y-2 p-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-surface" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState title="No roles match" hint="Clear search or filters." />
            ) : (
              <ul className="space-y-1">
                {filtered.map((role) => {
                  const selectedRow = selected === role.uuid
                  return (
                    <li key={role.uuid}>
                      <button
                        type="button"
                        onClick={() => setSelected(role.uuid)}
                        className={`flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                          selectedRow ? 'bg-brand text-white shadow-sm' : 'hover:bg-surface'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block font-semibold leading-snug">{role.name}</span>
                          <span
                            className={`mt-0.5 block font-mono text-[11px] ${
                              selectedRow ? 'text-white/75' : 'text-ink-muted'
                            }`}
                          >
                            {role.code}
                          </span>
                          <span
                            className={`mt-1 block text-[11px] ${
                              selectedRow ? 'text-white/70' : 'text-ink-muted'
                            }`}
                          >
                            {role.permission_count} permissions ·{' '}
                            {role.realm === 'platform' ? 'Platform' : 'Garage'}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          {role.is_locked ? (
                            <Badge tone={selectedRow ? 'brand' : 'warn'}>Locked</Badge>
                          ) : null}
                          {role.is_template ? (
                            <Badge tone={selectedRow ? 'brand' : 'neutral'}>Template</Badge>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Panel>

        <Panel className="!p-0 overflow-hidden min-w-0">
          {!active ? (
            <div className="p-8">
              <EmptyState title="Select a role" hint="Choose a platform or garage role from the catalog." />
            </div>
          ) : (
            <>
              <div className="border-b border-line px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl font-semibold text-ink">{active.name}</h2>
                      <Badge tone={active.realm === 'platform' ? 'brand' : 'neutral'}>
                        {active.realm === 'platform' ? 'Platform' : 'Garage template'}
                      </Badge>
                      {active.is_locked ? <Badge tone="warn">Locked</Badge> : null}
                      {active.is_system ? <Badge tone="neutral">System</Badge> : null}
                    </div>
                    <p className="mt-1 font-mono text-xs text-ink-muted">{active.code}</p>
                    <p className="mt-2 max-w-2xl text-sm text-ink-muted">
                      {active.realm === 'platform'
                        ? active.is_locked
                          ? 'Platform Owner has full SaaS console access and cannot be edited. Assign this role to trusted operators on Platform Users.'
                          : 'Toggle platform console capabilities for this operator role. Changes apply immediately to users with this role after they refresh or re-login.'
                        : active.is_locked
                          ? 'Tenant Owner is provisioned for every garage and stays locked with full garage permissions.'
                          : 'Editing a garage template updates that role across all provisioned garages.'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <div className="text-right">
                      <p className="font-display text-2xl font-bold tabular-nums text-ink">
                        {grantedCount}
                        <span className="text-base font-semibold text-ink-muted">/{catalogCount}</span>
                      </p>
                      <p className="text-xs text-ink-muted">permissions granted</p>
                    </div>
                    {!active.is_locked ? (
                      <Button type="button" disabled={!dirty || saving} onClick={() => void save()}>
                        {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
                      </Button>
                    ) : null}
                  </div>
                </div>
                {active.realm === 'platform' ? (
                  <div className="mt-3">
                    <Link to="/platform/users" className="text-sm font-semibold text-brand hover:underline">
                      Assign to platform users →
                    </Link>
                  </div>
                ) : null}
              </div>

              <div className="max-h-[min(36rem,70vh)] space-y-5 overflow-y-auto px-5 py-4">
                {activeGroups.length === 0 ? (
                  <EmptyState title="No permission catalog" />
                ) : (
                  activeGroups.map((group) => {
                    const codes = group.permissions.map((p) => p.code)
                    const allOn = codes.every((c) => draft.includes(c))
                    return (
                      <div key={group.module}>
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                            {MODULE_LABELS[group.module] || group.module}
                          </p>
                          {!active.is_locked ? (
                            <button
                              type="button"
                              className="text-xs font-semibold text-brand hover:underline"
                              onClick={() => selectAllModule(codes, !allOn)}
                            >
                              {allOn ? 'Clear module' : 'Grant module'}
                            </button>
                          ) : null}
                        </div>
                        <div className="divide-y divide-line rounded-xl border border-line">
                          {group.permissions.map((perm) => {
                            const on = draft.includes(perm.code)
                            return (
                              <div
                                key={perm.code}
                                className="flex items-center justify-between gap-4 px-4 py-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-ink">{perm.name}</p>
                                  <p className="font-mono text-[11px] text-ink-muted">{perm.code}</p>
                                </div>
                                <Switch
                                  checked={on}
                                  disabled={active.is_locked || saving}
                                  onChange={() => toggle(perm.code)}
                                  label={perm.name}
                                />
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </>
          )}
        </Panel>
      </div>
    </>
  )

  if (embedded) {
    return (
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold">Role catalog</h2>
          <div className="flex gap-2">
            {!active?.is_locked ? (
              <Button type="button" className="!text-xs" disabled={!dirty || saving} onClick={() => void save()}>
                {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
              </Button>
            ) : null}
            <Button type="button" variant="ghost" className="!text-xs" onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>
        {body}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">User management</p>
              <Badge tone="neutral">RBAC</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Roles
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Edit permissions for platform operator roles (Platform Owner is locked) and garage staff role templates.
              Saved changes apply to assigned users and provisioned garages.
            </p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/users"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Platform users
            </Link>
            <Link
              to="/platform/permissions"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Permissions
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>
      </header>
      {body}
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
  tone?: 'neutral' | 'ok' | 'brand'
}) {
  const bar =
    tone === 'ok'
      ? 'from-emerald-500 to-emerald-700'
      : tone === 'brand'
        ? 'from-brand to-brand-deep'
        : 'from-brand to-brand-deep'

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${bar}`} />
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-display text-3xl font-bold tabular-nums">{value}</p>
    </div>
  )
}
