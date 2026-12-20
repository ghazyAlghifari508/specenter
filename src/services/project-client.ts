import { PlanningWorkflowLockedError } from '@/features/projects/domain/project-lifecycle'
import {
  applyCompleteFeaturesAndGeneratePrd,
  applyCompletePrdAndGenerateAc,
  applySaveAcWorkspace,
  applySaveDesignGenerationResult,
  applySaveFeatureCanvas,
  applySavePrdWorkspace,
  applySaveProjectAssistantState,
  applySaveTaskGenerationResult,
  applySaveTaskWorkspace,
  applySaveWireframe,
  applyUpdateDesignContent,
  applyUpdateDesignLayout,
  applyUpdateWireframeCanvas,
} from '@/features/projects/domain/workspace-mutations'
import {
  EMPTY_NAME_ERROR,
  validateProjectName,
  type ProjectRecord,
  type ProjectWorkspaceTransition,
} from '@/schemas/project'
import type { ProjectFailureReason, ProjectService } from '@/services/projects'
import {
  applyProjectArtifactOverlay,
  applyProjectArtifactOverlays,
  extractArtifactOverlay,
  mergeProjectWithOverlay,
  removeProjectArtifactOverlayEverywhere,
  writeProjectArtifactOverlay,
} from '@/services/project-artifacts'
import {
  archiveProjectFn,
  completeDiscoveryFn,
  completeTechStackAndGenerateFeaturesFn,
  createDraftProjectFn,
  deleteProjectFn,
  getProjectFn,
  listProjectsFn,
  renameProjectFn,
  restoreProjectFn,
  saveDiscoveryDraftFn,
  saveTechStackDraftFn,
  transitionProjectWorkspaceFn,
} from '@/services/project-functions'

const STALE_MESSAGE = 'This project changed in another tab. Reload before trying again.'
const TASK_STALE_MESSAGE =
  'A newer saved version replaced this task workspace. Reload before saving again.'

function requireExpectedRevision(expectedRevision: number | undefined): number {
  if (typeof expectedRevision !== 'number' || !Number.isInteger(expectedRevision)) {
    throw new Error('A project revision is required to change this project.')
  }
  return expectedRevision
}

function requireExpectedWriteRevision(expectedWriteRevision: number | undefined): number {
  if (typeof expectedWriteRevision !== 'number' || !Number.isInteger(expectedWriteRevision)) {
    throw new Error('An artifact write revision is required to save this artifact.')
  }
  return expectedWriteRevision
}

function mapListFailure(reason: ProjectFailureReason): Error {
  if (reason === 'session') {
    return new Error('Not authenticated')
  }
  return new Error('Could not load projects. Please try again.')
}

function mapGetFailure(reason: ProjectFailureReason): Error {
  if (reason === 'session') {
    return new Error('Not authenticated')
  }
  return new Error('Could not load project. Please try again.')
}

function mapMutationFailure(reason: ProjectFailureReason, fallback: string): Error {
  switch (reason) {
    case 'session':
      return new Error('Not authenticated')
    case 'not-found':
      return new Error('Project not found.')
    case 'archived':
      return new Error('Archived projects cannot be modified directly.')
    case 'planning-locked':
      return new PlanningWorkflowLockedError()
    case 'invalid-transition':
      return new Error('That project action is no longer valid. Reload and try again.')
    case 'stale':
      return new Error(STALE_MESSAGE)
    case 'conflict':
      return new Error(
        'This project changed or the request conflicts with saved state. Reload and try again.',
      )
    case 'invalid':
    case 'unavailable':
      return new Error(fallback)
  }
}

async function loadCanonicalProjectForWorkspace(
  projectId: string,
  missingMessage: string,
): Promise<ProjectRecord> {
  const result = await getProjectFn({ data: { projectId } })
  if (!result.ok) {
    if (result.reason === 'not-found' || result.reason === 'invalid') {
      throw new Error(missingMessage)
    }
    throw mapGetFailure(result.reason)
  }
  return result.project
}

interface TransitionalWorkspaceOptions {
  missingMessage: string
  archivedMessage?: string
  buildTransition: (existing: ProjectRecord, next: ProjectRecord) => ProjectWorkspaceTransition
}

