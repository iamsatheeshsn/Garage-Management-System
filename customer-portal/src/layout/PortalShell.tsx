import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTenantAuth } from '../auth/AuthContext'

function portalBgKey(pathname: string, slug: string): string {
  const base = `/${slug}`
  const map: Record<string, string> = {
    [base]: '2',
    [`${base}/vehicles`]: '1c',
    [`${base}/book`]: '3',
    [`${base}/appointments`]: '1b',
    [`${base}/jobs`]: '2b',
    [`${base}/invoices`]: '5',
    [`${base}/account/password`]: '1',
  }
  const hit = Object.keys(map).find((k) => pathname === k || pathname.startsWith(`${k}/`))
  return hit ? map[hit] : '2'
}

export function PortalShell() {
  const { slug, tenant, user, logout } = useTenantAuth()
  const location = useLocation()
  const base = `/${slug}`
  const brand = tenant?.trade_name || tenant?.legal_name || slug

  const links = [
    { to: base, label: 'Home', end: true },
    { to: `${base}/vehicles`, label: 'Vehicles' },
    { to: `${base}/book`, label: 'Book service' },
    { to: `${base}/appointments`, label: 'Appointments' },
    { to: `${base}/jobs`, label: 'Jobs' },
    { to: `${base}/invoices`, label: 'Invoices' },
  ]

  return (
    <div
      className="portal-bg portal-glass flex min-h-screen flex-col"
      data-bg={portalBgKey(location.pathname, slug)}
    >
      <header className="sticky top-0 z-20 shrink-0 border-b border-line/70 bg-panel/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 md:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-forest text-[11px] font-bold tracking-wide text-white"
              >
                {brand.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-semibold leading-tight text-ink">{brand}</p>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Customer portal
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 text-sm sm:gap-3">
            <div className="hidden text-right sm:block">
              <p className="font-semibold text-ink">{user?.customer?.display_name || user?.name}</p>
              <p className="text-xs text-ink-muted">{user?.email}</p>
            </div>
            <Link
              to={`${base}/account/password`}
              className="rounded-xl border border-line bg-white/85 px-3.5 py-2 text-sm font-semibold text-ink transition hover:bg-white"
            >
              Change password
            </Link>
            <button
              type="button"
              onClick={() => logout()}
              className="rounded-xl border border-line bg-white/85 px-3.5 py-2 text-sm font-semibold text-ink transition hover:bg-white"
            >
              Sign out
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-3 md:px-6" aria-label="Portal">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-forest text-white shadow-sm'
                    : 'text-ink-muted hover:bg-white/85 hover:text-ink'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="relative z-[1] mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-6 md:py-8">
        <Outlet />
      </main>
      <footer className="relative z-[1] mt-auto shrink-0 border-t border-line/50 bg-panel/50 py-6 text-center text-xs text-ink-muted backdrop-blur-sm">
        {brand} · Secure customer access · {slug}
      </footer>
    </div>
  )
}
