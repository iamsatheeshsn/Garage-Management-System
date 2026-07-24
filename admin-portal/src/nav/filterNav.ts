import type { NavItem, NavSection } from './types'
import { defaultStaffNav, staffNavByRole } from './staffNav'

function itemVisible(
  item: NavItem,
  opts: { hasPermission: (...c: string[]) => boolean; roleCodes: string[] },
): boolean {
  const permOk = !item.perms?.length || opts.hasPermission(...item.perms)
  const roleOk = !item.roles?.length || item.roles.some((r) => opts.roleCodes.includes(r))
  if (item.perms?.length && item.roles?.length) return permOk || roleOk
  if (item.perms?.length) return permOk
  if (item.roles?.length) return roleOk
  return true
}

function sectionVisible(
  section: NavSection,
  opts: { hasPermission: (...c: string[]) => boolean; roleCodes: string[] },
): boolean {
  if (section.perms?.length && !opts.hasPermission(...section.perms)) return false
  if (section.roles?.length && !section.roles.some((r) => opts.roleCodes.includes(r))) return false
  return section.items.some((item) => itemVisible(item, opts))
}

export function filterNav(
  sections: NavSection[],
  opts: { hasPermission: (...c: string[]) => boolean; roleCodes: string[] },
): NavSection[] {
  return sections
    .filter((s) => sectionVisible(s, opts))
    .map((s) => ({
      ...s,
      items: s.items.filter((item) => itemVisible(item, opts)),
    }))
    .filter((s) => s.items.length > 0)
}

/** Pick the richest matching role blueprint, else owner defaults filtered by perms */
export function resolveStaffNav(roleCodes: string[]): NavSection[] {
  if (roleCodes.includes('tenant_owner')) return staffNavByRole.tenant_owner
  const aliases: Record<string, string> = {
    mechanic: 'technician',
    workshop_supervisor: 'supervisor',
    qc_inspector: 'quality_inspector',
  }
  const normalized = roleCodes.map((c) => aliases[c] || c)
  for (const code of normalized) {
    if (staffNavByRole[code]) return staffNavByRole[code]
  }
  return defaultStaffNav
}
