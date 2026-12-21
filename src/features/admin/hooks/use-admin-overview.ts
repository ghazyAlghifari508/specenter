import { useQuery } from '@tanstack/react-query'
import type { AdminOverviewPeriod } from '@/features/admin/domain/admin-schema'
import type { AdminService } from '@/services/admin'
import { adminService as defaultAdminService } from '@/services/admin-client'

export type AdminOverviewReader = Pick<AdminService, 'getOverview'>

/**
 * Administrative query keys stay disjoint from account-scoped user keys so a
 * logout or identity switch can invalidate platform reads without touching the
 * ordinary billing or project caches.
 */
export const adminQueryKeys = {
  all: ['admin'] as const,
  overview: (accountId: string, period: AdminOverviewPeriod) =>
    ['admin', 'overview', accountId, period] as const,
}

export function useAdminOverviewQuery(
  accountId: string | null | undefined,
  period: AdminOverviewPeriod,
  adminService: AdminOverviewReader = defaultAdminService,
  enabled = true,
) {
  return useQuery({
    queryKey: adminQueryKeys.overview(accountId ?? 'anonymous', period),
    queryFn: () => {
      if (!accountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.getOverview({ accountId, period })
    },
    enabled: Boolean(accountId) && enabled,
    retry: false,
    staleTime: 30_000,
  })
}
