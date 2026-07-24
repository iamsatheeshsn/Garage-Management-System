import { Link, useSearchParams } from 'react-router-dom'
import { Badge } from '../../components/ui'
import { PlatformPermissionsPage } from './PlatformPermissionsPage'
import { PlatformRolesPage } from './PlatformRolesPage'

type RbacTab = 'roles' | 'permissions'

/** Settings → RBAC hub — all roles & permissions are managed here */
export function PlatformRbacPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: RbacTab = raw === 'permissions' ? 'permissions' : 'roles'

  function setTab(next: RbacTab) {
    setParams(next === 'roles' ? {} : { tab: next }, { replace: true })
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Settings</p>
              <Badge tone="neutral">Access control</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">RBAC</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Manage all GMS roles and permissions in one place — edit Platform User (and garage templates);
              Platform Owner stays locked. Also available under User Management → Roles / Permissions.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/users"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Platform users
            </Link>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4" role="tablist" aria-label="RBAC sections">
          {(
            [
              ['roles', 'Roles'],
              ['permissions', 'Permissions'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                tab === id
                  ? 'bg-brand text-white shadow-sm'
                  : 'bg-surface text-ink-muted hover:bg-line/50 hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {tab === 'roles' ? <PlatformRolesPage embedded /> : <PlatformPermissionsPage embedded />}
    </div>
  )
}
