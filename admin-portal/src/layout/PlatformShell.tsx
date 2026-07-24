import { useMemo, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { PlatformTenantProvider, usePlatformTenant } from '../auth/PlatformTenantContext'
import { ChangePasswordModal } from '../components/ChangePasswordModal'
import { ShellLayout } from '../components/ShellLayout'
import { Select } from '../components/ui'
import { filterNav } from '../nav/filterNav'
import { platformNav } from '../nav/platformNav'

function PlatformShellInner() {
  const { platformUser, logout, hasPermission } = useAuth()
  const {
    tenants,
    selectedTenantUuid,
    selectedTenant,
    setSelectedTenantUuid,
    loading,
    error,
    reloadTenants,
  } = usePlatformTenant()
  const [query, setQuery] = useState('')
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)

  const sections = useMemo(() => {
    const roleCodes = platformUser?.role ? [platformUser.role] : ['platform_owner']
    let nav = filterNav(platformNav, { hasPermission, roleCodes })
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      nav = nav
        .map((s) => ({
          ...s,
          items: s.items.filter((i) => i.label.toLowerCase().includes(q) || s.label.toLowerCase().includes(q)),
        }))
        .filter((s) => s.items.length > 0)
    }
    return nav
  }, [hasPermission, platformUser?.role, query])

  const roleLabel =
    platformUser?.role_name || platformUser?.role?.replaceAll('_', ' ') || 'Platform'

  return (
    <ShellLayout
      brand="GMS Platform"
      brandHint="Super Admin control plane"
      sections={sections}
      filterValue={query}
      onFilterChange={setQuery}
      footer={
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
          <p className="truncate text-sm font-semibold text-white">{platformUser?.name}</p>
          <p className="truncate text-[11px] text-slate-400">{platformUser?.email}</p>
          <p className="mt-2 capitalize text-[11px] font-semibold text-orange-100">{roleLabel}</p>
        </div>
      }
      topBar={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Garage context
            </p>
            <p className="truncate text-sm font-semibold text-ink">
              {selectedTenant
                ? `${selectedTenant.legal_name} · ${selectedTenant.slug}`
                : 'All garages'}
            </p>
            {error ? (
              <p className="mt-0.5 text-xs text-danger">
                {error}{' '}
                <button type="button" className="font-semibold underline" onClick={() => void reloadTenants()}>
                  Retry
                </button>
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-line bg-white px-2.5 py-1.5 shadow-sm">
              <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-ink-muted sm:inline">
                Garage
              </span>
              <Select
                className="min-w-[10rem] max-w-[18rem] cursor-pointer border-0 bg-transparent py-1 shadow-none focus:ring-0 sm:min-w-[14rem]"
                value={selectedTenantUuid || ''}
                disabled={loading && tenants.length === 0}
                aria-label="Select garage"
                onChange={(e) => setSelectedTenantUuid(e.target.value || null)}
              >
                <option value="">All garages</option>
                {tenants.map((t) => (
                  <option key={t.uuid} value={t.uuid}>
                    {t.legal_name} ({t.slug})
                  </option>
                ))}
              </Select>
            </div>
            <button
              type="button"
              onClick={() => setChangePasswordOpen(true)}
              className="rounded-xl border border-line bg-white px-3 py-2 text-sm font-semibold hover:bg-surface"
            >
              Change password
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="rounded-xl border border-line bg-white px-3 py-2 text-sm font-semibold hover:bg-surface"
            >
              Sign out
            </button>
          </div>
        </div>
      }
    >
      <Outlet />
      <ChangePasswordModal open={changePasswordOpen} onClose={() => setChangePasswordOpen(false)} />
    </ShellLayout>
  )
}

export function PlatformShell() {
  return (
    <PlatformTenantProvider>
      <PlatformShellInner />
    </PlatformTenantProvider>
  )
}
