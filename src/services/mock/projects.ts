import { z } from 'zod'
import {
  PersistedProjectLibrarySchema,
  ProjectRecordSchema,
  validateProjectName,
  type PersistedProjectLibrary,
  type ProjectRecord,
} from '@/schemas/project'
import { computeContentRevision } from '@/features/prd/domain/document-identity'
import {
  buildFintrackSourcePrdContent,
  initializePrdWorkspaceFromProject,
} from '@/features/prd/domain/document-seed'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import {
  applyProposalChanges,
  initializeTaskWorkspace,
} from '@/features/tasks/domain/task-commands'
import { restoreTaskVersion } from '@/features/tasks/domain/task-history'
import { computeUpstreamContextRevision } from '@/features/prd/domain/context-sync'
import { applyDesignProposalToArtifact } from '@/features/design/domain/content-revision'
import { applyScopeProposalChanges } from '@/features/feature-canvas/domain/scope-proposal'
import {
  applyCompleteDiscovery,
  applyCompleteFeaturesAndGeneratePrd,
  applyCompletePrdAndGenerateAc,
  applyCompleteTechStackAndGenerateFeatures,
  applySaveAcWorkspace,
  applySaveDesignGenerationResult,
  applySaveDiscoveryDraft,
  applySaveFeatureCanvas,
  applySavePrdWorkspace,
  applySaveProjectAssistantState,
  applySaveTaskGenerationResult,
  applySaveTaskWorkspace,
  applySaveTechStackDraft,
  applySaveWireframe,
  applyUpdateDesignContent,
  applyUpdateDesignLayout,
  applyUpdateWireframeCanvas,
  applyPrototypeBuildPlanMutation,
  applyPrototypeBuildProgressMutation,
} from '@/features/projects/domain/workspace-mutations'
import type {
  AcceptAcGenerationRequest,
  AcceptBuildGenerationRequest,
  AcceptDesignGenerationRequest,
  AcceptSpecGenerationRequest,
  ApplyBuildProposalRequest,
  ApplyDesignProposalRequest,
  ApplyScopeProposalRequest,
  CompleteDiscoveryRequest,
  CompleteFeaturesGeneratePrdRequest,
  CompletePrdAndGenerateAcRequest,
  CompleteTechStackRequest,
  CreateBuildVersionRequest,
  MutateBuildPlanRequest,
  MutateBuildProgressRequest,
  RestoreBuildVersionRequest,
  SaveBuildLayoutRequest,
  SaveDesignGenerationResultRequest,
  UpdateDesignContentRequest,
  UpdateDesignLayoutRequest,
  CreateDraftProjectRequest,
  GetProjectRequest,
  ListProjectsRequest,
  ProjectLifecycleRequest,
  ProjectService,
  RenameProjectRequest,
  SaveDiscoveryDraftRequest,
  SaveFeatureCanvasRequest,
  SaveWireframeRequest,
  UpdateWireframeCanvasRequest,
  SavePrdWorkspaceRequest,
  SaveAcWorkspaceRequest,
  SaveTechStackDraftRequest,
  SaveTaskGenerationResultRequest,
  SaveTaskWorkspaceRequest,
  SaveProjectAssistantStateRequest,
} from '@/services/projects'
import { createSourceProjectFixtures } from './project-fixtures'

export const MOCK_PROJECTS_STORAGE_KEY = 'specenter.mock-projects.v2'
const LEGACY_PROJECTS_STORAGE_KEY = 'specenter.mock-projects.v1'

const DEFAULT_MOCK_DELAY_MS = 0

const MultiOwnerLibraryEnvelopeSchema = z.object({
  version: z.literal(1),
  owners: z.record(z.string(), PersistedProjectLibrarySchema),
})

type MultiOwnerLibraryEnvelope = z.infer<typeof MultiOwnerLibraryEnvelopeSchema>