/**
 * Shared transitional workspace execution:
 * 1. Load the authorized canonical project (browser overlay never grants access).
 * 2. Apply the shared pure artifact transformation and workflow invariants.
 * 3. Persist canonical metadata/revision/timestamp via a narrow server transition.
 * 4. Only after the server accepts, persist deferred artifacts in the local overlay.
 */
async function runTransitionalWorkspaceMutation(
  request: { projectId: string },
  apply: (existing: ProjectRecord, nowIso: string) => ProjectRecord,
  options: TransitionalWorkspaceOptions,
): Promise<ProjectRecord> {
  const canonical = await loadCanonicalProjectForWorkspace(
    request.projectId,
    options.missingMessage,
  )
  const existing = applyProjectArtifactOverlay(canonical)
  const nowIso = new Date().toISOString()
  const next = apply(existing, nowIso)
  const transition = options.buildTransition(existing, next)

  const result = await transitionProjectWorkspaceFn({
    data: { projectId: canonical.id, transition },
  })
  if (!result.ok) {
    if (result.reason === 'archived') {
      throw new Error(options.archivedMessage ?? 'Archived projects cannot be edited.')
    }
    if (result.reason === 'not-found') {
      throw new Error(options.missingMessage)
    }
    if (result.reason === 'planning-locked') {
      throw new PlanningWorkflowLockedError()
    }
    if (result.reason === 'stale') {
      throw new Error(TASK_STALE_MESSAGE)
    }
    throw mapMutationFailure(result.reason, "Couldn't save changes. Please try again.")
  }

  const updatedCanonical = result.project
  const overlay = extractArtifactOverlay(next)
  writeProjectArtifactOverlay(updatedCanonical.ownerId, updatedCanonical.id, overlay)
  return mergeProjectWithOverlay(updatedCanonical, overlay)
}

/**
 * Runtime project service: canonical P04 operations use authenticated server
 * functions; deferred workspace artifacts use the explicitly transitional
 * browser-local overlay (never an independent project identity or metadata).
 */
