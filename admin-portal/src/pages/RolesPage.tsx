import { useEffect, useMemo, useState } from 'react'
import { ApiError } from '../api/client'
import { useApi } from '../api/useApi'
import type { PermissionGroup, Role } from '../api/types'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Panel,
  Switch,
} from '../components/ui'

const MODULE_LABELS: Record<string, string> = {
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

export function RolesPage() {
  const api = useApi()
  const [roles, setRoles] = useState<Role[]>([])
  const [groups, setGroups] = useState<PermissionGroup[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [draft, setDraft] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function load() {
    try {
      const [r, p] = await Promise.all([
        api.get<Role[]>('/staff/roles'),
        api.get<{ grouped: PermissionGroup[] }>('/staff/permissions'),
      ])
      setRoles(Array.isArray(r) ? r : [])
      setGroups(p?.grouped || [])
      setError(null)
      if (!selected && Array.isArray(r) && r[0]) {
        setSelected(r[0].uuid)
        setDraft(r[0].permissions)
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load roles')
    }
  }

  useEffect(() => {
    load()
  }, [])

  const active = useMemo(() => roles.find((r) => r.uuid === selected) || null, [roles, selected])

  useEffect(() => {
    if (active) setDraft(active.permissions)
  }, [active?.uuid])

  function toggle(code: string) {
    if (!active || active.is_locked) return
    setDraft((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]))
  }

  async function save() {
    if (!active || active.is_locked) return
    setSaving(true)
    try {
      await api.put(`/staff/roles/${active.uuid}/permissions`, { permissions: draft })
      await load()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const dirty = active && !active.is_locked && JSON.stringify([...draft].sort()) !== JSON.stringify([...(active.permissions || [])].sort())

  return (
    <div>
      <PageHeader
        title="Roles & access"
        subtitle="Garage staff roles for this tenant. Platform roles & permissions are under Settings → RBAC."
      />
      <ErrorBanner message={error} />

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <Panel className="!p-3">
          <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Roles</p>
          <div className="space-y-1">
            {roles.map((role) => (
              <button
                key={role.uuid}
                type="button"
                onClick={() => setSelected(role.uuid)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition ${
                  selected === role.uuid ? 'bg-brand text-white' : 'hover:bg-surface'
                }`}
              >
                <span>
                  <span className="block font-semibold">{role.name}</span>
                  <span className={`text-xs ${selected === role.uuid ? 'text-blue-100' : 'text-ink-muted'}`}>
                    {role.permission_count} permissions
                  </span>
                </span>
                {role.is_locked ? (
                  <Badge tone={selected === role.uuid ? 'brand' : 'warn'}>Locked</Badge>
                ) : null}
              </button>
            ))}
          </div>
        </Panel>

        <Panel>
          {!active ? (
            <EmptyState title="Select a role" />
          ) : (
            <>
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div>
                  <h2 className="font-display text-xl font-semibold">{active.name}</h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    {active.is_locked
                      ? 'Tenant Owner always has full garage access across all branches. Permissions cannot be reduced.'
                      : 'Enable only what this role needs. Prefer least privilege.'}
                  </p>
                </div>
                {!active.is_locked ? (
                  <Button onClick={save} disabled={!dirty || saving}>
                    {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
                  </Button>
                ) : null}
              </div>

              <div className="space-y-6">
                {groups.map((group) => (
                  <div key={group.module}>
                    <h3 className="mb-3 font-display text-sm font-semibold text-ink">
                      {MODULE_LABELS[group.module] || group.module}
                    </h3>
                    <div className="divide-y divide-line rounded-xl border border-line">
                      {group.permissions.map((perm) => {
                        const on = draft.includes(perm.code)
                        return (
                          <div key={perm.code} className="flex items-center justify-between gap-4 px-4 py-3">
                            <div>
                              <p className="text-sm font-semibold text-ink">{perm.name}</p>
                              <p className="font-mono text-[11px] text-ink-muted">{perm.code}</p>
                            </div>
                            <Switch
                              checked={on}
                              disabled={active.is_locked}
                              onChange={() => toggle(perm.code)}
                              label={perm.name}
                            />
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </Panel>
      </div>
    </div>
  )
}