function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function wait(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function createInitialLibrary(ownerId: string, seeded = true): PersistedProjectLibrary {
  return {
    version: 1,
    ownerId,
    initialized: true,
    projects: seeded ? createSourceProjectFixtures(ownerId) : [],
    updatedAt: new Date().toISOString(),
  }
}

function readEnvelope(): MultiOwnerLibraryEnvelope {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return { version: 1, owners: {} }
  }

  let raw: string | null = null
  try {
    raw = storage.getItem(MOCK_PROJECTS_STORAGE_KEY)
    if (!raw && storage.getItem(LEGACY_PROJECTS_STORAGE_KEY)) {
      storage.removeItem(LEGACY_PROJECTS_STORAGE_KEY)
    }
  } catch {
    return { version: 1, owners: {} }
  }

  if (!raw) {
    return { version: 1, owners: {} }
  }

  try {
    const parsedJson: unknown = JSON.parse(raw)
    const multiValidated = MultiOwnerLibraryEnvelopeSchema.safeParse(parsedJson)
    if (multiValidated.success) {
      return multiValidated.data
    }

    // Attempt partial recovery if malformed entries exist inside owners map
    if (
      typeof parsedJson === 'object' &&
      parsedJson !== null &&
      'owners' in parsedJson &&
      typeof (parsedJson as { owners: unknown }).owners === 'object' &&
      (parsedJson as { owners: unknown }).owners !== null
    ) {
      const recoveredOwners: Record<string, PersistedProjectLibrary> = {}
      const rawOwners = (parsedJson as { owners: Record<string, unknown> }).owners
      for (const [key, entry] of Object.entries(rawOwners)) {
        const direct = PersistedProjectLibrarySchema.safeParse(entry)
        if (direct.success) {
          recoveredOwners[key] = direct.data
          continue
        }
        if (
          typeof entry === 'object' &&
          entry !== null &&
          'projects' in entry &&
          Array.isArray((entry as { projects: unknown }).projects)
        ) {
          const validProjects: ProjectRecord[] = []
          for (const candidate of (entry as { projects: unknown[] }).projects) {
            const parsedProject = ProjectRecordSchema.safeParse(candidate)
            if (parsedProject.success) {
              validProjects.push(parsedProject.data)
            }
          }
          recoveredOwners[key] = {
            version: 1,
            ownerId: key,
            initialized:
              'initialized' in entry
                ? Boolean((entry as { initialized: unknown }).initialized)
                : true,
            projects: validProjects,
            updatedAt: new Date().toISOString(),
          }
        }
      }
      return { version: 1, owners: recoveredOwners }
    }
  } catch {
    // Fall back cleanly on corrupt JSON
  }

  return { version: 1, owners: {} }
}

function writeEnvelope(envelope: MultiOwnerLibraryEnvelope): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return
  }
  try {
    storage.setItem(MOCK_PROJECTS_STORAGE_KEY, JSON.stringify(envelope))
  } catch {
    // Ignore quota/storage unavailability errors in prototype mode.
  }
}

