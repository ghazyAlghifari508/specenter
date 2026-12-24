// Server-only implementations are imported dynamically inside handlers, matching
// `auth-functions.ts`. A static import would pull `src/server/**` into the client
// bundle, which `vite.config.ts` importProtection rejects.
import { createServerFn } from '@tanstack/react-start'
import type {
  DeleteProjectResult,
  GetProjectResult,
  ListProjectsResult,
  ProjectRecordResult,
} from '@/services/projects'

/**
 * Client-callable project management operations.
 *
 * Client transport only: each handler dynamically imports the server-only
 * implementation so it is stripped from the client bundle. No owner,
 * lifecycle, timestamp, or revision value is accepted as authority; every
 * operation derives the application account from the validated session cookie.
 */

export const listProjectsFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ListProjectsResult> => {
    const { listProjects } = await import('@/server/project-lifecycle')
    return listProjects()
  },
)

export const getProjectFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<GetProjectResult> => {
    const { getProject } = await import('@/server/project-lifecycle')
    return getProject(data)
  })

export const createDraftProjectFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { createDraftProject } = await import('@/server/project-lifecycle')
    return createDraftProject(data)
  })

export const renameProjectFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { renameProject } = await import('@/server/project-lifecycle')
    return renameProject(data)
  })

export const archiveProjectFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { archiveProject } = await import('@/server/project-lifecycle')
    return archiveProject(data)
  })

export const restoreProjectFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { restoreProject } = await import('@/server/project-lifecycle')
    return restoreProject(data)
  })

export const deleteProjectFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<DeleteProjectResult> => {
    const { deleteProject } = await import('@/server/project-lifecycle')
    return deleteProject(data)
  })

export const saveDiscoveryDraftFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { saveDiscoveryDraft } = await import('@/server/project-lifecycle')
    return saveDiscoveryDraft(data)
  })

export const completeDiscoveryFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { completeDiscovery } = await import('@/server/project-lifecycle')
    return completeDiscovery(data)
  })

export const saveTechStackDraftFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { saveTechStackDraft } = await import('@/server/project-lifecycle')
    return saveTechStackDraft(data)
  })

export const completeTechStackAndGenerateFeaturesFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { completeTechStackAndGenerateFeatures } = await import('@/server/project-lifecycle')
    return completeTechStackAndGenerateFeatures(data)
  })

export const transitionProjectWorkspaceFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { transitionProjectWorkspace } = await import('@/server/project-lifecycle')
    return transitionProjectWorkspace(data)
  })

export const mutatePlanningArtifactFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { mutatePlanningArtifact } = await import('@/server/projects/planning-artifacts')
    return mutatePlanningArtifact(data)
  })

// ── P08 canonical Spec and AC workspace persistence ─────────────────────

export const saveSpecDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { saveSpecDocument } = await import('@/server/projects/workspace-operations')
    return saveSpecDocument(data)
  })

export const createSpecVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { createSpecVersion } = await import('@/server/projects/workspace-operations')
    return createSpecVersion(data)
  })

export const applySpecProposalFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { applySpecProposal } = await import('@/server/projects/workspace-operations')
    return applySpecProposal(data)
  })

export const restoreSpecVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { restoreSpecVersion } = await import('@/server/projects/workspace-operations')
    return restoreSpecVersion(data)
  })

export const listSpecVersionsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { listSpecVersionsOperation } = await import('@/server/projects/workspace-operations')
    return listSpecVersionsOperation(data)
  })

export const getSpecVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { getSpecVersionOperation } = await import('@/server/projects/workspace-operations')
    return getSpecVersionOperation(data)
  })

export const saveAcDocumentFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { saveAcDocument } = await import('@/server/projects/workspace-operations')
    return saveAcDocument(data)
  })

export const createAcVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { createAcVersion } = await import('@/server/projects/workspace-operations')
    return createAcVersion(data)
  })

export const applyAcProposalFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { applyAcProposal } = await import('@/server/projects/workspace-operations')
    return applyAcProposal(data)
  })

