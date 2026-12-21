import { useQuery } from '@tanstack/react-query'
import type { AdminSystemHealthSnapshot } from '@/features/admin/domain/admin-schema'
import type { AdminService } from '@/services/admin'
import { adminService as defaultAdminService } from '@/services/admin-client'

export type AdminHealthReader = Pick<AdminService, 'getSystemHealth'>

export const adminHealthQueryKey = (
  adminAccountId: string,
  cursor: string | null,
  pageSize: number,
) => ['admin', 'health', adminAccountId, cursor, pageSize] as const

export function useSystemHealthQuery(
  adminAccountId: string | null | undefined,
  cursor: string | null,
  pageSize: number,
  adminService: AdminHealthReader = defaultAdminService,
) {
  return useQuery<AdminSystemHealthSnapshot>({
    queryKey: adminHealthQueryKey(adminAccountId ?? 'anonymous', cursor, pageSize),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.getSystemHealth({ adminAccountId, cursor, pageSize })
    },
    enabled: Boolean(adminAccountId),
    retry: false,
    staleTime: 10_000,
  })
}
