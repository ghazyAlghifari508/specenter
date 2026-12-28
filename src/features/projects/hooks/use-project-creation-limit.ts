import { useMemo } from 'react'
import { useBillingQuery } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'
import type { ProjectService } from '@/services/projects'
import { serverProjectService } from '@/services/project-client'
import { resolveProjectLimit } from '../domain/project-limit'
import { useProjectsQuery } from './use-projects'

export function useProjectCreationLimit(
  ownerId: string | null | undefined,
  projectService: ProjectService = serverProjectService,
  billingService: BillingService = serverBillingService,
) {
  const billingQuery = useBillingQuery(ownerId, billingService)
  const projectsQuery = useProjectsQuery(ownerId, projectService)
  const projectCount = projectsQuery.data?.length ?? null
  const projectLimit = useMemo(
    () => resolveProjectLimit(billingQuery.data, projectCount),
    [billingQuery.data, projectCount],
  )

  return {
    projectLimit,
    isLimitReached: projectLimit?.reached ?? false,
    isLoading: billingQuery.isLoading || projectsQuery.isLoading,
  }
}