export const restoreAcVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { restoreAcVersion } = await import('@/server/projects/workspace-operations')
    return restoreAcVersion(data)
  })

export const listAcVersionsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { listAcVersionsOperation } = await import('@/server/projects/workspace-operations')
    return listAcVersionsOperation(data)
  })

export const getAcVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { getAcVersionOperation } = await import('@/server/projects/workspace-operations')
    return getAcVersionOperation(data)
  })

export const applyScopeProposalFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const [{ applyScopeProposal }, { getRequest }] = await Promise.all([
      import('@/server/projects/scope-proposal-operations'),
      import('@tanstack/react-start/server'),
    ])
    return applyScopeProposal(data, getRequest())
  })

export const saveProjectAssistantStateFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const [{ saveProjectAssistantState }, { getRequest }] = await Promise.all([
      import('@/server/projects/assistant-operations'),
      import('@tanstack/react-start/server'),
    ])
    return saveProjectAssistantState(data, getRequest())
  })

export const acceptSpecGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { acceptSpecGeneration } = await import('@/server/projects/workspace-operations')
    return acceptSpecGeneration(data)
  })

export const acceptAcGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { acceptAcGeneration } = await import('@/server/projects/workspace-operations')
    return acceptAcGeneration(data)
  })

// ── P09 canonical Design workspace persistence ──────────────────────────

export const saveDesignContentFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { saveDesignContent } = await import('@/server/projects/workspace-operations')
    return saveDesignContent(data)
  })

export const saveDesignLayoutFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { saveDesignLayout } = await import('@/server/projects/workspace-operations')
    return saveDesignLayout(data)
  })

export const createDesignVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { createDesignVersion } = await import('@/server/projects/workspace-operations')
    return createDesignVersion(data)
  })

export const applyDesignProposalFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { applyDesignProposal } = await import('@/server/projects/workspace-operations')
    return applyDesignProposal(data)
  })

export const restoreDesignVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { restoreDesignVersion } = await import('@/server/projects/workspace-operations')
    return restoreDesignVersion(data)
  })

export const saveDesignDirectionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { saveDesignDirection } = await import('@/server/projects/workspace-operations')
    return saveDesignDirection(data)
  })

export const acceptDesignGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { acceptDesignGeneration } = await import('@/server/projects/workspace-operations')
    return acceptDesignGeneration(data)
  })

export const listDesignVersionsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { listDesignVersionsOperation } = await import('@/server/projects/workspace-operations')
    return listDesignVersionsOperation(data)
  })

export const getDesignVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { getDesignVersionOperation } = await import('@/server/projects/workspace-operations')
    return getDesignVersionOperation(data)
  })

// ── P10 canonical Build workspace persistence ───────────────────────────

export const acceptBuildGenerationFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { acceptBuildGeneration } = await import('@/server/projects/workspace-operations')
    return acceptBuildGeneration(data)
  })

export const mutateBuildPlanFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { mutateBuildPlan } = await import('@/server/projects/workspace-operations')
    return mutateBuildPlan(data)
  })

export const mutateBuildProgressFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { mutateBuildProgress } = await import('@/server/projects/workspace-operations')
    return mutateBuildProgress(data)
  })

export const saveBuildLayoutFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { saveBuildLayout } = await import('@/server/projects/workspace-operations')
    return saveBuildLayout(data)
  })

export const createBuildVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { createBuildVersion } = await import('@/server/projects/workspace-operations')
    return createBuildVersion(data)
  })

export const applyBuildProposalFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { applyBuildProposal } = await import('@/server/projects/workspace-operations')
    return applyBuildProposal(data)
  })

export const restoreBuildVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<ProjectRecordResult> => {
    const { restoreBuildVersion } = await import('@/server/projects/workspace-operations')
    return restoreBuildVersion(data)
  })

export const listBuildVersionsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { listBuildVersionsOperation } = await import('@/server/projects/workspace-operations')
    return listBuildVersionsOperation(data)
  })

export const getBuildVersionFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { getBuildVersionOperation } = await import('@/server/projects/workspace-operations')
    return getBuildVersionOperation(data)
  })
