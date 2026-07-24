import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import type { PermissionGroup, Role } from '../../api/types'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  Panel,
  Select,
} from '../../components/ui'
import { when } from '../../lib/format'

type PermissionsPayload = {
  summary?: { total: number; platform: number; garage_templates: number }
  roles: Role[]
  permissions: {
    grouped: PermissionGroup[]
    platform?: { grouped: PermissionGroup[] }
    tenant?: { grouped: PermissionGroup[] }
  }
  generated_at?: string
}

type CatalogRow = {
  code: string
  name: string
  module: string
  realm: 'platform' | 'tenant'
  roles: { code: string; name: string; realm: string }[]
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

export function PlatformPermissionsPage({ embedded = false }: { embedded?: boolean }) {
  const api = useApi()
  const [roles, setRoles] = useState<Role[]>([])
  const [platformGroups, setPlatformGroups] = useState<PermissionGroup[]>([])
  const [tenantGroups, setTenantGroups] = useState<PermissionGroup[]>([])
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [realmFilter, setRealmFilter] = useState<RealmFilter>('all')
  const [moduleFilter, setModuleFilter] = useState('')
  const [copied, setCopied] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    try {
      const d = await api.get<PermissionsPayload>('/platform/roles')
      setRoles(Array.isArray(d?.roles) ? d.roles : [])
      setPlatformGroups(d?.permissions?.platform?.grouped || d?.permissions?.grouped || [])
      setTenantGroups(d?.permissions?.tenant?.grouped || [])
      setGeneratedAt(d?.generated_at || null)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load permissions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const catalog = useMemo(() => {
    const rows: CatalogRow[] = []

    for (const g of platformGroups) {
      for (const p of g.permissions) {
        rows.push({
          code: p.code,
          name: p.name,
          module: g.module,
          realm: 'platform',
          roles: [],
        })
      }
    }
    for (const g of tenantGroups) {
      for (const p of g.permissions) {
        rows.push({
          code: p.code,
          name: p.name,
          module: g.module,
          realm: 'tenant',
          roles: [],
        })
      }
    }

    const byCode = new Map(rows.map((r) => [r.code, r]))
    for (const role of roles) {
      for (const code of role.permissions || []) {
        const row = byCode.get(code)
        if (!row) continue
        row.roles.push({
          code: role.code,
          name: role.name,
          realm: role.realm || 'tenant',
        })
      }
    }

    return rows
  }, [platformGroups, tenantGroups, roles])

  const modules = useMemo(() => {
    const set = new Set(catalog.map((c) => c.module))
    return Array.from(set).sort((a, b) => (MODULE_LABELS[a] || a).localeCompare(MODULE_LABELS[b] || b))
  }, [catalog])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return catalog.filter((row) => {
      if (realmFilter !== 'all' && row.realm !== realmFilter) return false
      if (moduleFilter && row.module !== moduleFilter) return false
      if (!needle) return true
      return (
        row.name.toLowerCase().includes(needle) ||
        row.code.toLowerCase().includes(needle) ||
        row.module.toLowerCase().includes(needle) ||
        row.roles.some((r) => r.name.toLowerCase().includes(needle) || r.code.toLowerCase().includes(needle))
      )
    })
  }, [catalog, q, realmFilter, moduleFilter])

  const grouped = useMemo(() => {
    const map = new Map<string, CatalogRow[]>()
    for (const row of filtered) {
      const list = map.get(row.module) || []
      list.push(row)
      map.set(row.module, list)
    }
    return Array.from(map.entries()).sort((a, b) =>
      (MODULE_LABELS[a[0]] || a[0]).localeCompare(MODULE_LABELS[b[0]] || b[0]),
    )
  }, [filtered])

  const platformCount = catalog.filter((c) => c.realm === 'platform').length
  const garageCount = catalog.filter((c) => c.realm === 'tenant').length

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(code)
      window.setTimeout(() => setCopied((c) => (c === code ? null : c)), 1500)
    } catch {
      setError('Could not copy to clipboard')
    }
  }

  return (
    <div className="space-y-6">
      {!embedded ? (
        <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">User management</p>
                <Badge tone="neutral">RBAC</Badge>
              </div>
              <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
                Permissions
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                Browse the GMS capability catalog — platform console permissions (`platform.*`) assigned through
                Platform Owner / Platform User, plus garage staff capabilities granted by role templates. Edit grants
                under Roles.
              </p>
              {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/platform/roles"
                className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                Roles
              </Link>
              <Link
                to="/platform/users"
                className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                Platform users
              </Link>
              <Button type="button" variant="ghost" disabled={loading} onClick={() => void load()}>
                Refresh
              </Button>
            </div>
          </div>
        </header>
      ) : (
        <div className="flex justify-end">
          <Button type="button" variant="ghost" className="!text-xs" disabled={loading} onClick={() => void load()}>
            Refresh
          </Button>
        </div>
      )}

      <ErrorBanner message={error} />

      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard label="All capabilities" value={catalog.length} />
        <StatCard label="Platform (platform.*)" value={platformCount} tone="brand" />
        <StatCard label="Garage staff" value={garageCount} tone="ok" />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Capability directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `Showing ${filtered.length} of ${catalog.length}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-56"
            placeholder="Search name, code, role…"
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
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  realmFilter === value ? 'bg-brand text-white' : 'bg-surface text-ink-muted hover:bg-line/60'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <Select className="w-full sm:w-48" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
            <option value="">All modules</option>
            {modules.map((m) => (
              <option key={m} value={m}>
                {MODULE_LABELS[m] || m}
              </option>
            ))}
          </Select>
        </div>

        {loading ? (
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : grouped.length === 0 ? (
          <div className="px-5 py-12">
            <EmptyState
              title="No permissions match"
              hint={catalog.length === 0 ? 'Refresh or re-seed the permission catalog.' : 'Clear search or filters.'}
            />
          </div>
        ) : (
          <div className="divide-y divide-line">
            {grouped.map(([module, rows]) => (
              <section key={module} className="px-5 py-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold text-ink">
                      {MODULE_LABELS[module] || module}
                    </h3>
                    <p className="text-xs text-ink-muted">
                      {rows.length} permission{rows.length === 1 ? '' : 's'} ·{' '}
                      {rows[0]?.realm === 'platform' ? 'Platform console' : 'Garage operations'}
                    </p>
                  </div>
                  <Badge tone={rows[0]?.realm === 'platform' ? 'brand' : 'neutral'}>
                    {rows[0]?.realm === 'platform' ? 'platform.*' : 'garage'}
                  </Badge>
                </div>
                <ul className="grid gap-2 lg:grid-cols-2">
                  {rows.map((row) => (
                    <li
                      key={row.code}
                      className="rounded-xl border border-line bg-panel px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">{row.name}</p>
                          <button
                            type="button"
                            className="mt-1 font-mono text-[11px] text-ink-muted hover:text-brand hover:underline"
                            title="Copy permission code"
                            onClick={() => void copyCode(row.code)}
                          >
                            {row.code}
                            {copied === row.code ? (
                              <span className="ml-2 font-sans text-[10px] font-semibold text-emerald-600">
                                Copied
                              </span>
                            ) : null}
                          </button>
                        </div>
                        <Badge tone={row.realm === 'platform' ? 'brand' : 'neutral'}>
                          {row.realm === 'platform' ? 'Platform' : 'Garage'}
                        </Badge>
                      </div>
                      <div className="mt-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                          Granted by
                        </p>
                        {row.roles.length === 0 ? (
                          <p className="mt-1 text-xs text-ink-muted">Not assigned to any system role</p>
                        ) : (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {row.roles.map((r) => (
                              <Link
                                key={`${row.code}-${r.code}`}
                                to="/platform/roles"
                                className="inline-flex"
                                title={`View ${r.name} on Roles`}
                              >
                                <Badge tone={r.realm === 'platform' ? 'brand' : 'neutral'}>{r.name}</Badge>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Panel>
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
