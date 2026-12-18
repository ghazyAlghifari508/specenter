import { z } from 'zod'
import { ARTIFACT_DISPLAY_LABELS } from '@/lib/artifact-display'
import {
  PersistedProjectLibrarySchema,
  ProjectRecordSchema,
  validateProjectName,
  type PersistedProjectLibrary,
  type ProjectRecord,
} from '@/schemas/project'
import {
  computeContentRevision,
  extractPlainText,
  extractTocHeadings,
} from '@/features/prd/domain/document-identity'
import { buildFintrackSourcePrdContent } from '@/features/prd/domain/document-seed'
import { computeUpstreamContextRevision } from '@/features/prd/domain/context-sync'
import {
  hasCommittedPrd,
  PlanningWorkflowLockedError,
} from '@/features/projects/domain/project-lifecycle'
import type { AcWorkspaceState } from '@/schemas/ac'
import type {
  CompleteDiscoveryRequest,
  CompleteFeaturesGeneratePrdRequest,
  CompletePrdAndGenerateAcRequest,
  CompleteTechStackRequest,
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
  SaveSitemapRequest,
  SaveWireframeRequest,
  UpdateWireframeCanvasRequest,
  SavePrdWorkspaceRequest,
  SaveAcWorkspaceRequest,
  SaveTechStackDraftRequest,
  SaveTaskGenerationResultRequest,
  SaveTaskWorkspaceRequest,
  SaveProjectAssistantStateRequest,
} from '@/services/projects'
import { applyDesignContentPatch } from '@/features/design/domain/content-revision'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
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
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Draft project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (hasCommittedPrd(existing)) {
        throw new PlanningWorkflowLockedError()
      }
      const nowIso = new Date().toISOString()
      const total = request.discoveryDraft.questions.length
      const questionPos = Math.min(request.discoveryDraft.currentQuestionIndex + 1, total)
      const stageGuidance =
        request.discoveryDraft.viewMode === 'review'
          ? 'Discovery answers ready for review'
          : `Question ${questionPos} of ${total} in progress`

      const updated: ProjectRecord = {
        ...existing,
        name: request.name && request.name.trim().length > 0 ? request.name.trim() : existing.name,
        description: request.description ?? existing.description,
        planningStage: request.planningStage ?? existing.planningStage,
        updatedAt: nowIso,
        discoveryDraft: {
          ...request.discoveryDraft,
          updatedAt: nowIso,
        },
        mainPreview: {
          ...existing.mainPreview,
          kind: 'brief',
          documentLabel: 'Discovery Brief',
          overviewHeading: existing.mainPreview.overviewHeading ?? 'Discovery progress',
          guidanceText: stageGuidance,
        },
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

    async completeDiscovery(request: CompleteDiscoveryRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Draft project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (hasCommittedPrd(existing)) {
        throw new PlanningWorkflowLockedError()
      }
      const nowIso = new Date().toISOString()
      const updated: ProjectRecord = {
        ...existing,
        planningStage: 'tech-stack',
        isDraft: true,
        updatedAt: nowIso,
        discoveryDraft: {
          ...request.draft,
          viewMode: 'review',
          updatedAt: nowIso,
        },
        confirmedDiscovery: request.confirmedDiscovery,
        mainPreview: {
          kind: 'brief',
          documentLabel: 'Discovery Brief',
          overviewHeading: 'Confirmed discovery scope',
          guidanceText: request.confirmedDiscovery.analysisSummary,
        },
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

    async saveTechStackDraft(request: SaveTechStackDraftRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Draft project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be modified directly.')
      }
      if (hasCommittedPrd(existing)) {
        throw new PlanningWorkflowLockedError()
      }

      const nowIso = new Date().toISOString()
      const selectedCount = request.techStackDraft.selections.filter(
        (item) => item.technologyId !== null,
      ).length
      const totalCount = request.techStackDraft.categories.length

      const updated: ProjectRecord = {
        ...existing,
        planningStage: request.planningStage ?? existing.planningStage,
        updatedAt: nowIso,
        techStackDraft: {
          ...request.techStackDraft,
          updatedAt: nowIso,
        },
        mainPreview: {
          ...existing.mainPreview,
          kind: 'brief',
          documentLabel: 'Tech Stack Brief',
          overviewHeading: 'Tech stack selection',
          guidanceText: `${selectedCount} of ${totalCount} categories selected`,
        },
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

    async completeTechStackAndGenerateFeatures(
      request: CompleteTechStackRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Draft project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot advance to feature generation.')
      }
      if (hasCommittedPrd(existing)) {
        throw new PlanningWorkflowLockedError()
      }

      const nowIso = new Date().toISOString()
      const moduleTitles = request.featureGenerationHandoff.seedNodes
        .filter((node) => node.kind === 'module')
        .map((node) => node.title)
        .slice(0, 4)

      const updated: ProjectRecord = {
        ...existing,
        planningStage: 'features',
        isDraft: true,
        updatedAt: nowIso,
        techStackDraft: {
          ...request.techStackDraft,
          updatedAt: nowIso,
        },
        featureGenerationHandoff: request.featureGenerationHandoff,
        mainPreview: {
          kind: 'features',
          documentLabel: 'Feature Seed',
          overviewHeading: 'Prepared modules',
          featureItems: moduleTitles,
          guidanceText: `${request.featureGenerationHandoff.seedNodes.length} hierarchy nodes prepared for Feature Canvas.`,
        },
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

    async saveFeatureCanvas(request: SaveFeatureCanvasRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      if (hasCommittedPrd(existing)) {
        throw new PlanningWorkflowLockedError()
      }

      const nowIso = new Date().toISOString()
      const rootNode = request.featureCanvasState.nodes.find((n) => n.kind === 'project')
      const resolvedName = rootNode?.title.trim() || existing.name
      const moduleNodes = request.featureCanvasState.nodes.filter((n) => n.kind === 'module')
      const featureNodes = request.featureCanvasState.nodes.filter((n) => n.kind === 'feature')

      const updated: ProjectRecord = {
        ...existing,
        name: resolvedName,
        planningStage: request.planningStage ?? existing.planningStage,
        updatedAt: nowIso,
        featureCanvasState: {
          ...request.featureCanvasState,
          updatedAt: nowIso,
        },
        mainPreview:
          existing.planningStage === 'workspace' && existing.mainPreview.kind === 'prd'
            ? existing.mainPreview
            : {
                kind: 'features',
                documentLabel: 'Feature Canvas',
                overviewHeading: `${moduleNodes.length} modules - ${featureNodes.length} features`,
                featureItems: moduleNodes.slice(0, 4).map((m) => m.title),
                guidanceText: `${featureNodes.length} top-level features organized across ${moduleNodes.length} modules.`,
              },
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

    async saveSitemap(request: SaveSitemapRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }
      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      if (hasCommittedPrd(existing)) {
        throw new PlanningWorkflowLockedError()
      }
      if (request.sitemapState.projectId !== request.projectId) {
        throw new Error('Sitemap does not belong to this project.')
      }

      const nowIso = new Date().toISOString()
      const updated: ProjectRecord = {
        ...existing,
        updatedAt: nowIso,
        sitemapState: {
          ...request.sitemapState,
          updatedAt: nowIso,
        },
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

    async saveWireframe(request: SaveWireframeRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }
      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      if (hasCommittedPrd(existing)) {
        throw new PlanningWorkflowLockedError()
      }
      if (request.wireframeState.projectId !== request.projectId) {
        throw new Error('Wireframe does not belong to this project.')
      }
      // A wireframe may only advance from a source Sitemap revision that
      // actually exists on the project. This rejects stale writes prepared
      // against a replaced Sitemap without blocking normal reconciliation.
      if (
        existing.sitemapState &&
        request.wireframeState.sourceSitemapRevision !== existing.sitemapState.revision
      ) {
        // Sitemap autosave may still be in flight for the same edit session;
        // the hook retries with the current canonical snapshot.
        throw new Error('Wireframe is out of sync with the current Sitemap revision.')
      }

      const nowIso = new Date().toISOString()
      const updated: ProjectRecord = {
        ...existing,
        updatedAt: nowIso,
        wireframeState: {
          ...request.wireframeState,
          updatedAt: nowIso,
        },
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

    async updateWireframeCanvas(request: UpdateWireframeCanvasRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }
      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      if (hasCommittedPrd(existing)) {
        throw new PlanningWorkflowLockedError()
      }
      const wireframe = existing.wireframeState
      if (!wireframe) {
        throw new Error('No wireframe exists for this project.')
      }
      const nowIso = new Date().toISOString()
      const updated: ProjectRecord = {
        ...existing,
        updatedAt: nowIso,
        wireframeState: {
          ...wireframe,
          canvasState: request.canvasState,
          updatedAt: nowIso,
        },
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

    async completeFeaturesAndGeneratePrd(
      request: CompleteFeaturesGeneratePrdRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot advance to Spec generation.')
      }
      if (hasCommittedPrd(existing)) {
        throw new PlanningWorkflowLockedError()
      }

      const nowIso = new Date().toISOString()
      const rootNode = request.featureCanvasState.nodes.find((n) => n.kind === 'project')
      const resolvedName =
        rootNode?.title.trim() || request.initialPrdHandoff.projectName || existing.name

      const updated: ProjectRecord = {
        ...existing,
        name: resolvedName,
        planningStage: 'workspace',
        isDraft: true,
        updatedAt: nowIso,
        featureCanvasState: {
          ...request.featureCanvasState,
          updatedAt: nowIso,
        },
        initialPrdHandoff: {
          ...request.initialPrdHandoff,
          projectName: resolvedName,
        },
        mainPreview: {
          kind: 'prd',
          documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
          overviewHeading: request.initialPrdHandoff.sections[0]?.heading ?? 'Overview',
          featureItems: request.initialPrdHandoff.featureTraceability
            .slice(0, 4)
            .map((item) => item.title),
          guidanceText: request.initialPrdHandoff.summary,
        },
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

    async savePrdWorkspace(request: SavePrdWorkspaceRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }

      const nowIso = new Date().toISOString()
      const doc = request.prdWorkspaceState.document
      const headings = extractTocHeadings(doc.content)
      const firstParagraph = (doc.content.content ?? []).find(
        (node) => node.type === 'paragraph' && extractPlainText(node).trim().length > 0,
      )
      const excerpt = firstParagraph
        ? extractPlainText(firstParagraph).trim().slice(0, 140)
        : undefined

      const existingAc = existing.acceptanceCriteriaGenerationResult
      const meaningfulChangedForAc = Boolean(
        existingAc && existingAc.sourceMeaningfulPrdRevision !== doc.meaningfulRevision,
      )

      const prevDownstream = existing.downstreamArtifactStatus
      const nextDownstream = existingAc
        ? {
            acNeedsReview: meaningfulChangedForAc,
            tasksNeedsReview: prevDownstream?.tasksNeedsReview ?? false,
            affectedRequirementIds: meaningfulChangedForAc
              ? headings.slice(0, 4).map((h) => h.sectionId)
              : (prevDownstream?.affectedRequirementIds ?? []),
            lastAcSyncedPrdRevision: existingAc.sourcePrdRevision,
            lastTasksSyncedAcRevision: prevDownstream?.lastTasksSyncedAcRevision,
          }
        : (prevDownstream ?? null)

      const updated: ProjectRecord = {
        ...existing,
        planningStage: 'workspace',
        updatedAt: nowIso,
        prdWorkspaceState: {
          ...request.prdWorkspaceState,
          document: {
            ...doc,
            updatedAt: nowIso,
          },
        },
        downstreamArtifactStatus: nextDownstream,
        mainPreview: {
          kind: 'prd',
          documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
          overviewHeading: headings[0]?.text ?? 'Product overview',
          secondaryHeading: headings[1]?.text,
          featureItems: headings.slice(0, 4).map((h) => h.text),
          guidanceText: excerpt ?? existing.mainPreview.guidanceText,
        },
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

    async completePrdAndGenerateAc(
      request: CompletePrdAndGenerateAcRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot generate acceptance criteria.')
      }

      const nowIso = new Date().toISOString()
      const firstCriterion = request.acGenerationResult.criteria[0]

      const updated: ProjectRecord = {
        ...existing,
        planningStage: 'workspace',
        updatedAt: nowIso,
        prdWorkspaceState: {
          ...request.prdWorkspaceState,
          document: {
            ...request.prdWorkspaceState.document,
            updatedAt: nowIso,
          },
        },
        acceptanceCriteriaGenerationResult: request.acGenerationResult,
        downstreamArtifactStatus: {
          acNeedsReview: false,
          tasksNeedsReview: Boolean(existing.taskGraphPreview),
          affectedRequirementIds: [],
          lastAcSyncedPrdRevision: request.acGenerationResult.sourcePrdRevision,
          lastTasksSyncedAcRevision: existing.downstreamArtifactStatus?.lastTasksSyncedAcRevision,
        },
        acceptancePreview: firstCriterion
          ? {
              code: firstCriterion.id,
              title: firstCriterion.title,
              givenText: firstCriterion.givenText,
              whenText: firstCriterion.whenText,
              thenText: firstCriterion.thenText,
            }
          : existing.acceptancePreview,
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

    async saveAcWorkspace(request: SaveAcWorkspaceRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }

      const state: AcWorkspaceState = request.acWorkspaceState
      const nowIso = new Date().toISOString()
      const firstCriterion = state.criteria[0]
      const currentPrdRevision = existing.prdWorkspaceState?.document.meaningfulRevision ?? null
      const previousDownstream = existing.downstreamArtifactStatus
      const reviewed = request.acknowledgeReview === true
      const updated: ProjectRecord = {
        ...existing,
        updatedAt: nowIso,
        acWorkspaceState: state,
        acceptancePreview: firstCriterion
          ? {
              code: firstCriterion.displayId || firstCriterion.id,
              title: firstCriterion.title,
              givenText: firstCriterion.givenText,
              whenText: firstCriterion.whenText,
              thenText: firstCriterion.thenText,
            }
          : null,
        downstreamArtifactStatus: {
          acNeedsReview: reviewed ? false : (previousDownstream?.acNeedsReview ?? false),
          tasksNeedsReview:
            Boolean(
              existing.taskWorkspaceState ??
              existing.taskGenerationResult ??
              existing.taskGraphPreview,
            ) ||
            (previousDownstream?.tasksNeedsReview ?? false),
          affectedRequirementIds: reviewed
            ? []
            : (previousDownstream?.affectedRequirementIds ?? []),
          lastAcSyncedPrdRevision: existing.acceptanceCriteriaGenerationResult?.sourcePrdRevision,
          lastTasksSyncedAcRevision: previousDownstream?.lastTasksSyncedAcRevision,
          ...(reviewed && currentPrdRevision
            ? { acknowledgedPrdRevision: currentPrdRevision }
            : {}),
        },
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

    async saveTaskGenerationResult(
      request: SaveTaskGenerationResultRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }
      if (request.result.projectId !== request.projectId) {
        throw new Error('Task generation result belongs to another project.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      if (existing.taskGenerationResult) {
        throw new Error('A task artifact already exists for this project.')
      }

      const nowIso = new Date().toISOString()
      const updated: ProjectRecord = {
        ...existing,
        updatedAt: nowIso,
        taskGenerationResult: request.result,
        taskWorkspaceState:
          existing.taskWorkspaceState ??
          initializeTaskWorkspace(request.projectId, request.result, nowIso),
        taskGraphPreview: {
          rootLabel: 'Foundation',
          leftLabel: 'Core services',
          rightLabel: 'Product features',
          outcomeLabel: 'Verification',
        },
        downstreamArtifactStatus: {
          acNeedsReview: existing.downstreamArtifactStatus?.acNeedsReview ?? false,
          tasksNeedsReview: false,
          affectedRequirementIds: existing.downstreamArtifactStatus?.affectedRequirementIds ?? [],
          lastAcSyncedPrdRevision: existing.downstreamArtifactStatus?.lastAcSyncedPrdRevision,
          lastTasksSyncedAcRevision: request.result.sourceAcRevision,
        },
      }
      const nextProjects = [...library.projects]
      nextProjects[targetIndex] = updated
      writeLibraryStore({ ...library, projects: nextProjects, updatedAt: nowIso })
      return { ...updated }
    },

    async saveDesignGenerationResult(
      request: SaveDesignGenerationResultRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }
      if (request.result.projectId !== request.projectId) {
        throw new Error('Design generation result belongs to another project.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      if (existing.designGenerationResult) {
        throw new Error('A design artifact already exists for this project.')
      }

      const nowIso = new Date().toISOString()
      // Design commit touches only its own field: no downstream status,
      // previews, or existing Spec/AC/Tasks state are rewritten (§32).
      const updated: ProjectRecord = {
        ...existing,
        updatedAt: nowIso,
        designGenerationResult: request.result,
      }
      const nextProjects = [...library.projects]
      nextProjects[targetIndex] = updated
      writeLibraryStore({ ...library, projects: nextProjects, updatedAt: nowIso })
      return { ...updated }
    },

    async updateDesignLayout(request: UpdateDesignLayoutRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }
      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      const artifact = existing.designGenerationResult
      if (!artifact) {
        throw new Error('No design artifact exists for this project.')
      }

      // Layout patches only (§25): positions, device preferences, and the
      // canvas viewport/selection. Screen identity, HTML, criteria links,
      // and content timestamps are never rewritten by layout changes.
      const patches = new Map((request.screens ?? []).map((patch) => [patch.id, patch]))
      const screens = artifact.screens.map((screen) => {
        const patch = patches.get(screen.id)
        if (!patch) return screen
        return {
          ...screen,
          ...(patch.position ? { position: patch.position } : {}),
          ...(patch.device ? { device: patch.device } : {}),
        }
      })
      const nowIso = new Date().toISOString()
      const updated: ProjectRecord = {
        ...existing,
        updatedAt: nowIso,
        designGenerationResult: {
          ...artifact,
          screens,
          ...(request.canvasState !== undefined ? { canvasState: request.canvasState } : {}),
          updatedAt: nowIso,
        },
      }
      const nextProjects = [...library.projects]
      nextProjects[targetIndex] = updated
      writeLibraryStore({ ...library, projects: nextProjects, updatedAt: nowIso })
      return { ...updated }
    },

    async updateDesignContent(request: UpdateDesignContentRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }
      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      const artifact = existing.designGenerationResult
      if (!artifact) {
        throw new Error('No design artifact exists for this project.')
      }
      if (artifact.versionId !== request.baseVersionId) {
        throw new Error('Design has newer changes. Reload before applying this edit.')
      }
      const nowIso = new Date().toISOString()
      const nextArtifact = applyDesignContentPatch(
        artifact,
        {
          screens: request.screens,
          title: request.title,
          source: request.source,
          ...(request.proposalId ? { proposalId: request.proposalId } : {}),
        },
        nowIso,
      )
      const updated: ProjectRecord = {
        ...existing,
        updatedAt: nowIso,
        designGenerationResult: nextArtifact,
      }
      const nextProjects = [...library.projects]
      nextProjects[targetIndex] = updated
      writeLibraryStore({ ...library, projects: nextProjects, updatedAt: nowIso })
      return { ...updated }
    },

    async saveTaskWorkspace(request: SaveTaskWorkspaceRequest): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }
      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      if (request.taskWorkspaceState.projectId !== request.projectId) {
        throw new Error('Task workspace belongs to another project.')
      }

      if (request.expectedUpdatedAt && existing.updatedAt !== request.expectedUpdatedAt) {
        throw new Error(
          'A newer saved version replaced this task workspace. Reload before saving again.',
        )
      }
      const nowIso = new Date().toISOString()
      const previous = existing.downstreamArtifactStatus
      const reviewed = request.acknowledgeReview === true
      const updated: ProjectRecord = {
        ...existing,
        updatedAt: nowIso,
        taskWorkspaceState: request.taskWorkspaceState,
        downstreamArtifactStatus: {
          acNeedsReview: previous?.acNeedsReview ?? false,
          tasksNeedsReview: reviewed ? false : (previous?.tasksNeedsReview ?? false),
          affectedRequirementIds: previous?.affectedRequirementIds ?? [],
          lastAcSyncedPrdRevision: previous?.lastAcSyncedPrdRevision,
          lastTasksSyncedAcRevision:
            previous?.lastTasksSyncedAcRevision ?? request.taskWorkspaceState.source.acRevision,
        },
      }
      const nextProjects = [...library.projects]
      nextProjects[targetIndex] = updated
      writeLibraryStore({ ...library, projects: nextProjects, updatedAt: nowIso })
      return { ...updated }
    },

    async saveProjectAssistantState(
      request: SaveProjectAssistantStateRequest,
    ): Promise<ProjectRecord> {
      await wait(request.delayMs ?? DEFAULT_MOCK_DELAY_MS)
      const library = readLibraryStore(request.ownerId)
      const targetIndex = library.projects.findIndex((item) => item.id === request.projectId)
      if (targetIndex === -1) {
        throw new Error('Project no longer exists.')
      }

      const existing = library.projects[targetIndex]!
      if (existing.lifecycle === 'archived') {
        throw new Error('Archived projects cannot be edited.')
      }
      if (request.projectAssistantState.projectId !== request.projectId) {
        throw new Error('Assistant conversation belongs to another project.')
      }

      const workspaceUpdate = request.workspaceUpdate
      const workspaceProjectId =
        workspaceUpdate?.target === 'prd'
          ? workspaceUpdate.state.document.projectId
          : workspaceUpdate?.state.projectId
      if (workspaceUpdate && workspaceProjectId !== request.projectId) {
        throw new Error('Assistant proposal belongs to another project.')
      }

      const isLegacyMigration = !existing.projectAssistantState
      const clearLegacyMessages = <T extends { conversations: Array<{ messages: unknown[] }> }>(
        workspace: T | null | undefined,
      ): T | null | undefined =>
        workspace
          ? {
              ...workspace,
              conversations: workspace.conversations.map((conversation) => ({
                ...conversation,
                messages: [],
              })),
            }
          : workspace

      const prdWorkspaceState =
        workspaceUpdate?.target === 'prd' ? workspaceUpdate.state : existing.prdWorkspaceState
      const acWorkspaceState =
        workspaceUpdate?.target === 'ac' ? workspaceUpdate.state : existing.acWorkspaceState
      const taskWorkspaceState =
        workspaceUpdate?.target === 'tasks' ? workspaceUpdate.state : existing.taskWorkspaceState
      const designGenerationResult =
        workspaceUpdate?.target === 'design'
          ? workspaceUpdate.state
          : existing.designGenerationResult
      let mainPreview = existing.mainPreview
      let acceptancePreview = existing.acceptancePreview
      let downstreamArtifactStatus = existing.downstreamArtifactStatus

      if (workspaceUpdate?.target === 'prd') {
        const document = workspaceUpdate.state.document
        const headings = extractTocHeadings(document.content)
        const firstParagraph = (document.content.content ?? []).find(
          (node) => node.type === 'paragraph' && extractPlainText(node).trim().length > 0,
        )
        const excerpt = firstParagraph
          ? extractPlainText(firstParagraph).trim().slice(0, 140)
          : undefined
        const existingAc = existing.acceptanceCriteriaGenerationResult
        const meaningfulChangedForAc = Boolean(
          existingAc && existingAc.sourceMeaningfulPrdRevision !== document.meaningfulRevision,
        )
        const previous = existing.downstreamArtifactStatus
        downstreamArtifactStatus = existingAc
          ? {
              acNeedsReview: meaningfulChangedForAc,
              tasksNeedsReview: previous?.tasksNeedsReview ?? false,
              affectedRequirementIds: meaningfulChangedForAc
                ? headings.slice(0, 4).map((heading) => heading.sectionId)
                : (previous?.affectedRequirementIds ?? []),
              lastAcSyncedPrdRevision: existingAc.sourcePrdRevision,
              lastTasksSyncedAcRevision: previous?.lastTasksSyncedAcRevision,
            }
          : (previous ?? null)
        mainPreview = {
          kind: 'prd',
          documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
          overviewHeading: headings[0]?.text ?? 'Product overview',
          secondaryHeading: headings[1]?.text,
          featureItems: headings.slice(0, 4).map((heading) => heading.text),
          guidanceText: excerpt ?? existing.mainPreview.guidanceText,
        }
      } else if (workspaceUpdate?.target === 'ac') {
        const firstCriterion = workspaceUpdate.state.criteria[0]
        acceptancePreview = firstCriterion
          ? {
              code: firstCriterion.displayId || firstCriterion.id,
              title: firstCriterion.title,
              givenText: firstCriterion.givenText,
              whenText: firstCriterion.whenText,
              thenText: firstCriterion.thenText,
            }
          : null
        const previous = existing.downstreamArtifactStatus
        downstreamArtifactStatus = {
          acNeedsReview: previous?.acNeedsReview ?? false,
          tasksNeedsReview:
            Boolean(existing.taskGenerationResult ?? existing.taskGraphPreview) ||
            (previous?.tasksNeedsReview ?? false),
          affectedRequirementIds: previous?.affectedRequirementIds ?? [],
          lastAcSyncedPrdRevision: existing.acceptanceCriteriaGenerationResult?.sourcePrdRevision,
          lastTasksSyncedAcRevision: previous?.lastTasksSyncedAcRevision,
        }
      } else if (workspaceUpdate?.target === 'tasks') {
        const previous = existing.downstreamArtifactStatus
        downstreamArtifactStatus = {
          acNeedsReview: previous?.acNeedsReview ?? false,
          tasksNeedsReview: previous?.tasksNeedsReview ?? false,
          affectedRequirementIds: previous?.affectedRequirementIds ?? [],
          lastAcSyncedPrdRevision: previous?.lastAcSyncedPrdRevision,
          lastTasksSyncedAcRevision:
            previous?.lastTasksSyncedAcRevision ?? workspaceUpdate.state.source.acRevision,
        }
      }

      const updated: ProjectRecord = {
        ...existing,
        ...(workspaceUpdate?.target === 'prd' ? { planningStage: 'workspace' as const } : {}),
        updatedAt: new Date().toISOString(),
        projectAssistantState: request.projectAssistantState,
        mainPreview,
        acceptancePreview,
        downstreamArtifactStatus,
        prdWorkspaceState: isLegacyMigration
          ? clearLegacyMessages(prdWorkspaceState)
          : prdWorkspaceState,
        acWorkspaceState: isLegacyMigration
          ? clearLegacyMessages(acWorkspaceState)
          : acWorkspaceState,
        designGenerationResult,
        taskWorkspaceState: isLegacyMigration
          ? clearLegacyMessages(taskWorkspaceState)
          : taskWorkspaceState,
      }

      const nextProjects = [...library.projects]
      nextProjects[targetIndex] = updated
      writeLibraryStore({ ...library, projects: nextProjects, updatedAt: updated.updatedAt })
      return { ...updated }
    },
  }
}

export const mockProjectService: ProjectService = createMockProjectService()
