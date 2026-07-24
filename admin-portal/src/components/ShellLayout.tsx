import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import type { NavSection } from '../nav/types'
import { SidebarNav } from './SidebarNav'

const COLLAPSE_KEY = 'gms.sidebar.collapsed'

type ShellLayoutProps = {
  brand: string
  brandHint: string
  sections: NavSection[]
  filterValue: string
  onFilterChange: (value: string) => void
  footer: ReactNode
  topBar: ReactNode
  children: ReactNode
}

export function ShellLayout({
  brand,
  brandHint,
  sections,
  filterValue,
  onFilterChange,
  footer,
  topBar,
  children,
}: ShellLayoutProps) {
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [collapsed])

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mobileOpen])

  function renderSidebar(opts: { collapsed: boolean; showClose?: boolean }) {
    return (
      <>
        <div className={`border-b border-white/10 ${opts.collapsed ? 'px-2 py-4' : 'px-4 py-4'}`}>
          <div className={`flex items-start gap-2 ${opts.collapsed ? 'flex-col items-center' : ''}`}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-brand-deep text-sm font-bold text-white shadow-lg shadow-brand/25">
              G
            </div>
            {!opts.collapsed ? (
              <div className="min-w-0 flex-1">
                <p className="font-display text-base font-semibold tracking-tight text-white">{brand}</p>
                <p className="truncate text-[11px] text-slate-400">{brandHint}</p>
              </div>
            ) : null}
            <button
              type="button"
              className="hidden rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:inline-flex"
              title={opts.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setCollapsed((v) => !v)}
            >
              <CollapseIcon collapsed={opts.collapsed} />
            </button>
            {opts.showClose ? (
              <button
                type="button"
                className="inline-flex rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
              >
                <CloseIcon />
              </button>
            ) : null}
          </div>
          {!opts.collapsed ? (
            <div className="relative mt-3">
              <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-500">
                <SearchIcon />
              </span>
              <input
                value={filterValue}
                onChange={(e) => onFilterChange(e.target.value)}
                placeholder="Search menu…"
                className="w-full rounded-xl border border-white/10 bg-white/5 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 outline-none transition focus:border-brand/60 focus:bg-white/8"
              />
            </div>
          ) : null}
        </div>

        <SidebarNav sections={sections} collapsed={opts.collapsed} />

        <div className={`border-t border-white/10 ${opts.collapsed ? 'p-2' : 'p-3'}`}>
          {opts.collapsed ? (
            <div
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-xs font-bold text-white"
              title={typeof footer === 'string' ? footer : 'Account'}
            >
              •
            </div>
          ) : (
            footer
          )}
        </div>
      </>
    )
  }

  return (
    <div className="min-h-screen bg-navy">
      <div className="flex min-h-screen">
        <aside
          className={`sticky top-0 z-30 hidden h-screen shrink-0 flex-col border-r border-white/10 bg-navy text-white transition-[width] duration-200 lg:flex ${
            collapsed ? 'w-[4.75rem]' : 'w-[17.5rem]'
          }`}
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(196,92,38,0.18),_transparent_55%)]" />
          <div className="relative flex h-full flex-col">{renderSidebar({ collapsed })}</div>
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-ink/50 backdrop-blur-[2px]"
              aria-label="Close sidebar overlay"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="absolute inset-y-0 left-0 flex w-[min(19rem,88vw)] flex-col border-r border-white/10 bg-navy text-white shadow-2xl">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(196,92,38,0.18),_transparent_55%)]" />
              <div className="relative flex h-full flex-col">
                {renderSidebar({ collapsed: false, showClose: true })}
              </div>
            </aside>
          </div>
        ) : null}

        <div
          className="garage-workspace-bg workspace-glass relative flex min-w-0 flex-1 flex-col"
          data-bg={workspaceBgKey(location.pathname)}
        >
          <header className="sticky top-0 z-20 border-b border-line/70 bg-panel/70 backdrop-blur-md">
            <div className="flex items-center gap-3 px-3 py-2.5 sm:px-5">
              <button
                type="button"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-white/80 text-ink hover:bg-white lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
              >
                <MenuIcon />
              </button>
              <button
                type="button"
                className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-white/80 text-ink hover:bg-white lg:inline-flex"
                onClick={() => setCollapsed((v) => !v)}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-label="Toggle sidebar"
              >
                <CollapseIcon collapsed={collapsed} dark />
              </button>
              <div className="min-w-0 flex-1">{topBar}</div>
            </div>
          </header>
          <main className="relative z-[1] flex-1 p-4 sm:p-5 md:p-7">{children}</main>
        </div>
      </div>
    </div>
  )
}

/** Rotate garage photos by route so sections feel distinct. */
function workspaceBgKey(pathname: string): string {
  const map: Record<string, string> = {
    '/': '2',
    '/customers': '1',
    '/vehicles': '1c',
    '/appointments': '3',
    '/work-orders': '2b',
    '/job-cards': '2b',
    '/parts': '4',
    '/stock': '4',
    '/invoices': '5',
    '/estimates': '5',
    '/reports': '6',
    '/settings': '1b',
    '/team': '3',
    '/audit': '6',
    '/platform': '2',
  }
  const hit = Object.keys(map).find((k) => pathname === k || (k !== '/' && pathname.startsWith(k)))
  return hit ? map[hit] : '2'
}

function MenuIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function CollapseIcon({ collapsed, dark }: { collapsed: boolean; dark?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={dark ? 'text-ink' : undefined}
    >
      {collapsed ? (
        <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16.5 16.5L20 20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
