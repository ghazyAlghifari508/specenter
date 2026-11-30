import { useQuery } from '@tanstack/react-query'
import type { AdminAuditFilter, AdminAuditPage } from '@/features/admin/domain/admin-schema'
import type { AdminService } from '@/services/admin'
import { mockAdminService } from '@/services/mock/admin'

export type AdminAuditReader = Pick<AdminService, 'listAuditEntries'>

export const adminAuditQueryKey = (
  adminAccountId: string,
  filter: AdminAuditFilter,
  cursor: string | null,
  pageSize: number,
) => ['admin', 'audit', adminAccountId, filter, cursor, pageSize] as const

export function useAdminAuditQuery(
  adminAccountId: string | null | undefined,
  filter: AdminAuditFilter,
  cursor: string | null,
  pageSize: number,
  adminService: AdminAuditReader = mockAdminService,
) {
  return useQuery<AdminAuditPage>({
    queryKey: adminAuditQueryKey(adminAccountId ?? 'anonymous', filter, cursor, pageSize),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.listAuditEntries({ adminAccountId, filter, cursor, pageSize })
    },
    enabled: Boolean(adminAccountId),
    retry: false,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  })
}
