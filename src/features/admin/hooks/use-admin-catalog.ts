import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AdminPackageInput,
  AdminPackageSummary,
  AdminPlanInput,
  AdminPlanSummary,
} from '@/features/admin/domain/admin-schema'
import type { AdminService } from '@/services/admin'
import { adminService as defaultAdminService } from '@/services/admin-client'

export type AdminCatalogReader = Pick<AdminService, 'listPlans' | 'listPackages'>
export type AdminCatalogWriter = Pick<
  AdminService,
  'savePlan' | 'archivePlan' | 'savePackage' | 'archivePackage'
>
export type AdminCatalogService = AdminCatalogReader & AdminCatalogWriter

export const adminCatalogQueryKeys = {
  all: ['admin', 'catalog'] as const,
  plans: (adminAccountId: string) => ['admin', 'catalog', 'plans', adminAccountId] as const,
  packages: (adminAccountId: string) => ['admin', 'catalog', 'packages', adminAccountId] as const,
}

export function useAdminPlansQuery(
  adminAccountId: string | null | undefined,
  adminService: AdminCatalogReader = defaultAdminService,
) {
  return useQuery<AdminPlanSummary[]>({
    queryKey: adminCatalogQueryKeys.plans(adminAccountId ?? 'anonymous'),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.listPlans({ adminAccountId })
    },
    enabled: Boolean(adminAccountId),
    retry: false,
    staleTime: 15_000,
  })
}

export function useAdminPackagesQuery(
  adminAccountId: string | null | undefined,
  adminService: AdminCatalogReader = defaultAdminService,
) {
  return useQuery<AdminPackageSummary[]>({
    queryKey: adminCatalogQueryKeys.packages(adminAccountId ?? 'anonymous'),
    queryFn: () => {
      if (!adminAccountId) {
        throw new Error('Administrative reads require the current mock identity.')
      }
      return adminService.listPackages({ adminAccountId })
    },
    enabled: Boolean(adminAccountId),
    retry: false,
    staleTime: 15_000,
  })
}

function useCatalogMutationCache() {
  const queryClient = useQueryClient()
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminCatalogQueryKeys.all })
  }
}

export function useSavePlanMutation(
  adminAccountId: string,
  adminService: AdminCatalogWriter = defaultAdminService,
) {
  const invalidate = useCatalogMutationCache()
  return useMutation({
    mutationFn: (input: AdminPlanInput) => adminService.savePlan({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}

export function useArchivePlanMutation(
  adminAccountId: string,
  adminService: AdminCatalogWriter = defaultAdminService,
) {
  const invalidate = useCatalogMutationCache()
  return useMutation({
    mutationFn: (planId: string) => adminService.archivePlan({ adminAccountId, planId }),
    onSuccess: invalidate,
  })
}

export function useSavePackageMutation(
  adminAccountId: string,
  adminService: AdminCatalogWriter = defaultAdminService,
) {
  const invalidate = useCatalogMutationCache()
  return useMutation({
    mutationFn: (input: AdminPackageInput) => adminService.savePackage({ adminAccountId, input }),
    onSuccess: invalidate,
  })
}

export function useArchivePackageMutation(
  adminAccountId: string,
  adminService: AdminCatalogWriter = defaultAdminService,
) {
  const invalidate = useCatalogMutationCache()
  return useMutation({
    mutationFn: (packageId: string) => adminService.archivePackage({ adminAccountId, packageId }),
    onSuccess: invalidate,
  })
}