function readLibraryStore(ownerId: string): PersistedProjectLibrary {
  const envelope = readEnvelope()
  const existing = envelope.owners[ownerId]
  if (existing && existing.initialized) {
    const fintrack = existing.projects.find((project) => project.id === 'proj_fintrack')
    if (fintrack && !fintrack.initialPrdHandoff) {
      const seededFeatureState = createSourceProjectFixtures(ownerId).find(
        (project) => project.id === 'proj_fintrack',
      )?.featureCanvasState
      if (seededFeatureState) {
        const currentFeatureState = fintrack.featureCanvasState ?? seededFeatureState
        let migratedFintrack = fintrack
        let didMigrate = false

        if (!fintrack.featureCanvasState) {
          migratedFintrack = { ...migratedFintrack, featureCanvasState: seededFeatureState }
          didMigrate = true
        }

        const prdWorkspaceState = fintrack.prdWorkspaceState
        const prdDocument = prdWorkspaceState?.document
        const canonicalFintrackPrd = buildFintrackSourcePrdContent()
        const seededFeatureIds = new Set(
          currentFeatureState.nodes
            .filter((node) => node.kind === 'feature')
            .map((node) => node.id),
        )
        const hasResolvableFeatureMapping =
          prdDocument?.sectionMappings.some((mapping) =>
            mapping.sourceFeatureIds.some((featureId) => seededFeatureIds.has(featureId)),
          ) ?? false
        const isCanonicalSeedDocument =
          prdDocument?.documentRevision === computeContentRevision(canonicalFintrackPrd.content)
        const shouldRepairSeedMappings = isCanonicalSeedDocument && !hasResolvableFeatureMapping
        const shouldSyncFeatureRevision = prdDocument?.sourceFeatureRevision === 'feat_seed'

        if (
          currentFeatureState.hierarchyRevision === seededFeatureState.hierarchyRevision &&
          prdWorkspaceState &&
          prdDocument &&
          (shouldSyncFeatureRevision || shouldRepairSeedMappings)
        ) {
          const previousContextRevision = computeUpstreamContextRevision({
            ...fintrack,
            featureCanvasState: null,
          })
          const acknowledgedContextIsCurrent =
            !prdDocument.acknowledgedContextRevision ||
            prdDocument.acknowledgedContextRevision === previousContextRevision

          if (acknowledgedContextIsCurrent) {
            const projectWithSeededFeatures = {
              ...migratedFintrack,
              featureCanvasState: seededFeatureState,
            }
            migratedFintrack = {
              ...projectWithSeededFeatures,
              prdWorkspaceState: {
                ...prdWorkspaceState,
                document: {
                  ...prdDocument,
                  ...(shouldRepairSeedMappings
                    ? { sectionMappings: canonicalFintrackPrd.sectionMappings }
                    : {}),
                  sourceFeatureRevision: seededFeatureState.hierarchyRevision,
                  acknowledgedContextRevision:
                    computeUpstreamContextRevision(projectWithSeededFeatures),
                },
              },
            }
            didMigrate = true
          }
        }

        if (didMigrate) {
          const migrated: PersistedProjectLibrary = {
            ...existing,
            projects: existing.projects.map((project) =>
              project.id === 'proj_fintrack' ? migratedFintrack : project,
            ),
            updatedAt: new Date().toISOString(),
          }
          writeEnvelope({
            ...envelope,
            owners: { ...envelope.owners, [ownerId]: migrated },
          })
          return migrated
        }
      }
    }
    return existing
  }

  const initial = createInitialLibrary(ownerId, true)
  writeEnvelope({
    version: 1,
    owners: {
      ...envelope.owners,
      [ownerId]: initial,
    },
  })
  return initial
}

function writeLibraryStore(library: PersistedProjectLibrary): void {
  const envelope = readEnvelope()
  writeEnvelope({
    version: 1,
    owners: {
      ...envelope.owners,
      [library.ownerId]: library,
    },
  })
}

export function seedMockProjectLibrary(options: {
  ownerId: string
  projects?: ProjectRecord[]
  initialized?: boolean
}): PersistedProjectLibrary {
  const library: PersistedProjectLibrary = {
    version: 1,
    ownerId: options.ownerId,
    initialized: options.initialized ?? true,
    projects: options.projects ?? createSourceProjectFixtures(options.ownerId),
    updatedAt: new Date().toISOString(),
  }
  writeLibraryStore(library)
  return library
}

export function clearMockProjectLibrary(): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    return
  }
  try {
    storage.removeItem(MOCK_PROJECTS_STORAGE_KEY)
  } catch {
    // Ignore storage removal errors.
  }
}

export interface MockProjectLibraryDeletion {
  previousRaw: string | null
  nextRaw: string | null
  removed: boolean
  projectIds: string[]
}

/**
 * Remove one owner's project library in a single localStorage write. Other
 * owners' entries and unrecognized fields are preserved verbatim.
 *
 * Throws instead of guessing when the store cannot be parsed, so account
 * deletion never broad-clears unreadable project data.
 */
