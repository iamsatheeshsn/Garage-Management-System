import type { ApiErrorBody, PageMeta, Paginated } from './types'

const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1'

export function normalizePageMeta(data: unknown, meta?: Partial<PageMeta> | null, perPage = 10): PageMeta {
  const totalFromData = Array.isArray(data) ? data.length : 0
  const total = Number(meta?.total ?? totalFromData)
  const current = Math.max(1, Number(meta?.current_page ?? 1))
  const last = Math.max(1, Number(meta?.last_page ?? (total > 0 ? Math.ceil(total / (meta?.per_page ?? perPage)) : 1)))
  return {
    current_page: current,
    last_page: last,
    total,
    per_page: meta?.per_page != null ? Number(meta.per_page) : perPage,
    ...(meta?.summary ? { summary: meta.summary } : {}),
    ...(meta?.filters ? { filters: meta.filters } : {}),
  }
}

export class ApiError extends Error {
  code: string
  status: number
  fields?: Record<string, string[]>

  constructor(message: string, code: string, status: number, fields?: Record<string, string[]>) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.fields = fields
  }
}

type RequestOptions = {
  method?: string
  body?: unknown
  tenant?: string | null
  token?: string | null
  branchId?: string | null
  signal?: AbortSignal
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }
  if (!isForm) {
    headers['Content-Type'] = 'application/json'
  }

  if (options.tenant) headers['X-Tenant'] = options.tenant
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  if (options.branchId) headers['X-Branch-Id'] = options.branchId

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body:
      options.body === undefined
        ? undefined
        : isForm
          ? (options.body as FormData)
          : JSON.stringify(options.body),
    signal: options.signal,
  })

  const json = await res.json().catch(() => null)

  if (!res.ok) {
    const err = (json as ApiErrorBody | null)?.error
    throw new ApiError(
      err?.message || `Request failed (${res.status})`,
      err?.code || 'HTTP_ERROR',
      res.status,
      err?.fields,
    )
  }

  return (json?.data ?? json) as T
}

/** Like apiRequest but keeps pagination meta from the API envelope. */
export async function apiRequestPage<T>(path: string, options: RequestOptions = {}): Promise<Paginated<T>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }

  if (options.tenant) headers['X-Tenant'] = options.tenant
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  if (options.branchId) headers['X-Branch-Id'] = options.branchId

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  })

  const json = await res.json().catch(() => null)

  if (!res.ok) {
    const err = (json as ApiErrorBody | null)?.error
    throw new ApiError(
      err?.message || `Request failed (${res.status})`,
      err?.code || 'HTTP_ERROR',
      res.status,
      err?.fields,
    )
  }

  const data = (json?.data ?? json) as T
  return {
    data,
    meta: normalizePageMeta(data, json?.meta ?? null),
  }
}

export async function downloadCsv(
  path: string,
  options: {
    token?: string | null
    tenant?: string | null
    branchId?: string | null
    query?: Record<string, string | number | undefined | null>
  } = {},
): Promise<void> {
  const headers: Record<string, string> = { Accept: 'text/csv' }
  if (options.tenant) headers['X-Tenant'] = options.tenant
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  if (options.branchId) headers['X-Branch-Id'] = options.branchId

  const urlPath = options.query ? withQuery(path, options.query) : path
  const res = await fetch(`${API_BASE}${urlPath}`, { headers })

  if (!res.ok) {
    const json = await res.json().catch(() => null)
    const err = (json as ApiErrorBody | null)?.error
    throw new ApiError(
      err?.message || `Export failed (${res.status})`,
      err?.code || 'HTTP_ERROR',
      res.status,
      err?.fields,
    )
  }

  const blob = await res.blob()
  const disposition = res.headers.get('content-disposition') || ''
  const match = /filename="?([^";]+)"?/i.exec(disposition)
  const filename = match?.[1] || 'gms-report.csv'
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(href)
}

export function withQuery(path: string, params: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  })
  const qs = q.toString()
  return qs ? `${path}?${qs}` : path
}

export async function downloadFile(
  path: string,
  options: {
    token?: string | null
    tenant?: string | null
    branchId?: string | null
    fallbackName?: string
  } = {},
): Promise<void> {
  const headers: Record<string, string> = { Accept: '*/*' }
  if (options.tenant) headers['X-Tenant'] = options.tenant
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  if (options.branchId) headers['X-Branch-Id'] = options.branchId

  const res = await fetch(`${API_BASE}${path}`, { headers })
  if (!res.ok) {
    const json = await res.json().catch(() => null)
    const err = (json as ApiErrorBody | null)?.error
    throw new ApiError(
      err?.message || `Download failed (${res.status})`,
      err?.code || 'HTTP_ERROR',
      res.status,
      err?.fields,
    )
  }

  const blob = await res.blob()
  const disposition = res.headers.get('content-disposition') || ''
  const match = /filename\*?=(?:UTF-8''|")?([^\";]+)"?/i.exec(disposition)
  const filename = decodeURIComponent(match?.[1] || options.fallbackName || 'download')
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(href)
}
