import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ApiError } from '../api/client'
import type { PlatformTenant } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
import { storage } from '../lib/storage'

type PlatformTenantContextValue = {
  tenants: PlatformTenant[]
  selectedTenantUuid: string | null
  selectedTenant: PlatformTenant | null
  loading: boolean
  error: string | null
  setSelectedTenantUuid: (uuid: string | null) => void
  reloadTenants: () => Promise<void>
  tenantQuery: { tenant_uuid?: string }
}

const PlatformTenantContext = createContext<PlatformTenantContextValue | null>(null)

function normalizeTenantList(rows: unknown): PlatformTenant[] {
  if (Array.isArray(rows)) return rows
  if (rows && typeof rows === 'object' && Array.isArray((rows as { data?: unknown }).data)) {
    return (rows as { data: PlatformTenant[] }).data
  }
  return []
}

export function PlatformTenantProvider({ children }: { children: ReactNode }) {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { realm, token } = useAuth()
  const [tenants, setTenants] = useState<PlatformTenant[]>([])
  const [selectedTenantUuid, setSelectedTenantUuidState] = useState<string | null>(
    () => storage.getPlatformTenantUuid(),
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reloadTenants = useCallback(async () => {
    if (realm !== 'platform' || !token) {
      setTenants([])
      return
    }
    setLoading(true)
    try {
      const rows = await apiRef.current.get<PlatformTenant[]>('/platform/tenants')
      const list = normalizeTenantList(rows)
      setTenants(list)
      setError(null)
      setSelectedTenantUuidState((prev) => {
        if (prev && !list.some((t) => t.uuid === prev)) {
          storage.clearPlatformTenantUuid()
          return null
        }
        return prev
      })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load garages')
    } finally {
      setLoading(false)
    }
  }, [realm, token])

  useEffect(() => {
    void reloadTenants()
  }, [reloadTenants])

  const setSelectedTenantUuid = useCallback((uuid: string | null) => {
    if (!uuid) {
      storage.clearPlatformTenantUuid()
      setSelectedTenantUuidState(null)
      return
    }
    storage.setPlatformTenantUuid(uuid)
    setSelectedTenantUuidState(uuid)
  }, [])

  const selectedTenant = useMemo(
    () => tenants.find((t) => t.uuid === selectedTenantUuid) || null,
    [tenants, selectedTenantUuid],
  )

  const value = useMemo(
    () => ({
      tenants,
      selectedTenantUuid,
      selectedTenant,
      loading,
      error,
      setSelectedTenantUuid,
      reloadTenants,
      tenantQuery: selectedTenantUuid ? { tenant_uuid: selectedTenantUuid } : {},
    }),
    [
      tenants,
      selectedTenantUuid,
      selectedTenant,
      loading,
      error,
      setSelectedTenantUuid,
      reloadTenants,
    ],
  )

  return <PlatformTenantContext.Provider value={value}>{children}</PlatformTenantContext.Provider>
}

export function usePlatformTenant() {
  const ctx = useContext(PlatformTenantContext)
  if (!ctx) throw new Error('usePlatformTenant must be used within PlatformTenantProvider')
  return ctx
}
