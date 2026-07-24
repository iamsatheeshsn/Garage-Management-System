export type FieldErrors = Record<string, string>

export function required(value: unknown, label = 'This field'): string | null {
  if (value === null || value === undefined) return `${label} is required.`
  if (typeof value === 'string' && !value.trim()) return `${label} is required.`
  if (typeof value === 'number' && Number.isNaN(value)) return `${label} is required.`
  return null
}

export function email(value: string, label = 'Email'): string | null {
  const v = value.trim()
  if (!v) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return `Enter a valid ${label.toLowerCase()}.`
  return null
}

export function minLength(value: string, min: number, label = 'This field'): string | null {
  if (!value) return null
  if (value.length < min) return `${label} must be at least ${min} characters.`
  return null
}

export function positiveNumber(value: string | number, label = 'This field'): string | null {
  if (value === '' || value === null || value === undefined) return null
  const n = Number(value)
  if (Number.isNaN(n) || n < 0) return `${label} must be a valid number.`
  return null
}

/** Merge rule results; first error wins per field. */
export function collectErrors(rules: Record<string, Array<string | null | undefined>>): FieldErrors {
  const out: FieldErrors = {}
  for (const [key, list] of Object.entries(rules)) {
    const msg = list.find((m) => Boolean(m))
    if (msg) out[key] = msg as string
  }
  return out
}

export function mapApiFieldErrors(fields?: Record<string, string[]>): FieldErrors {
  if (!fields) return {}
  const out: FieldErrors = {}
  for (const [key, messages] of Object.entries(fields)) {
    if (messages?.[0]) out[key] = messages[0]
  }
  return out
}

export function hasErrors(errors: FieldErrors) {
  return Object.keys(errors).length > 0
}