export function deleteMockProjectLibraryForOwner(ownerId: string): MockProjectLibraryDeletion {
  const storage = getSafeLocalStorage()
  if (!storage) {
    throw new Error('project-storage-unavailable')
  }

  const previousRaw = storage.getItem(MOCK_PROJECTS_STORAGE_KEY)
  if (previousRaw === null) {
    return { previousRaw: null, nextRaw: null, removed: false, projectIds: [] }
  }

  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(previousRaw)
  } catch {
    throw new Error('project-storage-unreadable')
  }

  if (typeof parsedJson !== 'object' || parsedJson === null) {
    throw new Error('project-storage-unreadable')
  }
  const envelope = parsedJson as { version?: unknown; owners?: unknown }
  if (
    envelope.version !== 1 ||
    typeof envelope.owners !== 'object' ||
    envelope.owners === null ||
    Array.isArray(envelope.owners)
  ) {
    throw new Error('project-storage-unreadable')
  }

  const owners = envelope.owners as Record<string, unknown>
  const entry = owners[ownerId]
  if (entry === undefined) {
    return { previousRaw, nextRaw: previousRaw, removed: false, projectIds: [] }
  }

  const projectIds: string[] = []
  if (typeof entry === 'object' && entry !== null && 'projects' in entry) {
    const projects = entry.projects
    if (Array.isArray(projects)) {
      for (const project of projects) {
        if (typeof project === 'object' && project !== null && 'id' in project) {
          if (typeof project.id === 'string') {
            projectIds.push(project.id)
          }
        }
      }
    }
  }

  const remainingOwners = Object.fromEntries(
    Object.entries(owners).filter(([key]) => key !== ownerId),
  )
  const nextRaw = JSON.stringify({ ...envelope, owners: remainingOwners })
  storage.setItem(MOCK_PROJECTS_STORAGE_KEY, nextRaw)

  return {
    previousRaw,
    nextRaw,
    removed: true,
    projectIds,
  }
}

export function restoreMockProjectLibraryRaw(raw: string | null): void {
  const storage = getSafeLocalStorage()
  if (!storage) {
    throw new Error('project-storage-unavailable')
  }
  if (raw === null) {
    storage.removeItem(MOCK_PROJECTS_STORAGE_KEY)
    return
  }
  storage.setItem(MOCK_PROJECTS_STORAGE_KEY, raw)
}

function updateStoredProject(
  ownerId: string,
  projectId: string,
  missingMessage: string,
  apply: (existing: ProjectRecord, nowIso: string) => ProjectRecord,
): ProjectRecord {
  const library = readLibraryStore(ownerId)
  const targetIndex = library.projects.findIndex((item) => item.id === projectId)
  if (targetIndex === -1) {
    throw new Error(missingMessage)
  }

  const existing = library.projects[targetIndex]!
  const nowIso = new Date().toISOString()
  const updated = apply(existing, nowIso)
  const nextProjects = [...library.projects]
  nextProjects[targetIndex] = updated
  writeLibraryStore({ ...library, projects: nextProjects, updatedAt: nowIso })
  return { ...updated }
}

