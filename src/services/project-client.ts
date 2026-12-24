import { PlanningWorkflowLockedError } from '@/features/projects/domain/project-lifecycle'
import { specDriftMessage } from '@/features/prd/domain/generation/spec-drift'
import { applyCompletePrdAndGenerateAc } from '@/features/projects/domain/workspace-mutations'
import {
  EMPTY_NAME_ERROR,
  validateProjectName,
  type ProjectRecord,
  type ProjectWorkspaceTransition,
} from '@/schemas/project'
import { PROJECT_LIMIT_FAILURE_MESSAGE } from '@/schemas/billing'
import type { ProjectFailureReason, ProjectService } from '@/services/projects'
import {
  applyProjectArtifactOverlay,
  applyProjectArtifactOverlays,
  extractArtifactOverlay,
  mergeProjectWithOverlay,
  removeProjectArtifactOverlayEverywhere,
  writeDeferredConversations,
  writeProjectArtifactOverlay,
} from '@/services/project-artifacts'
import {
  acceptAcGenerationFn,
  acceptBuildGenerationFn,
  acceptDesignGenerationFn,
  acceptSpecGenerationFn,
  applyAcProposalFn,
  applyBuildProposalFn,
  applyDesignProposalFn,
  applyScopeProposalFn,
  applySpecProposalFn,
  archiveProjectFn,
  completeDiscoveryFn,
  completeTechStackAndGenerateFeaturesFn,
  createAcVersionFn,
  createBuildVersionFn,
  createDraftProjectFn,
  createSpecVersionFn,
  deleteProjectFn,
  getProjectFn,
  listProjectsFn,
  mutateBuildPlanFn,
  mutateBuildProgressFn,
  mutatePlanningArtifactFn,
  renameProjectFn,
  restoreAcVersionFn,
  restoreBuildVersionFn,
  restoreDesignVersionFn,
  restoreProjectFn,
  restoreSpecVersionFn,
  saveAcDocumentFn,
  saveBuildLayoutFn,
  saveProjectAssistantStateFn,
  saveDesignContentFn,
  saveDesignLayoutFn,
  saveDiscoveryDraftFn,
  saveSpecDocumentFn,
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

/** Typed project-limit failure so onboarding can show an actionable state. */
export class ProjectLimitError extends Error {
  constructor(message: string = PROJECT_LIMIT_FAILURE_MESSAGE) {
    super(message)
    this.name = 'ProjectLimitError'
  }
}

/**
 * Mutation failure that keeps the typed reason and the safe server diagnostic
 * (for example the drifted Spec source fields) for contextual recovery.
 */
class ProjectMutationError extends Error {
  readonly code: ProjectFailureReason
  readonly detail: string | undefined

  constructor(code: ProjectFailureReason, message: string, detail?: string) {
    super(message)
    this.name = 'ProjectMutationError'
    this.code = code
    this.detail = detail
  }
}

function mapMutationFailure(
  reason: ProjectFailureReason,
  fallback: string,
  detail?: string,
): Error {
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
      return new ProjectMutationError(
        reason,
        detail ? specDriftMessage(detail) : STALE_MESSAGE,
        detail,
      )
    case 'conflict':
      return new Error(
        'This project changed or the request conflicts with saved state. Reload and try again.',
      )
    case 'invalid':
    case 'unavailable':
      return new Error(fallback)
    case 'restricted':
      return new Error('Your account is restricted. Contact support for help.')
    case 'project-limit':
      return new ProjectLimitError(PROJECT_LIMIT_FAILURE_MESSAGE)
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

async function persistPlanningArtifact(
  request: { projectId: string },
  expectedRevision: number,
  mutation: unknown,
): Promise<ProjectRecord> {
  const result = await mutatePlanningArtifactFn({
    data: { projectId: request.projectId, expectedRevision, mutation },
  })
  if (!result.ok) throw mapMutationFailure(result.reason, "Couldn't save planning changes.")
  return applyProjectArtifactOverlay(result.project)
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
    return persistPlanningArtifact(
      request,
      requireExpectedWriteRevision(request.expectedWriteRevision),
      { type: 'feature', state: request.featureCanvasState },
    )
  },

  async saveWireframe(request) {
    return persistPlanningArtifact(
      request,
      requireExpectedWriteRevision(request.expectedWriteRevision),
      { type: 'wireframe', state: request.wireframeState },
    )
  },

  async updateWireframeCanvas(request) {
    return persistPlanningArtifact(
      request,
      requireExpectedWriteRevision(request.expectedWriteRevision),
      { type: 'wireframe-viewport', state: request.canvasState },
    )
  },

  async completeFeaturesAndGeneratePrd(request) {
    return persistPlanningArtifact(request, requireExpectedRevision(request.expectedRevision), {
      type: 'complete',
      expectedHierarchyRevision: request.featureCanvasState.hierarchyRevision,
    })
  },

  async savePrdWorkspace(request) {
    const expectedWriteRevision = requireExpectedWriteRevision(request.expectedWriteRevision)
    const state = request.prdWorkspaceState
    const mutation = request.mutation ?? { kind: 'document' }
    const documentInput = {
      content: state.document.content,
      sectionMappings: state.document.sectionMappings,
      ...(state.document.acknowledgedContextRevision !== undefined
        ? { acknowledgedContextRevision: state.document.acknowledgedContextRevision }
        : {}),
    }
    const result =
      mutation.kind === 'restore'
        ? await restoreSpecVersionFn({
            data: {
              projectId: request.projectId,
              versionId: mutation.versionId,
              expectedWriteRevision,
            },
          })
        : mutation.kind === 'proposal'
          ? await applySpecProposalFn({
              data: {
                projectId: request.projectId,
                expectedWriteRevision,
                baseDocumentRevision: mutation.baseRevision,
                document: documentInput,
                ...(mutation.title ? { title: mutation.title } : {}),
              },
            })
          : mutation.kind === 'checkpoint'
            ? await createSpecVersionFn({
                data: {
                  projectId: request.projectId,
                  expectedWriteRevision,
                  source: mutation.source,
                  ...(mutation.title ? { title: mutation.title } : {}),
                },
              })
            : await saveSpecDocumentFn({
                data: {
                  projectId: request.projectId,
                  expectedWriteRevision,
                  document: documentInput,
                },
              })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't save your Spec. Please try again.")
    }
    writeDeferredConversations(request.ownerId, request.projectId, {
      prd: {
        conversations: state.conversations,
        activeConversationId: state.activeConversationId,
      },
    })
    return applyProjectArtifactOverlay(result.project)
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
    const expectedWriteRevision = requireExpectedWriteRevision(request.expectedWriteRevision)
    const state = request.acWorkspaceState
    const mutation = request.mutation ?? { kind: 'document' }
    const result =
      mutation.kind === 'restore'
        ? await restoreAcVersionFn({
            data: {
              projectId: request.projectId,
              versionId: mutation.versionId,
              expectedWriteRevision,
            },
          })
        : mutation.kind === 'proposal'
          ? await applyAcProposalFn({
              data: {
                projectId: request.projectId,
                expectedWriteRevision,
                baseRevision: mutation.baseRevision,
                criteria: state.criteria,
                ...(state.document !== undefined ? { document: state.document } : {}),
                ...(mutation.title ? { title: mutation.title } : {}),
              },
            })
          : mutation.kind === 'checkpoint'
            ? await createAcVersionFn({
                data: {
                  projectId: request.projectId,
                  expectedWriteRevision,
                  source: mutation.source,
                  ...(mutation.title ? { title: mutation.title } : {}),
                },
              })
            : await saveAcDocumentFn({
                data: {
                  projectId: request.projectId,
                  expectedWriteRevision,
                  criteria: state.criteria,
                  ...(state.document !== undefined ? { document: state.document } : {}),
                  ...(request.acknowledgeReview ? { acknowledgeReview: true } : {}),
                },
              })
    if (!result.ok) {
      throw mapMutationFailure(
        result.reason,
        "Couldn't save acceptance criteria. Please try again.",
      )
    }
    writeDeferredConversations(request.ownerId, request.projectId, {
      ac: {
        conversations: state.conversations,
        activeConversationId: state.activeConversationId,
      },
    })
    return applyProjectArtifactOverlay(result.project)
  },

  async acceptSpecGeneration(request) {
    const result = await acceptSpecGenerationFn({
      data: {
        projectId: request.projectId,
        operationId: request.operationId,
        ...(request.expectedProjectRevision !== undefined
          ? { expectedProjectRevision: request.expectedProjectRevision }
          : {}),
        ...(request.expectedPrdWriteRevision !== undefined
          ? { expectedPrdWriteRevision: request.expectedPrdWriteRevision }
          : {}),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(
        result.reason,
        "Couldn't save the generated Spec. Try again.",
        result.detail,
      )
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async acceptAcGeneration(request) {
    const result = await acceptAcGenerationFn({
      data: {
        projectId: request.projectId,
        operationId: request.operationId,
        ...(request.expectedAcWriteRevision !== undefined
          ? { expectedAcWriteRevision: request.expectedAcWriteRevision }
          : {}),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(
        result.reason,
        "Couldn't save generated acceptance criteria. Try again.",
        result.detail,
      )
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async acceptDesignGeneration(request) {
    const result = await acceptDesignGenerationFn({
      data: {
        projectId: request.projectId,
        operationId: request.operationId,
        ...(request.expectedProjectRevision !== undefined
          ? { expectedProjectRevision: request.expectedProjectRevision }
          : {}),
        ...(request.expectedDesignWriteRevision !== undefined
          ? { expectedDesignWriteRevision: request.expectedDesignWriteRevision }
          : {}),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(
        result.reason,
        "Couldn't save the generated Design. Try again.",
        result.detail,
      )
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async saveTaskGenerationResult(_request) {
    // Prototype artifact replacement is not a canonical Build path. Generated
    // Build plans are accepted only from stored durable operations.
    throw new Error(
      'Prototype Build results are not accepted. Generate the Build plan through the workspace.',
    )
  },

  async saveDesignGenerationResult(_request) {
    // Prototype artifact replacement is not a canonical Design path. Generated
    // Design results are accepted only from stored durable operations.
    throw new Error(
      'Prototype Design results are not accepted. Generate Design through the workspace.',
    )
  },

  async updateDesignLayout(request) {
    let expected = request.expectedLayoutRevision
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (expected === undefined) {
        const latest = await loadCanonicalProjectForWorkspace(
          request.projectId,
          'Project no longer exists.',
        )
        expected = latest.designLayoutRevision
        if (expected === undefined) {
          throw new Error('Design layout is not available for this project.')
        }
      }
      const result = await saveDesignLayoutFn({
        data: {
          projectId: request.projectId,
          expectedLayoutRevision: expected,
          ...(request.screens
            ? {
                screens: request.screens.map((screen) => ({
                  id: screen.id,
                  ...(screen.position ? { position: screen.position } : {}),
                  ...(screen.device ? { device: screen.device } : {}),
                })),
              }
            : {}),
          ...(request.canvasState !== undefined ? { canvasState: request.canvasState } : {}),
        },
      })
      if (result.ok) return applyProjectArtifactOverlay(result.project)
      if (result.reason !== 'stale') {
        throw mapMutationFailure(result.reason, "Couldn't save the design layout.")
      }
      // Layout patches are narrow and idempotent; retry against the latest
      // layout revision instead of dropping the user's move.
      expected = undefined
    }
    throw new Error(STALE_MESSAGE)
  },

  async updateDesignContent(request) {
    if (request.versionId) {
      const expectedWriteRevision =
        request.expectedWriteRevision ??
        (await loadCanonicalProjectForWorkspace(request.projectId, 'Project no longer exists.'))
          .designWriteRevision
      if (expectedWriteRevision === undefined) {
        throw new Error('A Design revision is required to restore this version.')
      }
      const result = await restoreDesignVersionFn({
        data: {
          projectId: request.projectId,
          versionId: request.versionId,
          expectedWriteRevision,
        },
      })
      if (!result.ok) {
        throw mapMutationFailure(result.reason, "Couldn't restore this Design version.")
      }
      return applyProjectArtifactOverlay(result.project)
    }
    const expectedWriteRevision =
      request.expectedWriteRevision ??
      (await loadCanonicalProjectForWorkspace(request.projectId, 'Project no longer exists.'))
        .designWriteRevision
    if (expectedWriteRevision === undefined) {
      throw new Error('A Design revision is required to save this change.')
    }
    const result = await saveDesignContentFn({
      data: {
        projectId: request.projectId,
        baseVersionId: request.baseVersionId,
        screens: request.screens.map((screen) => ({ id: screen.id, html: screen.html })),
        title: request.title,
        source: request.source === 'ai-assisted' ? 'ai-assisted' : 'manual',
        expectedWriteRevision,
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't save the Design change.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async saveTaskWorkspace(_request) {
    // Whole-workspace replacement is not accepted: Build mutations are narrow
    // and revision-checked on the server.
    throw new Error(
      'The Build workspace is saved through its canonical mutations. Reload and try again.',
    )
  },

  async acceptBuildGeneration(request) {
    const result = await acceptBuildGenerationFn({
      data: {
        projectId: request.projectId,
        operationId: request.operationId,
        ...(request.expectedProjectRevision !== undefined
          ? { expectedProjectRevision: request.expectedProjectRevision }
          : {}),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(
        result.reason,
        "Couldn't save the generated Build plan. Try again.",
        result.detail,
      )
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async mutateBuildPlan(request) {
    const result = await mutateBuildPlanFn({
      data: { ...request.mutation, projectId: request.projectId },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't save the Build plan change.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async mutateBuildProgress(request) {
    const result = await mutateBuildProgressFn({
      data: { ...request.mutation, projectId: request.projectId },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't save the Build progress change.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async saveBuildLayout(request) {
    let expected = request.expectedLayoutRevision
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await saveBuildLayoutFn({
        data: {
          projectId: request.projectId,
          expectedLayoutRevision: expected,
          ...(request.positions ? { positions: request.positions } : {}),
          ...(request.viewport ? { viewport: request.viewport } : {}),
          ...(request.viewportInitialized !== undefined
            ? { viewportInitialized: request.viewportInitialized }
            : {}),
          ...(request.activeView ? { activeView: request.activeView } : {}),
          ...(request.selectedTaskId !== undefined
            ? { selectedTaskId: request.selectedTaskId }
            : {}),
        },
      })
      if (result.ok) return applyProjectArtifactOverlay(result.project)
      if (result.reason !== 'stale') {
        throw mapMutationFailure(result.reason, "Couldn't save the Build view.")
      }
      // Layout patches are narrow and idempotent: retry against the latest
      // layout revision instead of dropping the user's view change.
      const latest = await loadCanonicalProjectForWorkspace(
        request.projectId,
        'Project no longer exists.',
      )
      const nextRevision = latest.taskWorkspaceState?.layoutRevision
      if (nextRevision === undefined) {
        throw new Error('The Build layout is not available for this project.')
      }
      expected = nextRevision
    }
    throw new Error(STALE_MESSAGE)
  },

  async createBuildVersion(request) {
    const result = await createBuildVersionFn({
      data: {
        projectId: request.projectId,
        expectedPlanWriteRevision: request.expectedPlanWriteRevision,
        source: request.source,
        ...(request.title ? { title: request.title } : {}),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't create the Build version.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async applyBuildProposal(request) {
    const result = await applyBuildProposalFn({
      data: {
        projectId: request.projectId,
        proposalId: request.proposalId,
        basePlanRevision: request.basePlanRevision,
        sourceRevisionFingerprint: request.sourceRevisionFingerprint,
        instruction: request.instruction,
        changes: request.changes,
        expectedPlanWriteRevision: request.expectedPlanWriteRevision,
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't apply the Build proposal.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async applyDesignProposal(request) {
    const result = await applyDesignProposalFn({
      data: {
        projectId: request.projectId,
        proposalId: request.proposalId,
        baseVersionId: request.baseVersionId,
        screenId: request.screenId,
        html: request.html,
        title: request.title,
        expectedWriteRevision: request.expectedWriteRevision,
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't apply the design proposal.")
    }
    return result.project
  },

  async applyScopeProposal(request) {
    const result = await applyScopeProposalFn({
      data: {
        projectId: request.projectId,
        proposalId: request.proposalId,
        expectedAssistantWriteRevision: request.expectedAssistantWriteRevision,
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't apply the scope changes.")
    }
    return result.project
  },

  async restoreBuildVersion(request) {
    const result = await restoreBuildVersionFn({
      data: {
        projectId: request.projectId,
        versionId: request.versionId,
        expectedPlanWriteRevision: request.expectedPlanWriteRevision,
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't restore this Build version.")
    }
    return applyProjectArtifactOverlay(result.project)
  },

  async saveProjectAssistantState(request) {
    const result = await saveProjectAssistantStateFn({
      data: {
        projectId: request.projectId,
        expectedAssistantWriteRevision: request.expectedAssistantWriteRevision ?? 0,
        projectAssistantState: request.projectAssistantState,
        ...(request.workspaceUpdate ? { workspaceUpdate: request.workspaceUpdate } : {}),
      },
    })
    if (!result.ok) {
      throw mapMutationFailure(result.reason, "Couldn't save the assistant conversation.")
    }
    return result.project
  },
}
