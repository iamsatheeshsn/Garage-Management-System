import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { apiRequest } from '../api/client'
import type { BranchRef, PlatformUser, StaffUser } from '../api/types'
import { storage, type AuthRealm } from '../lib/storage'

type PortalLoginResponse = {
  token: string
  token_type: string
  realm: AuthRealm
  tenant: { slug: string; legal_name: string; status: string } | null
  user: StaffUser | PlatformUser
}

type AuthState = {
  realm: AuthRealm | null
  staffUser: StaffUser | null
  platformUser: PlatformUser | null
  token: string | null
  tenant: string | null
  branchId: string | null
  loading: boolean
  /** Unified login — garage is resolved from the account (no slug on the form). */
  login: (input: { email: string; password: string }) => Promise<AuthRealm>
  logout: () => Promise<void>
  setBranchId: (uuid: string | null) => void
  hasPermission: (...codes: string[]) => boolean
  isTenantOwner: boolean
  canAccessAllBranches: boolean
  refreshMe: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [realm, setRealm] = useState<AuthRealm | null>(storage.getRealm())
  const [staffUser, setStaffUser] = useState<StaffUser | null>(null)
  const [platformUser, setPlatformUser] = useState<PlatformUser | null>(null)
  const [token, setToken] = useState<string | null>(storage.getToken())
  const [tenant, setTenant] = useState<string | null>(storage.getTenant())
  const [branchId, setBranchIdState] = useState<string | null>(storage.getBranchId())
  const [loading, setLoading] = useState(Boolean(storage.getToken()))

  const refreshMe = useCallback(async () => {
    const t = storage.getToken()
    const r = storage.getRealm()
    if (!t || !r) {
      setStaffUser(null)
      setPlatformUser(null)
      setRealm(null)
      setLoading(false)
      return
    }

    if (r === 'platform') {
      const me = await apiRequest<PlatformUser>('/platform/auth/me', { token: t })
      setPlatformUser(me)
      setStaffUser(null)
      setRealm('platform')
      setToken(t)
      setLoading(false)
      return
    }

    const ten = storage.getTenant()
    if (!ten) throw new Error('Missing tenant')
    const me = await apiRequest<StaffUser>('/staff/auth/me', { token: t, tenant: ten })
    setStaffUser(me)
    setPlatformUser(null)
    setRealm('staff')
    setToken(t)
    setTenant(ten)
    if (me.tenant?.slug) {
      storage.setTenant(me.tenant.slug)
      setTenant(me.tenant.slug)
    }

    if (me.can_access_all_branches) {
      // Owner may work without branch filter; keep optional selection.
    } else if (!storage.getBranchId()) {
      const preferred =
        me.default_branch?.uuid ||
        me.branches.find((b) => b.is_primary)?.uuid ||
        me.branches[0]?.uuid
      if (preferred) {
        storage.setBranchId(preferred)
        setBranchIdState(preferred)
      }
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    refreshMe().catch(() => {
      storage.clearSession()
      setToken(null)
      setRealm(null)
      setStaffUser(null)
      setPlatformUser(null)
      setTenant(null)
      setLoading(false)
    })
  }, [refreshMe])

  const login = useCallback(async (input: { email: string; password: string }) => {
    const data = await apiRequest<PortalLoginResponse>('/auth/login', {
      method: 'POST',
      body: { email: input.email, password: input.password, device_name: 'admin-portal' },
    })

    storage.setToken(data.token)
    storage.setRealm(data.realm)
    setToken(data.token)
    setRealm(data.realm)

    if (data.realm === 'platform') {
      storage.clearTenant()
      storage.clearBranchId()
      setTenant(null)
      setBranchIdState(null)
      setPlatformUser(data.user as PlatformUser)
      setStaffUser(null)
      return 'platform' as const
    }

    const slug = data.tenant?.slug || (data.user as StaffUser).tenant?.slug
    if (!slug) throw new Error('Login succeeded but garage context is missing.')

    storage.setTenant(slug)
    setTenant(slug)
    setStaffUser(data.user as StaffUser)
    setPlatformUser(null)

    const staff = data.user as StaffUser
    if (staff.can_access_all_branches) {
      storage.clearBranchId()
      setBranchIdState(null)
    } else {
      const preferred =
        staff.default_branch?.uuid ||
        staff.branches.find((b) => b.is_primary)?.uuid ||
        staff.branches[0]?.uuid
      if (preferred) {
        storage.setBranchId(preferred)
        setBranchIdState(preferred)
      }
    }

    return 'staff' as const
  }, [])

  const logout = useCallback(async () => {
    try {
      if (token && realm === 'platform') {
        await apiRequest('/platform/auth/logout', { method: 'POST', token })
      } else if (token && realm === 'staff' && tenant) {
        await apiRequest('/staff/auth/logout', { method: 'POST', token, tenant })
      }
    } catch {
      /* ignore */
    }
    storage.clearSession()
    setToken(null)
    setRealm(null)
    setStaffUser(null)
    setPlatformUser(null)
    setTenant(null)
    setBranchIdState(null)
  }, [token, realm, tenant])

  const setBranchId = useCallback((uuid: string | null) => {
    if (!uuid) {
      storage.clearBranchId()
      setBranchIdState(null)
      return
    }
    storage.setBranchId(uuid)
    setBranchIdState(uuid)
  }, [])

  const hasPermission = useCallback(
    (...codes: string[]) => {
      if (realm === 'platform') {
        if (!platformUser) return false
        if (platformUser.role === 'platform_owner') return true
        if (codes.length === 0) return true
        const perms = platformUser.permissions ?? []
        return codes.some((c) => perms.includes(c))
      }
      if (!staffUser) return false
      if (codes.length === 0) return true
      return codes.some((c) => staffUser.permissions.includes(c))
    },
    [realm, staffUser, platformUser],
  )

  const value = useMemo(
    () => ({
      realm,
      staffUser,
      platformUser,
      token,
      tenant,
      branchId,
      loading,
      login,
      logout,
      setBranchId,
      hasPermission,
      isTenantOwner: Boolean(staffUser?.is_tenant_owner),
      canAccessAllBranches: Boolean(staffUser?.can_access_all_branches),
      refreshMe,
    }),
    [
      realm,
      staffUser,
      platformUser,
      token,
      tenant,
      branchId,
      loading,
      login,
      logout,
      setBranchId,
      hasPermission,
      refreshMe,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export function useBranchOptions(): BranchRef[] {
  const { staffUser } = useAuth()
  return staffUser?.branches?.length
    ? staffUser.branches
    : staffUser?.default_branch
      ? [staffUser.default_branch]
      : []
}
