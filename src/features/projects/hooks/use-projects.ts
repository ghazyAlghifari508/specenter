import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ProjectRecord } from '@/schemas/project'
import { serverProjectService } from '@/services/project-client'
import type {
  CompleteDiscoveryRequest,
  CompleteFeaturesGeneratePrdRequest,
  CompletePrdAndGenerateAcRequest,
  CompleteTechStackRequest,
  CreateDraftProjectRequest,
  ProjectService,
  SaveDiscoveryDraftRequest,
  SaveFeatureCanvasRequest,
  SavePrdWorkspaceRequest,
  SaveAcWorkspaceRequest,
  SaveTechStackDraftRequest,
  SaveTaskGenerationResultRequest,
  UpdateDesignContentRequest,
  UpdateDesignLayoutRequest,
  SaveTaskWorkspaceRequest,
  SaveProjectAssistantStateRequest,
  AcceptBuildGenerationRequest,
  MutateBuildPlanRequest,
  MutateBuildProgressRequest,
  SaveBuildLayoutRequest,
  CreateBuildVersionRequest,
  ApplyBuildProposalRequest,
  RestoreBuildVersionRequest,
} from '@/services/projects'

export const projectQueryKeys = {
  all: ['projects'] as const,
  library: (ownerId: string) => ['projects', ownerId, 'library'] as const,
  detail: (ownerId: string, projectId: string) =>
    ['projects', ownerId, 'detail', projectId] as const,
}

export function useProjectsQuery(
  ownerId: string | null | undefined,
  projectService: ProjectService = serverProjectService,
) {
  return useQuery<ProjectRecord[], Error>({
    queryKey: projectQueryKeys.library(ownerId ?? 'anonymous'),
    enabled: Boolean(ownerId),
    queryFn: () => {
      if (!ownerId) {
        return Promise.resolve([])
      }
      return projectService.listProjects({ ownerId })
    },
  })
}

export interface ProjectQueryOptions {
  /**
   * Poll the canonical project record while this observer is mounted so that
   * external mutations (for example coding-agent CLI task updates) appear
   * without a manual refresh. Polling pauses while the tab is in the
   * background (TanStack Query default).
   */
  liveProgress?: boolean
}

/** Build-workspace polling interval for external progress synchronization. */
export const BUILD_PROGRESS_SYNC_INTERVAL_MS = 2000

/** Refetch options for a project query; external sync polls only while active. */
export function projectQueryRefetchOptions(options: ProjectQueryOptions = {}): {
  refetchInterval?: number
  refetchIntervalInBackground?: boolean
} {
  if (!options.liveProgress) return {}
  return {
    refetchInterval: BUILD_PROGRESS_SYNC_INTERVAL_MS,
    refetchIntervalInBackground: false,
  }
}

export function useProjectQuery(
  ownerId: string | null | undefined,
  projectId: string,
  projectService: ProjectService = serverProjectService,
  options: ProjectQueryOptions = {},
) {
  return useQuery<ProjectRecord | null, Error>({
    queryKey: projectQueryKeys.detail(ownerId ?? 'anonymous', projectId),
    enabled: Boolean(ownerId) && Boolean(projectId),
    queryFn: () => {
      if (!ownerId) {
        return Promise.resolve(null)
      }
      return projectService.getProject({ ownerId, projectId })
    },
    ...projectQueryRefetchOptions(options),
  })
}

export function useRenameProjectMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      projectId,
      name,
      expectedRevision,
    }: {
      projectId: string
      name: string
      expectedRevision?: number
    }) => projectService.renameProject({ ownerId, projectId, name, expectedRevision }),
    onSuccess: (updatedProject) => {
      upsertProjectInCache(queryClient, ownerId, updatedProject)
      void queryClient.invalidateQueries({ queryKey: projectQueryKeys.library(ownerId) })
    },
  })
}

export function useArchiveProjectMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      projectId,
      expectedRevision,
    }: {
      projectId: string
      expectedRevision?: number
    }) => projectService.archiveProject({ ownerId, projectId, expectedRevision }),
    onSuccess: (updatedProject) => {
      upsertProjectInCache(queryClient, ownerId, updatedProject)
      void queryClient.invalidateQueries({ queryKey: projectQueryKeys.library(ownerId) })
    },
  })
}

export function useRestoreProjectMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      projectId,
      expectedRevision,
    }: {
      projectId: string
      expectedRevision?: number
    }) => projectService.restoreProject({ ownerId, projectId, expectedRevision }),
    onSuccess: (updatedProject) => {
      upsertProjectInCache(queryClient, ownerId, updatedProject)
      void queryClient.invalidateQueries({ queryKey: projectQueryKeys.library(ownerId) })
    },
  })
}

export function useDeleteProjectMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      projectId,
      expectedRevision,
    }: {
      projectId: string
      expectedRevision?: number
    }) => projectService.deleteProject({ ownerId, projectId, expectedRevision }),
    onSuccess: ({ deletedId }) => {
      queryClient.setQueryData<ProjectRecord[]>(projectQueryKeys.library(ownerId), (prev) =>
        prev ? prev.filter((item) => item.id !== deletedId) : [],
      )
      queryClient.removeQueries({
        queryKey: projectQueryKeys.detail(ownerId, deletedId),
      })
      void queryClient.invalidateQueries({ queryKey: projectQueryKeys.library(ownerId) })
    },
  })
}

/**
 * Rejects out-of-order mutation responses so an older accepted response can
 * never replace newer canonical project state in the query cache. Server
 * timestamps advance on every canonical write; revisions break same-ms ties.
 */
