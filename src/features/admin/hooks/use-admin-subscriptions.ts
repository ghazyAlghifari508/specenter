import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AdminSubscriptionDetail,
  AdminSubscriptionFilter,
  AdminSubscriptionPage,
} from '@/features/admin/domain/admin-schema'
import type { AdminService } from '@/services/admin'
import { adminService as defaultAdminService } from '@/services/admin-client'

export type AdminSubscriptionsReader = Pick<AdminService, 'listSubscriptions' | 'getSubscription'>
export type AdminSubscriptionWriter = Pick<
  AdminService,
  | 'grantSubscription'
  | 'changeSubscriptionPlan'
  | 'extendSubscription'
  | 'correctMonthlyUsage'
  | 'revokeSubscription'
>
export type AdminSubscriptionsService = AdminSubscriptionsReader & AdminSubscriptionWriter

export const adminSubscriptionQueryKeys = {
  all: ['admin', 'subscriptions'] as const,
  list: (adminAccountId: string, filter: AdminSubscriptionFilter, page: number, pageSize: number) =>
    ['admin', 'subscriptions', 'list', adminAccountId, filter, page, pageSize] as const,
  detail: (adminAccountId: string, subscriptionId: string) =>
    ['admin', 'subscriptions', 'detail', adminAccountId, subscriptionId] as const,
}

export function useAdminSubscriptionsQuery(
  adminAccountId: string | null | undefined,
  filter: AdminSubscriptionFilter,
  page: number,
  pageSize: number,
  adminService: AdminSubscriptionsReader = defaultAdminService,
) {
  return useQuery<AdminSubscriptionPage>({
    queryKey: adminSubscriptionQueryKeys.list(
      adminAccountId ?? 'anonymous',
      filter,
      page,
      pageSize,
    ),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.listSubscriptions({ adminAccountId, filter, page, pageSize })
    },
    enabled: Boolean(adminAccountId),
    retry: false,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  })
}

export function useAdminSubscriptionDetailQuery(
  adminAccountId: string | null | undefined,
  subscriptionId: string,
  adminService: AdminSubscriptionsReader = defaultAdminService,
) {
  return useQuery<AdminSubscriptionDetail>({
    queryKey: adminSubscriptionQueryKeys.detail(adminAccountId ?? 'anonymous', subscriptionId),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.getSubscription({ adminAccountId, subscriptionId })
    },
    enabled: Boolean(adminAccountId) && subscriptionId.length > 0,
    retry: false,
    staleTime: 15_000,
  })
}

function useSubscriptionMutationCache() {
  const queryClient = useQueryClient()
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminSubscriptionQueryKeys.all })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'restriction'] })
  }
}

export function useGrantSubscriptionMutation(
  adminAccountId: string,
  adminService: AdminSubscriptionWriter = defaultAdminService,
) {
  const invalidate = useSubscriptionMutationCache()
  return useMutation({
    mutationFn: (input: Parameters<AdminSubscriptionWriter['grantSubscription']>[0]['input']) =>
      adminService.grantSubscription({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}

export function useChangeSubscriptionPlanMutation(
  adminAccountId: string,
  adminService: AdminSubscriptionWriter = defaultAdminService,
) {
  const invalidate = useSubscriptionMutationCache()
  return useMutation({
    mutationFn: (
      input: Parameters<AdminSubscriptionWriter['changeSubscriptionPlan']>[0]['input'],
    ) => adminService.changeSubscriptionPlan({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}

export function useExtendSubscriptionMutation(
  adminAccountId: string,
  adminService: AdminSubscriptionWriter = defaultAdminService,
) {
  const invalidate = useSubscriptionMutationCache()
  return useMutation({
    mutationFn: (input: Parameters<AdminSubscriptionWriter['extendSubscription']>[0]['input']) =>
      adminService.extendSubscription({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}

export function useCorrectUsageMutation(
  adminAccountId: string,
  adminService: AdminSubscriptionWriter = defaultAdminService,
) {
  const invalidate = useSubscriptionMutationCache()
  return useMutation({
    mutationFn: (input: Parameters<AdminSubscriptionWriter['correctMonthlyUsage']>[0]['input']) =>
      adminService.correctMonthlyUsage({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}

export function useRevokeSubscriptionMutation(
  adminAccountId: string,
  adminService: Pick<AdminSubscriptionWriter, 'revokeSubscription'> = defaultAdminService,
) {
  const invalidate = useSubscriptionMutationCache()
  return useMutation({
    mutationFn: (input: Parameters<AdminSubscriptionWriter['revokeSubscription']>[0]['input']) =>
      adminService.revokeSubscription({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}
