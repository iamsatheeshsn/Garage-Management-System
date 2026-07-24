import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useParams } from 'react-router-dom'
import { apiRequest } from '../api/client'
import type { CustomerUser, TenantProfile } from '../api/types'
import { storage } from '../lib/storage'

type AuthState = {
  slug: string
  tenant: TenantProfile | null
  user: CustomerUser | null
  token: string | null
  loading: boolean
  tenantError: string | null
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  api: {
    get: <T>(path: string) => Promise<T>
    post: <T>(path: string, body?: unknown) => Promise<T>
    put: <T>(path: string, body?: unknown) => Promise<T>
  }
}

const AuthContext = createContext<AuthState | null>(null)

export function TenantAuthProvider({ children }: { children: ReactNode }) {
  const { slug = '' } = useParams()
  const normalized = slug.toLowerCase()
  const [tenant, setTenant] = useState<TenantProfile | null>(null)
  const [user, setUser] = useState<CustomerUser | null>(null)
  const [token, setToken] = useState<string | null>(storage.getToken(normalized))
  const [loading, setLoading] = useState(true)
  const [tenantError, setTenantError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setTenantError(null)
    setUser(null)

    async function boot() {
      try {
        const profile = await apiRequest<TenantProfile>('/public/tenant', { tenant: normalized })
        if (cancelled) return
        setTenant(profile)

        const existing = storage.getToken(normalized)
        if (!existing) {
          setToken(null)
          setLoading(false)
          return
        }

        const me = await apiRequest<CustomerUser>('/customer/auth/me', {
          tenant: normalized,
          token: existing,
        })
        if (cancelled) return
        setToken(existing)
        setUser(me)
      } catch (e) {
        if (cancelled) return
        storage.clearToken(normalized)
        setToken(null)
        setUser(null)
        setTenantError(e instanceof Error ? e.message : 'Garage not found')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    if (normalized) boot()
    else {
      setTenantError('Garage slug is required in the URL.')
      setLoading(false)
    }

    return () => {
      cancelled = true
    }
  }, [normalized])

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await apiRequest<{ token: string; user: CustomerUser }>('/customer/auth/login', {
        method: 'POST',
        tenant: normalized,
        body: { email, password, device_name: 'customer-portal' },
      })
      storage.setToken(normalized, data.token)
      setToken(data.token)
      setUser(data.user)
    },
    [normalized],
  )

  const logout = useCallback(async () => {
    try {
      if (token) {
        await apiRequest('/customer/auth/logout', { method: 'POST', tenant: normalized, token })
      }
    } catch {
      /* ignore */
    }
    storage.clearToken(normalized)
    setToken(null)
    setUser(null)
  }, [normalized, token])

  const api = useMemo(
    () => ({
      get: <T,>(path: string) => apiRequest<T>(path, { tenant: normalized, token }),
      post: <T,>(path: string, body?: unknown) =>
        apiRequest<T>(path, { method: 'POST', tenant: normalized, token, body }),
      put: <T,>(path: string, body?: unknown) =>
        apiRequest<T>(path, { method: 'PUT', tenant: normalized, token, body }),
    }),
    [normalized, token],
  )

  const value = useMemo(
    () => ({
      slug: normalized,
      tenant,
      user,
      token,
      loading,
      tenantError,
      login,
      logout,
      api,
    }),
    [normalized, tenant, user, token, loading, tenantError, login, logout, api],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useTenantAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useTenantAuth must be used within TenantAuthProvider')
  return ctx
}