function shouldReplaceCachedProject(current: ProjectRecord, incoming: ProjectRecord): boolean {
  if (current.id !== incoming.id) {
    return true
  }
  const currentUpdatedMs = Date.parse(current.updatedAt)
  const incomingUpdatedMs = Date.parse(incoming.updatedAt)
  if (
    Number.isFinite(currentUpdatedMs) &&
    Number.isFinite(incomingUpdatedMs) &&
    incomingUpdatedMs !== currentUpdatedMs
  ) {
    return incomingUpdatedMs > currentUpdatedMs
  }
  const comparisons: Array<[number, number]> = [
    [incoming.revision ?? 0, current.revision ?? 0],
    [incoming.discoveryWriteRevision ?? 0, current.discoveryWriteRevision ?? 0],
    [incoming.techStackWriteRevision ?? 0, current.techStackWriteRevision ?? 0],
  ]
  for (const [incomingValue, currentValue] of comparisons) {
    if (incomingValue !== currentValue) {
      return incomingValue > currentValue
    }
  }
  return true
}

function upsertProjectInCache(
  queryClient: ReturnType<typeof useQueryClient>,
  ownerId: string,
  updatedProject: ProjectRecord,
) {
  queryClient.setQueryData<ProjectRecord[]>(projectQueryKeys.library(ownerId), (prev) => {
    if (!prev) {
      return [updatedProject]
    }
    const exists = prev.some((item) => item.id === updatedProject.id)
    return exists
      ? prev.map((item) =>
          item.id === updatedProject.id && shouldReplaceCachedProject(item, updatedProject)
            ? updatedProject
            : item,
        )
      : [updatedProject, ...prev]
  })
  queryClient.setQueryData<ProjectRecord | null>(
    projectQueryKeys.detail(ownerId, updatedProject.id),
    (prev) => {
      if (!prev) {
        return updatedProject
      }
      return shouldReplaceCachedProject(prev, updatedProject) ? updatedProject : prev
    },
  )
}

export function useCreateDraftProjectMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<CreateDraftProjectRequest, 'ownerId'>) =>
      projectService.createDraftProject({ ...payload, ownerId }),
    onSuccess: (created) => {
      upsertProjectInCache(queryClient, ownerId, created)
      void queryClient.invalidateQueries({ queryKey: projectQueryKeys.library(ownerId) })
    },
  })
}

export function useSaveDiscoveryDraftMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<SaveDiscoveryDraftRequest, 'ownerId'>) =>
      projectService.saveDiscoveryDraft({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useCompleteDiscoveryMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<CompleteDiscoveryRequest, 'ownerId'>) =>
      projectService.completeDiscovery({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useSaveTechStackDraftMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<SaveTechStackDraftRequest, 'ownerId'>) =>
      projectService.saveTechStackDraft({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useCompleteTechStackMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<CompleteTechStackRequest, 'ownerId'>) =>
      projectService.completeTechStackAndGenerateFeatures({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useSaveFeatureCanvasMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<SaveFeatureCanvasRequest, 'ownerId'>) =>
      projectService.saveFeatureCanvas({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useCompleteFeaturesGeneratePrdMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<CompleteFeaturesGeneratePrdRequest, 'ownerId'>) =>
      projectService.completeFeaturesAndGeneratePrd({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useSavePrdWorkspaceMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<SavePrdWorkspaceRequest, 'ownerId'>) =>
      projectService.savePrdWorkspace({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useCompletePrdAndGenerateAcMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<CompletePrdAndGenerateAcRequest, 'ownerId'>) =>
      projectService.completePrdAndGenerateAc({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useSaveAcWorkspaceMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<SaveAcWorkspaceRequest, 'ownerId'>) =>
      projectService.saveAcWorkspace({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useSaveTaskGenerationResultMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<SaveTaskGenerationResultRequest, 'ownerId'>) =>
      projectService.saveTaskGenerationResult({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useUpdateDesignLayoutMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<UpdateDesignLayoutRequest, 'ownerId'>) =>
      projectService.updateDesignLayout({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useUpdateDesignContentMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<UpdateDesignContentRequest, 'ownerId'>) =>
      projectService.updateDesignContent({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useSaveTaskWorkspaceMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<SaveTaskWorkspaceRequest, 'ownerId'>) =>
      projectService.saveTaskWorkspace({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useAcceptBuildGenerationMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Omit<AcceptBuildGenerationRequest, 'ownerId'>) =>
      projectService.acceptBuildGeneration({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useMutateBuildPlanMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Omit<MutateBuildPlanRequest, 'ownerId'>) =>
      projectService.mutateBuildPlan({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useMutateBuildProgressMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Omit<MutateBuildProgressRequest, 'ownerId'>) =>
      projectService.mutateBuildProgress({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useSaveBuildLayoutMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Omit<SaveBuildLayoutRequest, 'ownerId'>) =>
      projectService.saveBuildLayout({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useCreateBuildVersionMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Omit<CreateBuildVersionRequest, 'ownerId'>) =>
      projectService.createBuildVersion({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useApplyBuildProposalMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Omit<ApplyBuildProposalRequest, 'ownerId'>) =>
      projectService.applyBuildProposal({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useRestoreBuildVersionMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Omit<RestoreBuildVersionRequest, 'ownerId'>) =>
      projectService.restoreBuildVersion({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}

export function useSaveProjectAssistantStateMutation(
  ownerId: string,
  projectService: ProjectService = serverProjectService,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: Omit<SaveProjectAssistantStateRequest, 'ownerId'>) =>
      projectService.saveProjectAssistantState({ ...payload, ownerId }),
    onSuccess: (updated) => {
      upsertProjectInCache(queryClient, ownerId, updated)
    },
  })
}
