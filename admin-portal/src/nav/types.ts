export type NavItem = {
  to: string
  label: string
  /** Any of these permissions unlock the item */
  perms?: string[]
  /** Any of these role codes unlock the item (staff) */
  roles?: string[]
  /** true = live module; false = placeholder shell */
  live?: boolean
}

export type NavSection = {
  id: string
  label: string
  items: NavItem[]
  perms?: string[]
  roles?: string[]
}
