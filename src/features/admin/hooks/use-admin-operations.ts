import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AdminOperationDetail,
  AdminOperationFilter,
  AdminOperationsPage,
} from '@/features/admin/domain/admin-schema'
import type { AdminService } from '@/services/admin'
import { adminService as defaultAdminService } from '@/services/admin-client'

export type AdminOperationsReader = Pick<AdminService, 'listOperations' | 'getOperation'>
export type AdminOperationsWriter = Pick<AdminService, 'retryOperation' | 'reviewOperationUsage'>
export type AdminOperationsService = AdminOperationsReader & AdminOperationsWriter

export const adminOperationQueryKeys = {
  all: ['admin', 'operations'] as const,
  list: (
    adminAccountId: string,
    filter: AdminOperationFilter,
    cursor: string | null,
    pageSize: number,
  ) => ['admin', 'operations', 'list', adminAccountId, filter, cursor, pageSize] as const,
  detail: (adminAccountId: string, operationId: string) =>
    ['admin', 'operations', 'detail', adminAccountId, operationId] as const,
}

export function useAdminOperationsQuery(
  adminAccountId: string | null | undefined,
  filter: AdminOperationFilter,
  cursor: string | null,
  pageSize: number,
  adminService: AdminOperationsReader = defaultAdminService,
) {
  return useQuery<AdminOperationsPage>({
    queryKey: adminOperationQueryKeys.list(adminAccountId ?? 'anonymous', filter, cursor, pageSize),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.listOperations({ adminAccountId, filter, cursor, pageSize })
    },
    enabled: Boolean(adminAccountId),
    retry: false,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  })
}

export function useAdminOperationDetailQuery(
  adminAccountId: string | null | undefined,
  operationId: string,
  adminService: AdminOperationsReader = defaultAdminService,
) {
  return useQuery<AdminOperationDetail>({
    queryKey: adminOperationQueryKeys.detail(adminAccountId ?? 'anonymous', operationId),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.getOperation({ adminAccountId, operationId })
    },
    enabled: Boolean(adminAccountId) && operationId.length > 0,
    retry: false,
    staleTime: 15_000,
  })
}

function useOperationMutationCache() {
  const queryClient = useQueryClient()
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminOperationQueryKeys.all })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] })
  }
}

export function useRetryOperationMutation(
  adminAccountId: string,
  adminService: AdminOperationsWriter = defaultAdminService,
) {
  const invalidate = useOperationMutationCache()
  return useMutation({
    mutationFn: (operationId: string) =>
      adminService.retryOperation({ adminAccountId, operationId }),
    onSuccess: invalidate,
  })
}

export function useReviewOperationUsageMutation(
  adminAccountId: string,
  adminService: AdminOperationsWriter = defaultAdminService,
) {
  const invalidate = useOperationMutationCache()
  return useMutation({
    mutationFn: (operationId: string) =>
      adminService.reviewOperationUsage({ adminAccountId, operationId }),
    onSuccess: invalidate,
  })
}