export function createMockProjectService(): ProjectService {
  return {
    async listProjects(request: ListProjectsRequest): Promise<ProjectRecord[]> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      return library.projects.map((item) => ({ ...item }))
    },

    async getProject(request: GetProjectRequest): Promise<ProjectRecord | null> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const found = library.projects.find((item) => item.id === request.projectId)
      return found ? { ...found } : null
    },

    async renameProject(request: RenameProjectRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const nameCheck = validateProjectName(request.name)
      if (!nameCheck.valid) {
        throw new Error(nameCheck.error ?? 'Project name is required.')
      }

      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project not found.')
      }

      const existing = library.projects[targetIndex]!
      const nowIso = new Date().toISOString()
      const updated: ProjectRecord = {
        ...existing,
        name: nameCheck.trimmed,
        updatedAt: nowIso,
      }

      const nextProjects = [...library.projects]
      nextProjects[targetIndex] = updated
      writeLibraryStore({
        ...library,
        projects: nextProjects,
        updatedAt: nowIso,
      })
      return { ...updated }
    },

    async archiveProject(request: ProjectLifecycleRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project not found.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Project is already archived.')
      }

      const nowIso = new Date().toISOString()
      const updated: ProjectRecord = {
        ...existing,
        lifecycle: 'archived',
        archivedAt: nowIso,
        updatedAt: nowIso,
      }

      const nextProjects = [...library.projects]
      nextProjects[targetIndex] = updated
      writeLibraryStore({
        ...library,
        projects: nextProjects,
        updatedAt: nowIso,
      })
      return { ...updated }
    },

    async restoreProject(request: ProjectLifecycleRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project not found.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle !== 'archived') {
        throw new Error('Only archived projects can be restored.')
      }

      const nowIso = new Date().toISOString()
      const updated: ProjectRecord = {
        ...existing,
        lifecycle: 'active',
        archivedAt: null,
        updatedAt: nowIso,
      }

      const nextProjects = [...library.projects]
      nextProjects[targetIndex] = updated
      writeLibraryStore({
        ...library,
        projects: nextProjects,
        updatedAt: nowIso,
      })
      return { ...updated }
    },

    async deleteProject(request: ProjectLifecycleRequest): Promise<{ deletedId: string }> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project not found.')
      }

      const nextProjects = library.projects.filter((item) => item.id !== request.projectId)
      writeLibraryStore({
        ...library,
        projects: nextProjects,
        updatedAt: new Date().toISOString(),
      })
      return { deletedId: request.projectId }
    },

    async createDraftProject(request: CreateDraftProjectRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const nowIso = new Date().toISOString()
      const nameCheck = validateProjectName(request.name)
      const safeName = nameCheck.valid ? nameCheck.trimmed : 'New project'

      const briefGuidance = request.discoveryDraft.analysisSummary || request.description

      if (request.projectId) {
        const existingIndex = library.projects.findIndex((item) => item.id === request.projectId)
        if (existingIndex !== -1) {
          const existing = library.projects[existingIndex]!
          const updated: ProjectRecord = {
            ...existing,
            name: safeName,
            description: request.description,
            planningStage: 'discovery',
            isDraft: true,
            updatedAt: nowIso,
            discoveryDraft: request.discoveryDraft,
            mainPreview: {
              kind: 'brief',
              documentLabel: 'Idea Brief',
              overviewHeading: 'Idea summary',
              guidanceText: briefGuidance,
            },
          }
          const nextProjects = [...library.projects]
          nextProjects[existingIndex] = updated
          writeLibraryStore({
            ...library,
            projects: nextProjects,
            updatedAt: nowIso,
          })
          return { ...updated }
        }
      }

      const existingIds = new Set(library.projects.map((item) => item.id))
      const slug =
        safeName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 18) || 'draft'

      let counter = 1
      let candidateId = request.projectId ?? `proj_${slug}_${counter}`
      while (existingIds.has(candidateId)) {
        counter += 1
        candidateId = `proj_${slug}_${counter}`
      }

      const created: ProjectRecord = {
        id: candidateId,
        ownerId: request.ownerId,
        name: safeName,
        description: request.description,
        lifecycle: 'active',
        planningStage: 'discovery',
        isDraft: true,
        revision: 0,
        discoveryWriteRevision: 0,
        techStackWriteRevision: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        archivedAt: null,
        mainPreview: {
          kind: 'brief',
          documentLabel: 'Idea Brief',
          overviewHeading: 'Idea summary',
          guidanceText: briefGuidance,
        },
        acceptancePreview: null,
        taskGraphPreview: null,
        discoveryDraft: request.discoveryDraft,
        confirmedDiscovery: null,
      }

      writeLibraryStore({
        ...library,
        projects: [created, ...library.projects],
        updatedAt: nowIso,
      })
      return { ...created }
    },

    async saveDiscoveryDraft(request: SaveDiscoveryDraftRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Draft project no longer exists.',
        (existing, nowIso) => applySaveDiscoveryDraft(existing, request, nowIso),
      )
    },

    async completeDiscovery(request: CompleteDiscoveryRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Draft project no longer exists.',
        (existing, nowIso) => applyCompleteDiscovery(existing, request, nowIso),
      )
    },

    async saveTechStackDraft(request: SaveTechStackDraftRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Draft project no longer exists.',
        (existing, nowIso) => applySaveTechStackDraft(existing, request, nowIso),
      )
    },

    async completeTechStackAndGenerateFeatures(
      request: CompleteTechStackRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Draft project no longer exists.',
        (existing, nowIso) => applyCompleteTechStackAndGenerateFeatures(existing, request, nowIso),
      )
    },

    async saveFeatureCanvas(request: SaveFeatureCanvasRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applySaveFeatureCanvas(existing, request, nowIso),
      )
    },

    async saveWireframe(request: SaveWireframeRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applySaveWireframe(existing, request, nowIso),
      )
    },

    async updateWireframeCanvas(request: UpdateWireframeCanvasRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applyUpdateWireframeCanvas(existing, request, nowIso),
      )
    },

    async completeFeaturesAndGeneratePrd(
      request: CompleteFeaturesGeneratePrdRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applyCompleteFeaturesAndGeneratePrd(existing, request, nowIso),
      )
    },

    async savePrdWorkspace(request: SavePrdWorkspaceRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applySavePrdWorkspace(existing, request, nowIso),
      )
    },

    async completePrdAndGenerateAc(
      request: CompletePrdAndGenerateAcRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applyCompletePrdAndGenerateAc(existing, request, nowIso),
      )
    },

    async saveAcWorkspace(request: SaveAcWorkspaceRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applySaveAcWorkspace(existing, request, nowIso),
      )
    },

    async saveTaskGenerationResult(
      request: SaveTaskGenerationResultRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applySaveTaskGenerationResult(existing, request, nowIso),
      )
    },

    async saveDesignGenerationResult(
      request: SaveDesignGenerationResultRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applySaveDesignGenerationResult(existing, request, nowIso),
      )
    },

    async updateDesignLayout(request: UpdateDesignLayoutRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applyUpdateDesignLayout(existing, request, nowIso),
      )
    },

    async updateDesignContent(request: UpdateDesignContentRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applyUpdateDesignContent(existing, request, nowIso),
      )
    },

    async applyDesignProposal(request: ApplyDesignProposalRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => {
          const artifact = existing.designGenerationResult
          if (!artifact) throw new Error('No Design artifact exists for this project.')
          const proposal = artifact.proposals?.find((item) => item.id === request.proposalId)
          if (!proposal) throw new Error('The proposal is no longer available.')
          const outcome = applyDesignProposalToArtifact(artifact, proposal, nowIso)
          if (outcome.kind !== 'applied') {
            throw new Error('The proposal could not be applied to the current Design.')
          }
          return { ...existing, designGenerationResult: outcome.artifact, updatedAt: nowIso }
        },
      )
    },

    async applyScopeProposal(request: ApplyScopeProposalRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => {
          const canvas = existing.featureCanvasState
          const state = existing.projectAssistantState
          if (!canvas || !state) throw new Error('No scope is available for this project.')
          const proposal = (state.scopeProposals ?? []).find(
            (item) => item.id === request.proposalId,
          )
          if (!proposal) throw new Error('The proposal is no longer available.')
          if (proposal.status === 'applied') return existing
          const applied = applyScopeProposalChanges(canvas, proposal.changes)
          if (!applied.ok) throw new Error(applied.error)
          return {
            ...existing,
            featureCanvasState: applied.state,
            projectAssistantState: {
              ...state,
              scopeProposals: (state.scopeProposals ?? []).map((item) =>
                item.id === proposal.id ? { ...item, status: 'applied' as const } : item,
              ),
            },
            updatedAt: nowIso,
          }
        },
      )
    },

    async saveTaskWorkspace(request: SaveTaskWorkspaceRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applySaveTaskWorkspace(existing, request, nowIso),
      )
    },

    async saveProjectAssistantState(
      request: SaveProjectAssistantStateRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applySaveProjectAssistantState(existing, request, nowIso),
      )
    },

    // Prototype-only acceptance for isolated fixtures. The durable production
    // path accepts stored operation results through PostgreSQL instead.
    async acceptSpecGeneration(request: AcceptSpecGenerationRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing) => {
          if (existing.prdWorkspaceState) return existing
          const initialized = initializePrdWorkspaceFromProject(existing)
          if (!initialized.ok) throw new Error(initialized.error)
          return { ...existing, prdWorkspaceState: initialized.state }
        },
      )
    },

    async acceptAcGeneration(request: AcceptAcGenerationRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => {
          if (existing.acWorkspaceState) return existing
          const result = existing.acceptanceCriteriaGenerationResult
          if (!result) throw new Error('No generated acceptance criteria to accept.')
          return {
            ...existing,
            acWorkspaceState: createAcWorkspaceFromGeneration(
              existing.id,
              result,
              nowIso,
              existing.featureCanvasState?.nodes ?? [],
            ),
          }
        },
      )
    },

    // Prototype-only acceptance for isolated fixtures. The durable production
    // path accepts stored operation results through PostgreSQL instead.
    async acceptDesignGeneration(request: AcceptDesignGenerationRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing) => {
          if (existing.designGenerationResult) return existing
          throw new Error('No generated Design to accept.')
        },
      )
    },

    // Prototype-only Build operations for isolated fixtures. Production Build
    // persistence is server-authoritative (PostgreSQL); these exist so the
    // prototype service keeps the same interface.
    async acceptBuildGeneration(request: AcceptBuildGenerationRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => {
          if (existing.taskWorkspaceState) return existing
          if (!existing.taskGenerationResult) throw new Error('No generated Build plan to accept.')
          return {
            ...existing,
            taskWorkspaceState: initializeTaskWorkspace(
              existing.id,
              existing.taskGenerationResult,
              nowIso,
            ),
          }
        },
      )
    },

    async mutateBuildPlan(request: MutateBuildPlanRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => applyPrototypeBuildPlanMutation(existing, request.mutation, nowIso),
      )
    },

    async mutateBuildProgress(request: MutateBuildProgressRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) =>
          applyPrototypeBuildProgressMutation(existing, request.mutation, nowIso),
      )
    },

    async saveBuildLayout(request: SaveBuildLayoutRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => {
          const state = existing.taskWorkspaceState
          if (!state) throw new Error('No Build plan exists for this project.')
          if (
            state.layoutRevision !== undefined &&
            state.layoutRevision !== request.expectedLayoutRevision
          ) {
            throw new Error('A newer saved layout replaced this Build view.')
          }
          return {
            ...existing,
            updatedAt: nowIso,
            taskWorkspaceState: {
              ...state,
              ...(request.positions ? { positions: request.positions } : {}),
              ...(request.viewport ? { viewport: request.viewport } : {}),
              ...(request.viewportInitialized !== undefined
                ? { viewportInitialized: request.viewportInitialized }
                : {}),
              ...(request.activeView ? { activeView: request.activeView } : {}),
              ...(request.selectedTaskId !== undefined
                ? { selectedTaskId: request.selectedTaskId }
                : {}),
              layoutRevision: (state.layoutRevision ?? 0) + 1,
              updatedAt: nowIso,
            },
          }
        },
      )
    },

    async createBuildVersion(request: CreateBuildVersionRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => {
          const state = existing.taskWorkspaceState
          if (!state) throw new Error('No Build plan exists for this project.')
          return {
            ...existing,
            taskWorkspaceState: {
              ...state,
              versions: [
                ...state.versions,
                {
                  id: `taskver_${existing.id}_${state.versions.length + 1}`,
                  label: request.title ?? `Version ${state.versions.length + 1}`,
                  source: request.source,
                  createdAt: nowIso,
                  planRevision: state.planRevision,
                  tasks: state.tasks,
                  positions: state.positions,
                  phases: state.phases,
                },
              ],
              updatedAt: nowIso,
            },
          }
        },
      )
    },

    async applyBuildProposal(request: ApplyBuildProposalRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => {
          const state = existing.taskWorkspaceState
          if (!state) throw new Error('No Build plan exists for this project.')
          const proposal = state.proposals.find((item) => item.id === request.proposalId)
          if (!proposal) throw new Error('The proposal is no longer available.')
          const result = applyProposalChanges(state, proposal, nowIso)
          if (!result.changed) throw new Error(result.error ?? 'The proposal could not be applied.')
          return { ...existing, updatedAt: nowIso, taskWorkspaceState: result.state }
        },
      )
    },

    async restoreBuildVersion(request: RestoreBuildVersionRequest): Promise<ProjectRecord> {
      await wait(DEFAULT_MOCK_DELAY_MS)
      return updateStoredProject(
        request.ownerId,
        request.projectId,
        'Project no longer exists.',
        (existing, nowIso) => {
          const state = existing.taskWorkspaceState
          if (!state) throw new Error('No Build plan exists for this project.')
          const version = state.versions.find((item) => item.id === request.versionId)
          if (!version) throw new Error('The selected version is no longer available.')
          const restored = restoreTaskVersion(state, version, nowIso)
          if (!restored) throw new Error('This build plan cannot be restored.')
          return { ...existing, updatedAt: nowIso, taskWorkspaceState: restored }
        },
      )
    },
  }
}

export const mockProjectService: ProjectService = createMockProjectService()
