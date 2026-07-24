const TOKEN_KEY = 'gms.auth.token'
const REALM_KEY = 'gms.auth.realm'
const TENANT_KEY = 'gms.auth.tenant'
const BRANCH_KEY = 'gms.auth.branch'
const PLATFORM_TENANT_KEY = 'gms.platform.tenantUuid'

export type AuthRealm = 'platform' | 'staff'

export const storage = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  setToken: (token: string) => localStorage.setItem(TOKEN_KEY, token),

  getRealm: (): AuthRealm | null => {
    const v = localStorage.getItem(REALM_KEY)
    return v === 'platform' || v === 'staff' ? v : null
  },
  setRealm: (realm: AuthRealm) => localStorage.setItem(REALM_KEY, realm),

  getTenant: () => localStorage.getItem(TENANT_KEY),
  setTenant: (tenant: string) => localStorage.setItem(TENANT_KEY, tenant),
  clearTenant: () => localStorage.removeItem(TENANT_KEY),

  getBranchId: () => localStorage.getItem(BRANCH_KEY),
  setBranchId: (uuid: string) => localStorage.setItem(BRANCH_KEY, uuid),
  clearBranchId: () => localStorage.removeItem(BRANCH_KEY),

  getPlatformTenantUuid: () => localStorage.getItem(PLATFORM_TENANT_KEY),
  setPlatformTenantUuid: (uuid: string) => localStorage.setItem(PLATFORM_TENANT_KEY, uuid),
  clearPlatformTenantUuid: () => localStorage.removeItem(PLATFORM_TENANT_KEY),

  clearSession: () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(REALM_KEY)
    localStorage.removeItem(TENANT_KEY)
    localStorage.removeItem(BRANCH_KEY)
    localStorage.removeItem(PLATFORM_TENANT_KEY)
  },
}
