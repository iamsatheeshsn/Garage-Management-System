const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1'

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

type Options = {
  method?: string
  body?: unknown
  tenant: string
  token?: string | null
}

export async function apiRequest<T>(path: string, options: Options): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Tenant': options.tenant,
  }
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })

  const json = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(
      json?.error?.message || `Request failed (${res.status})`,
      json?.error?.code || 'HTTP_ERROR',
      res.status,
      json?.error?.fields,
    )
  }
  return (json?.data ?? json) as T
}
