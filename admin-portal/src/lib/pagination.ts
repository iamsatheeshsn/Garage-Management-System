import type { PageMeta } from '../api/types'

export const DEFAULT_PAGE_SIZE = 10

export function paginateLocal<T>(
  items: T[],
  page: number,
  perPage: number = DEFAULT_PAGE_SIZE,
): { rows: T[]; meta: PageMeta } {
  const total = items.length
  const lastPage = Math.max(1, Math.ceil(total / perPage) || 1)
  const current = Math.min(Math.max(1, page), lastPage)
  const start = (current - 1) * perPage
  return {
    rows: items.slice(start, start + perPage),
    meta: {
      current_page: current,
      last_page: lastPage,
      total,
      per_page: perPage,
    },
  }
}
