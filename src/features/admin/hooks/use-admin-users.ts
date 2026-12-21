import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AdminUserDetail,
  AdminUserFilter,
  AdminUserPage,
} from '@/features/admin/domain/admin-schema'
import type { AdminService } from '@/services/admin'
import { adminService as defaultAdminService } from '@/services/admin-client'

export type AdminUsersReader = Pick<AdminService, 'listUsers' | 'getUser'>
export type AdminRestrictionWriter = Pick<
  AdminService,
  'suspendAccount' | 'banAccount' | 'restoreAccount'
>
export type AdminUsersService = AdminUsersReader & AdminRestrictionWriter

export const adminUserQueryKeys = {
  all: ['admin', 'users'] as const,
  list: (adminAccountId: string, filter: AdminUserFilter, page: number, pageSize: number) =>
    ['admin', 'users', 'list', adminAccountId, filter, page, pageSize] as const,
  detail: (adminAccountId: string, userId: string) =>
    ['admin', 'users', 'detail', adminAccountId, userId] as const,
}

export function useAdminUsersQuery(
  adminAccountId: string | null | undefined,
  filter: AdminUserFilter,
  page: number,
  pageSize: number,
  adminService: AdminUsersReader = defaultAdminService,
) {
  return useQuery<AdminUserPage>({
    queryKey: adminUserQueryKeys.list(adminAccountId ?? 'anonymous', filter, page, pageSize),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.listUsers({ adminAccountId, filter, page, pageSize })
    },
    enabled: Boolean(adminAccountId),
    retry: false,
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  })
}

export function useAdminUserDetailQuery(
  adminAccountId: string | null | undefined,
  userId: string,
  adminService: AdminUsersReader = defaultAdminService,
) {
  return useQuery<AdminUserDetail>({
    queryKey: adminUserQueryKeys.detail(adminAccountId ?? 'anonymous', userId),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.getUser({ adminAccountId, userId })
    },
    enabled: Boolean(adminAccountId) && userId.length > 0,
    retry: false,
    staleTime: 15_000,
  })
}

function useUserMutationCache() {
  const queryClient = useQueryClient()
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminUserQueryKeys.all })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'subscriptions'] })
    await queryClient.invalidateQueries({ queryKey: ['admin', 'restriction'] })
  }
}

export function useSuspendAccountMutation(
  adminAccountId: string,
  adminService: AdminRestrictionWriter = defaultAdminService,
) {
  const invalidate = useUserMutationCache()
  return useMutation({
    mutationFn: (input: Parameters<AdminRestrictionWriter['suspendAccount']>[0]['input']) =>
      adminService.suspendAccount({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}

export function useBanAccountMutation(
  adminAccountId: string,
  adminService: AdminRestrictionWriter = defaultAdminService,
) {
  const invalidate = useUserMutationCache()
  return useMutation({
    mutationFn: (input: Parameters<AdminRestrictionWriter['banAccount']>[0]['input']) =>
      adminService.banAccount({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}

export function useRestoreAccountMutation(
  adminAccountId: string,
  adminService: AdminRestrictionWriter = defaultAdminService,
) {
  const invalidate = useUserMutationCache()
  return useMutation({
    mutationFn: (input: Parameters<AdminRestrictionWriter['restoreAccount']>[0]['input']) =>
      adminService.restoreAccount({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}
