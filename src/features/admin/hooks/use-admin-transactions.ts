import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AdminTransactionDetail,
  AdminTransactionFilter,
  AdminTransactionPage,
} from '@/features/admin/domain/admin-schema'
import type { AdminService } from '@/services/admin'
import { adminService as defaultAdminService } from '@/services/admin-client'

export type AdminTransactionsReader = Pick<AdminService, 'listTransactions' | 'getTransaction'>
export type AdminTransactionWriter = Pick<AdminService, 'verifyPaymentStatus' | 'retryActivation'>
export type AdminTransactionsService = AdminTransactionsReader & AdminTransactionWriter

export const adminTransactionQueryKeys = {
  all: ['admin', 'transactions'] as const,
  list: (adminAccountId: string, filter: AdminTransactionFilter, page: number, pageSize: number) =>
    ['admin', 'transactions', 'list', adminAccountId, filter, page, pageSize] as const,
  detail: (adminAccountId: string, transactionId: string) =>
    ['admin', 'transactions', 'detail', adminAccountId, transactionId] as const,
}

export function useAdminTransactionsQuery(
  adminAccountId: string | null | undefined,
  filter: AdminTransactionFilter,
  page: number,
  pageSize: number,
  adminService: AdminTransactionsReader = defaultAdminService,
) {
  return useQuery<AdminTransactionPage>({
    queryKey: adminTransactionQueryKeys.list(adminAccountId ?? 'anonymous', filter, page, pageSize),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.listTransactions({ adminAccountId, filter, page, pageSize })
    },
    enabled: Boolean(adminAccountId),
    retry: false,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  })
}

export function useAdminTransactionDetailQuery(
  adminAccountId: string | null | undefined,
  transactionId: string,
  adminService: AdminTransactionsReader = defaultAdminService,
) {
  return useQuery<AdminTransactionDetail>({
    queryKey: adminTransactionQueryKeys.detail(adminAccountId ?? 'anonymous', transactionId),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.getTransaction({ adminAccountId, transactionId })
    },
    enabled: Boolean(adminAccountId) && transactionId.length > 0,
    retry: false,
    staleTime: 15_000,
  })
}

function useTransactionMutationCache() {
  const queryClient = useQueryClient()
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminTransactionQueryKeys.all })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] })
  }
}

export function useVerifyPaymentStatusMutation(
  adminAccountId: string,
  adminService: AdminTransactionWriter = defaultAdminService,
) {
  const invalidate = useTransactionMutationCache()
  return useMutation({
    mutationFn: (transactionId: string) =>
      adminService.verifyPaymentStatus({ adminAccountId, transactionId }),
    onSuccess: invalidate,
  })
}

export function useRetryActivationMutation(
  adminAccountId: string,
  adminService: AdminTransactionWriter = defaultAdminService,
) {
  const invalidate = useTransactionMutationCache()
  return useMutation({
    mutationFn: (transactionId: string) =>
      adminService.retryActivation({ adminAccountId, transactionId }),
    onSuccess: invalidate,
  })
}
