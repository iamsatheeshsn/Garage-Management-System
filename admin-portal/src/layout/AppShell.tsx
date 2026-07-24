import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useApi } from '../api/useApi'
import type { BranchRef } from '../api/types'
import { useAuth, useBranchOptions } from '../auth/AuthContext'
import { ChangePasswordModal } from '../components/ChangePasswordModal'
import { ShellLayout } from '../components/ShellLayout'
import { Select } from '../components/ui'
import { filterNav, resolveStaffNav } from '../nav/filterNav'

export function AppShell() {
  const {
    staffUser,
    tenant,
    branchId,
    setBranchId,
    logout,
    hasPermission,
    canAccessAllBranches,
    isTenantOwner,
  } = useAuth()
  const assigned = useBranchOptions()
  const api = useApi()
  const location = useLocation()
  const [allBranches, setAllBranches] = useState<BranchRef[]>([])
  const [query, setQuery] = useState('')
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)

  useEffect(() => {
    if (!canAccessAllBranches) return
    api
      .getPage<BranchRef[]>('/staff/branches', { page: 1, per_page: 100 })
      .then((res) => setAllBranches(Array.isArray(res.data) ? res.data : []))
      .catch(() => setAllBranches([]))
  }, [canAccessAllBranches])

  const branches = canAccessAllBranches ? allBranches : assigned
  const roleCodes = staffUser?.roles?.map((r) => r.code) || []

  const sections = useMemo(() => {
    let nav = filterNav(resolveStaffNav(roleCodes), { hasPermission, roleCodes })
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
  }, [hasPermission, roleCodes.join(','), query])

  const roleLabel = isTenantOwner ? 'Garage Owner' : staffUser?.roles[0]?.name || 'Staff'

  return (
    <ShellLayout
      brand="GMS"
      brandHint={`${tenant || 'garage'} · ${roleLabel}`}
      sections={sections}
      filterValue={query}
      onFilterChange={setQuery}
      footer={
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
          <p className="truncate text-sm font-semibold text-white">{staffUser?.name}</p>
          <p className="truncate text-[11px] text-slate-400">{staffUser?.email}</p>
          <p className="mt-2 inline-flex rounded-lg bg-brand/20 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-orange-100">
            {canAccessAllBranches ? 'All branches' : 'Branch scoped'}
          </p>
        </div>
      }
      topBar={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">Workspace</p>
            <p className="truncate text-sm font-semibold text-ink">
              {tenant?.toUpperCase()} · {roleLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-line bg-white px-2.5 py-1.5 shadow-sm">
              <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-ink-muted sm:inline">
                Branch
              </span>
              {canAccessAllBranches ? (
                <Select
                  className="min-w-[9rem] border-0 bg-transparent py-1 shadow-none sm:min-w-[12rem]"
                  value={branchId || ''}
                  onChange={(e) => setBranchId(e.target.value || null)}
                >
                  <option value="">All branches</option>
                  {branches.map((b) => (
                    <option key={b.uuid} value={b.uuid}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </Select>
              ) : (
                <Select
                  className="min-w-[9rem] border-0 bg-transparent py-1 shadow-none sm:min-w-[12rem]"
                  value={branchId || ''}
                  onChange={(e) => setBranchId(e.target.value)}
                >
                  {branches.map((b) => (
                    <option key={b.uuid} value={b.uuid}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </Select>
              )}
            </div>
            <NavLink
              to="/garage-workflow"
              className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                location.pathname.startsWith('/garage-workflow') ||
                location.pathname.startsWith('/service-progress') ||
                location.pathname.startsWith('/vehicle-inspection') ||
                location.pathname.startsWith('/workflow')
                  ? 'bg-brand text-white'
                  : 'border border-line bg-white text-brand hover:bg-surface'
              }`}
            >
              Floor
            </NavLink>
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