export const serverProjectService: ProjectService = {
  async listProjects() {
    const result = await listProjectsFn()
    if (!result.ok) {
      throw mapListFailure(result.reason)
    }
    return applyProjectArtifactOverlays(result.projects)
  },

  async getProject(request) {
    const result = await getProjectFn({ data: { projectId: request.projectId } })
    if (!result.ok) {
      if (result.reason === 'not-found' || result.reason === 'invalid') {
        return null
      }
      throw mapGetFailure(result.reason)
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async createDraftProject(request) {
    const input = {
      ...(request.projectId ? { projectId: request.projectId } : {}),
      name: request.name,
      description: request.description,
      discoveryDraft: request.discoveryDraft,
    }
    const result = await createDraftProjectFn({ data: input })
    if (!result.ok) {
      if (result.reason === 'invalid') {
        const nameCheck = validateProjectName(request.name)
        throw new Error(nameCheck.valid ? 'Project details are invalid.' : EMPTY_NAME_ERROR)
      }
      throw mapMutationFailure(result.reason, 'Could not create your project. Please try again.')
    }
    return result.project
  },

  async renameProject(request) {
    const nameCheck = validateProjectName(request.name)
    if (!nameCheck.valid) {
      throw new Error(nameCheck.error ?? EMPTY_NAME_ERROR)
    }
    const expectedRevision = requireExpectedRevision(request.expectedRevision)
    const result = await renameProjectFn({
      data: { projectId: request.projectId, name: nameCheck.trimmed, expectedRevision },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't update project. Please try again.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async archiveProject(request) {
    const expectedRevision = requireExpectedRevision(request.expectedRevision)
    const result = await archiveProjectFn({
      data: { projectId: request.projectId, expectedRevision },
    })
    if (!result.ok) {
      if (result.reason === 'invalid-transition') {
        throw new Error('Project is already archived.')
      }
      throw mapMutationFailure(result.reason, "Couldn't update project. Please try again.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async restoreProject(request) {
    const expectedRevision = requireExpectedRevision(request.expectedRevision)
    const result = await restoreProjectFn({
      data: { projectId: request.projectId, expectedRevision },
    })
    if (!result.ok) {
      if (result.reason === 'invalid-transition') {
        throw new Error('Only archived projects can be restored.')
      }
      throw mapMutationFailure(result.reason, "Couldn't update project. Please try again.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async deleteProject(request) {
    const expectedRevision = requireExpectedRevision(request.expectedRevision)
    const result = await deleteProjectFn({
      data: { projectId: request.projectId, expectedRevision },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't delete project. Please try again.")
    }
    removeProjectArtifactOverlayEverywhere(result.deletedId)
    return { deletedId: result.deletedId }
  },

  async saveDiscoveryDraft(request) {
    const result = await saveDiscoveryDraftFn({
      data: {
        projectId: request.projectId,
        discoveryDraft: request.discoveryDraft,
        expectedRevision: requireExpectedRevision(request.expectedRevision),
        expectedWriteRevision: requireExpectedWriteRevision(request.expectedWriteRevision),
        ...(request.name !== undefined ? { name: request.name } : {}),
        ...(request.description !== undefined ? { description: request.description } : {}),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't save Discovery. Please try again.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async completeDiscovery(request) {
    const result = await completeDiscoveryFn({
      data: {
        projectId: request.projectId,
        draft: request.draft,
        expectedRevision: requireExpectedRevision(request.expectedRevision),
        expectedWriteRevision: requireExpectedWriteRevision(request.expectedWriteRevision),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't complete Discovery. Please try again.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async saveTechStackDraft(request) {
    const result = await saveTechStackDraftFn({
      data: {
        projectId: request.projectId,
        techStackDraft: request.techStackDraft,
        expectedRevision: requireExpectedRevision(request.expectedRevision),
        expectedWriteRevision: requireExpectedWriteRevision(request.expectedWriteRevision),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't save Tech Stack. Please try again.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async completeTechStackAndGenerateFeatures(request) {
    const result = await completeTechStackAndGenerateFeaturesFn({
      data: {
        projectId: request.projectId,
        techStackDraft: request.techStackDraft,
        featureGenerationHandoff: request.featureGenerationHandoff,
        expectedRevision: requireExpectedRevision(request.expectedRevision),
        expectedWriteRevision: requireExpectedWriteRevision(request.expectedWriteRevision),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't complete Tech Stack. Please try again.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async saveFeatureCanvas(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applySaveFeatureCanvas(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: (_existing, next) => ({
          type: 'feature-canvas-saved',
          name: next.name,
        }),
      },
    )
  },

  async saveWireframe(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applySaveWireframe(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({ type: 'planning-step-saved' }),
      },
    )
  },

  async updateWireframeCanvas(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applyUpdateWireframeCanvas(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({ type: 'planning-step-saved' }),
      },
    )
  },

  async completeFeaturesAndGeneratePrd(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applyCompleteFeaturesAndGeneratePrd(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: (_existing, next) => ({
          type: 'spec-handoff-committed',
          name: next.name,
        }),
      },
    )
  },

  async savePrdWorkspace(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applySavePrdWorkspace(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({ type: 'prd-workspace-saved' }),
      },
    )
  },

  async completePrdAndGenerateAc(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applyCompletePrdAndGenerateAc(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({ type: 'prd-workspace-saved' }),
      },
    )
  },

  async saveAcWorkspace(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applySaveAcWorkspace(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({ type: 'workspace-saved' }),
      },
    )
  },

  async saveTaskGenerationResult(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applySaveTaskGenerationResult(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({ type: 'workspace-saved' }),
      },
    )
  },

  async saveDesignGenerationResult(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applySaveDesignGenerationResult(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({ type: 'workspace-saved' }),
      },
    )
  },

  async updateDesignLayout(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applyUpdateDesignLayout(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({ type: 'workspace-saved' }),
      },
    )
  },

  async updateDesignContent(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applyUpdateDesignContent(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({ type: 'workspace-saved' }),
      },
    )
  },

  async saveTaskWorkspace(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applySaveTaskWorkspace(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: (_existing, _next) => ({
          type: 'workspace-saved',
          ...(request.expectedUpdatedAt ? { expectedUpdatedAt: request.expectedUpdatedAt } : {}),
        }),
      },
    )
  },

  async saveProjectAssistantState(request) {
    return runTransitionalWorkspaceMutation(
      request,
      (existing, nowIso) => applySaveProjectAssistantState(existing, request, nowIso),
      {
        missingMessage: 'Project no longer exists.',
        buildTransition: () => ({
          type:
            request.workspaceUpdate?.target === 'prd' ? 'prd-workspace-saved' : 'workspace-saved',
        }),
      },
    )
  },
}
