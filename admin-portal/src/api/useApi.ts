import { useMemo } from 'react'
import { useAuth } from '../auth/AuthContext'
import { apiRequest, apiRequestPage, downloadFile, withQuery } from '../api/client'

export function useApi() {
  const { token, tenant, branchId, realm } = useAuth()

  const staffTenant = realm === 'staff' ? tenant : null
  const staffBranch = realm === 'staff' ? branchId : null

  return useMemo(
    () => ({
      get: <T,>(path: string, query?: Record<string, string | number | undefined | null>) =>
        apiRequest<T>(query ? withQuery(path, query) : path, {
          token,
          tenant: staffTenant,
          branchId: staffBranch,
        }),
      getPage: <T,>(path: string, query?: Record<string, string | number | undefined | null>) =>
        apiRequestPage<T>(query ? withQuery(path, query) : path, {
          token,
          tenant: staffTenant,
          branchId: staffBranch,
        }),
      post: <T,>(path: string, body?: unknown) =>
        apiRequest<T>(path, {
          method: 'POST',
          body,
          token,
          tenant: staffTenant,
          branchId: staffBranch,
        }),
      put: <T,>(path: string, body?: unknown) =>
        apiRequest<T>(path, {
          method: 'PUT',
          body,
          token,
          tenant: staffTenant,
          branchId: staffBranch,
        }),
      patch: <T,>(path: string, body?: unknown) =>
        apiRequest<T>(path, {
          method: 'PATCH',
          body,
          token,
          tenant: staffTenant,
          branchId: staffBranch,
        }),
      del: <T,>(path: string) =>
        apiRequest<T>(path, {
          method: 'DELETE',
          token,
          tenant: staffTenant,
          branchId: staffBranch,
        }),
      download: (path: string, fallbackName?: string) =>
        downloadFile(path, {
          token,
          tenant: staffTenant,
          branchId: staffBranch,
          fallbackName,
        }),
    }),
    [token, staffTenant, staffBranch],
  )
}
