import { useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import type { NavItem, NavSection } from '../nav/types'

function itemPath(to: string) {
  return to.split('?')[0]
}

function parseNavTo(to: string) {
  const [path, qs = ''] = to.split('?')
  return { path, qs }
}

function queryMatches(wantQs: string, search: string) {
  if (!wantQs) return true
  const want = new URLSearchParams(wantQs)
  const have = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  for (const [k, v] of want.entries()) {
    if (have.get(k) !== v) return false
  }
  return true
}

function pathMatches(itemPathValue: string, pathname: string) {
  // Index / section roots must be exact — everything else is a child of /platform
  if (itemPathValue === '/' || itemPathValue === '/platform') {
    return pathname === itemPathValue
  }
  return pathname === itemPathValue || pathname.startsWith(`${itemPathValue}/`)
}

/**
 * Active when this nav target is the most specific match for the current URL.
 * Prevents parents like /platform/settings from highlighting on /platform/settings/rbac.
 */
export function isItemActive(to: string, pathname: string, search: string, allTos: string[]) {
  const { path, qs } = parseNavTo(to)

  if (!pathMatches(path, pathname)) return false
  if (!queryMatches(qs, search)) return false

  for (const other of allTos) {
    if (other === to) continue
    const o = parseNavTo(other)
    if (!pathMatches(o.path, pathname)) continue
    if (!queryMatches(o.qs, search)) continue

    // Longer path prefix wins (e.g. /settings/rbac over /settings)
    if (o.path.length > path.length && (o.path === path || o.path.startsWith(`${path}/`))) {
      return false
    }

    // Same path: a query-specific sibling that matches beats a bare path
    if (o.path === path && o.qs && !qs) {
      return false
    }

    // Same path: more query params = more specific
    if (o.path === path && o.qs && qs) {
      const otherCount = [...new URLSearchParams(o.qs)].length
      const thisCount = [...new URLSearchParams(qs)].length
      if (otherCount > thisCount) return false
    }
  }

  return true
}

function sectionIsActive(section: NavSection, pathname: string, search: string, allTos: string[]) {
  return section.items.some((i) => isItemActive(i.to, pathname, search, allTos))
}

function collectNavTos(sections: NavSection[]) {
  return sections.flatMap((s) => s.items.map((i) => i.to))
}

function NavBadge({ live }: { live?: boolean }) {
  if (live !== false) return null
  return (
    <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
      Soon
    </span>
  )
}

function LinkRow({
  to,
  label,
  live,
  collapsed,
  allTos,
}: {
  to: string
  label: string
  live?: boolean
  collapsed?: boolean
  allTos: string[]
}) {
  const location = useLocation()
  const active = isItemActive(to, location.pathname, location.search, allTos)
  const end = itemPath(to) === '/' || itemPath(to) === '/platform'

  return (
    <NavLink
      to={to}
      end={end}
      title={label}
      className={`group relative flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
        active
          ? 'bg-brand text-white shadow-[0_8px_20px_-12px_rgba(196,92,38,0.85)]'
          : 'text-slate-300 hover:bg-white/8 hover:text-white'
      } ${collapsed ? 'justify-center px-2' : ''}`}
    >
      {collapsed ? (
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold ${
            active ? 'bg-white/20' : 'bg-white/5 text-slate-200'
          }`}
        >
          {label.slice(0, 1).toUpperCase()}
        </span>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <NavBadge live={live} />
        </>
      )}
    </NavLink>
  )
}

export function SidebarNav({
  sections,
  collapsed = false,
}: {
  sections: NavSection[]
  collapsed?: boolean
}) {
  const location = useLocation()
  const allTos = useMemo(() => collectNavTos(sections), [sections])

  const activeSectionIds = useMemo(() => {
    const ids = new Set<string>()
    sections.forEach((s) => {
      if (sectionIsActive(s, location.pathname, location.search, allTos)) ids.add(s.id)
    })
    return ids
  }, [sections, location.pathname, location.search, allTos])

  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(activeSectionIds))

  useEffect(() => {
    setOpenIds((prev) => {
      const next = new Set(prev)
      activeSectionIds.forEach((id) => next.add(id))
      return next
    })
  }, [activeSectionIds])

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3 scrollbar-thin">
      {sections.map((section) => {
        // Single child → promote to a top-level link (no accordion)
        if (section.items.length === 1) {
          const only = section.items[0]
          return (
            <LinkRow
              key={section.id}
              to={only.to}
              label={section.label}
              live={only.live}
              collapsed={collapsed}
              allTos={allTos}
            />
          )
        }

        const open = openIds.has(section.id)
        const parentActive = activeSectionIds.has(section.id)

        if (collapsed) {
          return (
            <div key={section.id} className="relative group/section">
              <button
                type="button"
                title={section.label}
                onClick={() => toggle(section.id)}
                className={`flex w-full items-center justify-center rounded-xl px-2 py-2.5 transition ${
                  parentActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-xs font-bold">
                  {section.label.slice(0, 1).toUpperCase()}
                </span>
              </button>
              {open ? (
                <div className="absolute left-full top-0 z-40 ml-2 w-56 rounded-2xl border border-white/10 bg-navy-soft p-2 shadow-2xl">
                  <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    {section.label}
                  </p>
                  <div className="space-y-0.5">
                    {section.items.map((item) => (
                      <LinkRow
                        key={`${section.id}-${item.to}-${item.label}`}
                        to={item.to}
                        label={item.label}
                        live={item.live}
                        allTos={allTos}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )
        }

        return (
          <div key={section.id} className="mb-0.5">
            <button
              type="button"
              onClick={() => toggle(section.id)}
              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                parentActive
                  ? 'bg-white/8 text-white'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
              }`}
            >
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em]">{section.label}</span>
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-md text-[10px] transition ${
                  open ? 'rotate-90 bg-white/10' : 'bg-transparent'
                }`}
              >
                ›
              </span>
            </button>
            <div
              className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
              }`}
            >
              <div className="overflow-hidden">
                <div className="mt-0.5 space-y-0.5 border-l border-white/10 ml-3 pl-2">
                  {section.items.map((item: NavItem) => (
                    <LinkRow
                      key={`${section.id}-${item.to}-${item.label}`}
                      to={item.to}
                      label={item.label}
                      live={item.live}
                      allTos={allTos}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </nav>
  )
}
