// @vitest-environment jsdom
/**
 * Service → authenticated server boundary → PostgreSQL → deferred overlay
 * compatibility flow for the P05 Discovery and Tech Stack workflow. Uses
 * isolated test-owned accounts and cleans up only the data it created.
 */
import { eq } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { serverProjectService } from '@/services/project-client'
import {
  TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
  readProjectArtifactOverlay,
  writeProjectArtifactOverlay,
} from '@/services/project-artifacts'
import {
  cleanupProjectIntegrationActors,
  storeSuccessfulFeatureOperation,
  createProjectIntegrationActor,
  makeCompletableIntegrationDiscoveryDraft,
  makeIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

interface RawArtifactEnvelope {
  owners?: Record<string, Record<string, Record<string, unknown>>>
}

function requireRevision(project: { revision?: number }): number {
  if (typeof project.revision !== 'number') {
    throw new Error('Expected a server-backed project revision')
  }
  return project.revision
}

const bridge = vi.hoisted(() => ({
  request: null as Request | null,
}))

vi.mock('@/services/project-functions', async () => {
  const lifecycle = await import('@/server/project-lifecycle')
  const activeRequest = () => {
    if (!bridge.request) throw new Error('Integration request not configured')
    return bridge.request
  }
  return {
    listProjectsFn: () => lifecycle.listProjects(activeRequest()),
    getProjectFn: ({ data }: { data: unknown }) => lifecycle.getProject(data, activeRequest()),
    createDraftProjectFn: ({ data }: { data: unknown }) =>
      lifecycle.createDraftProject(data, activeRequest()),
    renameProjectFn: ({ data }: { data: unknown }) =>
      lifecycle.renameProject(data, activeRequest()),
    archiveProjectFn: ({ data }: { data: unknown }) =>
      lifecycle.archiveProject(data, activeRequest()),
    restoreProjectFn: ({ data }: { data: unknown }) =>
      lifecycle.restoreProject(data, activeRequest()),
    deleteProjectFn: ({ data }: { data: unknown }) =>
      lifecycle.deleteProject(data, activeRequest()),
    saveDiscoveryDraftFn: ({ data }: { data: unknown }) =>
      lifecycle.saveDiscoveryDraft(data, activeRequest()),
    completeDiscoveryFn: ({ data }: { data: unknown }) =>
      lifecycle.completeDiscovery(data, activeRequest()),
    saveTechStackDraftFn: ({ data }: { data: unknown }) =>
      lifecycle.saveTechStackDraft(data, activeRequest()),
    completeTechStackAndGenerateFeaturesFn: ({ data }: { data: unknown }) =>
      lifecycle.completeTechStackAndGenerateFeatures(data, activeRequest()),
    transitionProjectWorkspaceFn: ({ data }: { data: unknown }) =>
      lifecycle.transitionProjectWorkspace(data, activeRequest()),
  }
})

describe.runIf(HAS_INTEGRATION_ENV)(
  'P05 planning workspace compatibility (service + PostgreSQL + deferred overlay)',
  () => {
    let actor: ProjectIntegrationActor
    let otherActor: ProjectIntegrationActor
    const actors: ProjectIntegrationActor[] = []

    beforeAll(async () => {
      actor = await createProjectIntegrationActor('p05_compat')
      otherActor = await createProjectIntegrationActor('p05_compat_other')
      actors.push(actor, otherActor)
    })

    afterEach(() => {
      window.localStorage.clear()
      bridge.request = null
    })

    afterAll(async () => {
      await cleanupProjectIntegrationActors(actors)
      await closeDatabase()
    })

    it('persists Discovery and Tech Stack through the real server boundary, completes both stages atomically, and preserves deferred overlays', async () => {
      const { mockTechStackService } = await import('@/services/mock/tech-stack')
      bridge.request = actor.request
      const projectId = makeIntegrationProjectId('compat_p05')

      const empty = await serverProjectService.listProjects({ ownerId: actor.userId })
      expect(empty).toEqual([])

      const initialDraft = makeCompletableIntegrationDiscoveryDraft({
        ideaText: 'Plan a community garden plot booking app',
        inferredName: 'Garden Plot',
        analysisSummary: 'Booking and scheduling scope.',
      })

      const created = await serverProjectService.createDraftProject({
        ownerId: actor.userId,
        projectId,
        name: 'Garden Plot',
        description: initialDraft.ideaText,
        discoveryDraft: initialDraft,
      })
      expect(created.id).toBe(projectId)
      expect(created.ownerId).toBe(actor.accountId)
      expect(created.planningStage).toBe('discovery')
      expect(created.discoveryDraft).toEqual(initialDraft)
      expect(created.confirmedDiscovery).toBeNull()
      expect(created.techStackDraft).toBeNull()
      expect(created.featureGenerationHandoff).toBeNull()
      expect(created.discoveryWriteRevision).toBe(0)
      expect(created.techStackWriteRevision).toBe(0)

      // Legacy v1 overlay containing retired P05 fields + valid deferred data.
      window.localStorage.setItem(
        TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
        JSON.stringify({
          version: 1,
          owners: {
            [actor.accountId]: {
              [projectId]: {
                discoveryDraft: makeIntegrationDiscoveryDraft({
                  ideaText: 'Local-only legacy discovery text',
                }),
                downstreamArtifactStatus: {
                  acNeedsReview: true,
                  tasksNeedsReview: false,
                  affectedRequirementIds: ['REQ-COMPAT'],
                },
              },
            },
          },
        }),
      )

      // Canonical server Discovery wins over legacy browser P05 data while the
      // valid deferred artifact is still attached.
      const opened = await serverProjectService.getProject({
        ownerId: actor.userId,
        projectId,
      })
      expect(opened?.discoveryDraft?.ideaText).toBe(initialDraft.ideaText)
      expect(opened?.downstreamArtifactStatus?.affectedRequirementIds).toEqual(['REQ-COMPAT'])
      expect(
        Object.hasOwn(
          readProjectArtifactOverlay(actor.accountId, projectId) ?? {},
          'discoveryDraft',
        ),
      ).toBe(false)

      // Save a Discovery draft into PostgreSQL.
      const updatedDraft = makeCompletableIntegrationDiscoveryDraft({
        ideaText: initialDraft.ideaText,
        inferredName: 'Garden Plot',
        analysisSummary: 'Booking, waitlists, and scheduling scope.',
        currentQuestionIndex: 2,
      })
      const saved = await serverProjectService.saveDiscoveryDraft({
        ownerId: actor.userId,
        projectId,
        name: 'Garden Plot',
        description: updatedDraft.ideaText,
        discoveryDraft: updatedDraft,
        expectedRevision: requireRevision(created),
        expectedWriteRevision: created.discoveryWriteRevision,
      })
      expect(saved.revision).toBe(0)
      expect(saved.discoveryWriteRevision).toBe(1)
      expect(saved.planningStage).toBe('discovery')
      expect(saved.discoveryDraft?.analysisSummary).toBe(
        'Booking, waitlists, and scheduling scope.',
      )
      expect(saved.discoveryDraft?.currentQuestionIndex).toBe(2)
      expect(saved.mainPreview.documentLabel).toBe('Discovery Brief')
      expect(saved.downstreamArtifactStatus?.affectedRequirementIds).toEqual(['REQ-COMPAT'])

      // Independent fresh read proves PostgreSQL persistence, not an in-memory object.
      const db = getDatabase()
      const [savedRow] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
      expect(savedRow?.discoveryDraft?.analysisSummary).toBe(
        'Booking, waitlists, and scheduling scope.',
      )
      expect(savedRow?.discoveryWriteRevision).toBe(1)
      expect(savedRow?.confirmedDiscovery).toBeNull()

      // Complete Discovery atomically: persisted draft + confirmed context + stage.
      const completed = await serverProjectService.completeDiscovery({
        ownerId: actor.userId,
        projectId,
        draft: updatedDraft,
        expectedRevision: requireRevision(saved),
        expectedWriteRevision: saved.discoveryWriteRevision,
      })
      expect(completed.planningStage).toBe('tech-stack')
      expect(completed.revision).toBe(requireRevision(saved) + 1)
      expect(completed.discoveryWriteRevision).toBe(2)
      expect(completed.confirmedDiscovery?.projectId).toBe(projectId)
      expect(completed.confirmedDiscovery?.projectName).toBe('Garden Plot')
      expect(completed.confirmedDiscovery?.analysisSummary).toBe(
        'Booking, waitlists, and scheduling scope.',
      )
      expect(completed.mainPreview.overviewHeading).toBe('Confirmed discovery scope')
      expect(completed.downstreamArtifactStatus?.affectedRequirementIds).toEqual(['REQ-COMPAT'])

      const [completedRow] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
      expect(completedRow?.planningStage).toBe('tech-stack')
      expect(completedRow?.confirmedDiscovery?.projectId).toBe(projectId)
      expect(completedRow?.discoveryDraft?.viewMode).toBe('review')
      expect(completedRow?.featureGenerationHandoff).toBeNull()

      const confirmed = completed.confirmedDiscovery
      if (!confirmed) throw new Error('Expected persisted confirmed discovery')

      // Save a Tech Stack draft for the canonical confirmed Discovery.
      const baseline = buildRecommendedBaseline({
        projectName: completed.name,
        confirmedDiscovery: confirmed,
        mode: 'complete',
      })
      const stackDraft = {
        ...createDraftFromBaseline({ projectId, baseline }),
        compatibility: evaluateStackCompatibility(createDraftFromBaseline({ projectId, baseline })),
      }
      const savedStack = await serverProjectService.saveTechStackDraft({
        ownerId: actor.userId,
        projectId,
        techStackDraft: stackDraft,
        expectedRevision: requireRevision(completed),
        expectedWriteRevision: completed.techStackWriteRevision,
      })
      expect(savedStack.revision).toBe(completed.revision)
      expect(savedStack.techStackWriteRevision).toBe(1)
      expect(savedStack.planningStage).toBe('tech-stack')
      expect(savedStack.techStackDraft?.selections.length).toBeGreaterThan(0)
      expect(savedStack.mainPreview.documentLabel).toBe('Tech Stack Brief')
      expect(savedStack.downstreamArtifactStatus?.affectedRequirementIds).toEqual(['REQ-COMPAT'])

      const [stackRow] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
      expect(stackRow?.techStackDraft?.projectId).toBe(projectId)
      expect(stackRow?.techStackDraft?.discoveryRevision).toBe(stackDraft.discoveryRevision)
      expect(stackRow?.techStackWriteRevision).toBe(1)

      // Generate the existing deterministic prototype handoff and complete atomically.
      const acceptedStack = savedStack.techStackDraft
      if (!acceptedStack) throw new Error('Expected persisted Tech Stack draft')
      const handoff = await mockTechStackService.generateFeatures({
        projectId,
        projectName: savedStack.name,
        confirmedDiscovery: confirmed,
        draft: acceptedStack,
        operationId: globalThis.crypto.randomUUID(),
        delayMs: 0,
      })
      await storeSuccessfulFeatureOperation(handoff)
      const featureReady = await serverProjectService.completeTechStackAndGenerateFeatures({
        ownerId: actor.userId,
        projectId,
        techStackDraft: acceptedStack,
        featureGenerationHandoff: handoff,
        expectedRevision: requireRevision(savedStack),
        expectedWriteRevision: savedStack.techStackWriteRevision,
      })
      expect(featureReady.planningStage).toBe('features')
      expect(featureReady.revision).toBe(requireRevision(savedStack) + 1)
      expect(featureReady.techStackWriteRevision).toBe(2)
      expect(featureReady.featureGenerationHandoff?.operationId).toBe(handoff.operationId)
      expect(featureReady.featureGenerationHandoff?.seedNodes.length).toBeGreaterThan(0)
      expect(featureReady.featureGenerationHandoff?.discoveryRevision).toBe(
        acceptedStack.discoveryRevision,
      )
      expect(featureReady.featureGenerationHandoff?.stackRevision).toBe(acceptedStack.stackRevision)
      expect(featureReady.mainPreview.documentLabel).toBe('Feature Canvas')
      expect(featureReady.downstreamArtifactStatus?.affectedRequirementIds).toEqual(['REQ-COMPAT'])

      const [featureRow] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
      expect(featureRow?.planningStage).toBe('features')
      expect(featureRow?.featureGenerationHandoff?.operationId).toBe(handoff.operationId)
      expect(featureRow?.techStackDraft?.updatedAt).toBeTruthy()

      // Fresh read through the service returns canonical P05 state + deferred data.
      const refreshed = await serverProjectService.getProject({
        ownerId: actor.userId,
        projectId,
      })
      expect(refreshed?.planningStage).toBe('features')
      expect(refreshed?.confirmedDiscovery?.projectId).toBe(projectId)
      expect(refreshed?.techStackDraft?.stackRevision).toBe(acceptedStack.stackRevision)
      expect(refreshed?.featureGenerationHandoff?.operationId).toBe(handoff.operationId)
      expect(refreshed?.downstreamArtifactStatus?.affectedRequirementIds).toEqual(['REQ-COMPAT'])

      // Active deferred overlay never receives retired P05 fields, while raw
      // legacy P05 data on disk remains untouched.
      writeProjectArtifactOverlay(actor.accountId, projectId, {
        downstreamArtifactStatus: {
          acNeedsReview: false,
          tasksNeedsReview: true,
          affectedRequirementIds: ['REQ-COMPAT'],
        },
      })
      const activeOverlay = readProjectArtifactOverlay(actor.accountId, projectId)
      expect(activeOverlay).not.toBeNull()
      for (const retiredKey of [
        'discoveryDraft',
        'confirmedDiscovery',
        'techStackDraft',
        'featureGenerationHandoff',
      ]) {
        expect(Object.hasOwn(activeOverlay ?? {}, retiredKey)).toBe(false)
      }
      const rawEnvelope: RawArtifactEnvelope = JSON.parse(
        window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY) ?? '{}',
      )
      expect(rawEnvelope.owners?.[actor.accountId]?.[projectId]?.discoveryDraft).toBeDefined()

      // Rename preserves canonical P05 state and artifact write revisions.
      const renamed = await serverProjectService.renameProject({
        ownerId: actor.userId,
        projectId,
        name: 'Garden Plot Pro',
        expectedRevision: requireRevision(featureReady),
      })
      expect(renamed.name).toBe('Garden Plot Pro')
      expect(renamed.revision).toBe(requireRevision(featureReady) + 1)
      expect(renamed.discoveryWriteRevision).toBe(featureReady.discoveryWriteRevision)
      expect(renamed.techStackWriteRevision).toBe(featureReady.techStackWriteRevision)
      expect(renamed.confirmedDiscovery?.projectId).toBe(projectId)
      expect(renamed.techStackDraft?.stackRevision).toBe(acceptedStack.stackRevision)
      expect(renamed.featureGenerationHandoff?.operationId).toBe(handoff.operationId)

      // Archive/restore preserve P05 state and reject mutations while archived.
      const archived = await serverProjectService.archiveProject({
        ownerId: actor.userId,
        projectId,
        expectedRevision: requireRevision(renamed),
      })
      expect(archived.lifecycle).toBe('archived')
      expect(archived.featureGenerationHandoff?.operationId).toBe(handoff.operationId)
      await expect(
        serverProjectService.saveTechStackDraft({
          ownerId: actor.userId,
          projectId,
          techStackDraft: acceptedStack,
          expectedRevision: requireRevision(archived),
          expectedWriteRevision: archived.techStackWriteRevision,
        }),
      ).rejects.toThrow('Archived projects cannot be modified directly.')
      const restored = await serverProjectService.restoreProject({
        ownerId: actor.userId,
        projectId,
        expectedRevision: requireRevision(archived),
      })
      expect(restored.lifecycle).toBe('active')
      expect(restored.featureGenerationHandoff?.operationId).toBe(handoff.operationId)

      // Another authenticated account cannot read or mutate the project or artifacts.
      bridge.request = otherActor.request
      expect(await serverProjectService.listProjects({ ownerId: otherActor.userId })).toEqual([])
      expect(
        await serverProjectService.getProject({ ownerId: otherActor.userId, projectId }),
      ).toBeNull()
      await expect(
        serverProjectService.saveDiscoveryDraft({
          ownerId: otherActor.userId,
          projectId,
          discoveryDraft: updatedDraft,
          expectedRevision: requireRevision(restored),
          expectedWriteRevision: restored.discoveryWriteRevision,
        }),
      ).rejects.toThrow('Project not found.')
      await expect(
        serverProjectService.completeDiscovery({
          ownerId: otherActor.userId,
          projectId,
          draft: updatedDraft,
          expectedRevision: requireRevision(restored),
          expectedWriteRevision: restored.discoveryWriteRevision,
        }),
      ).rejects.toThrow('Project not found.')
      await expect(
        serverProjectService.saveTechStackDraft({
          ownerId: otherActor.userId,
          projectId,
          techStackDraft: acceptedStack,
          expectedRevision: requireRevision(restored),
          expectedWriteRevision: restored.techStackWriteRevision,
        }),
      ).rejects.toThrow('Project not found.')
      await expect(
        serverProjectService.completeTechStackAndGenerateFeatures({
          ownerId: otherActor.userId,
          projectId,
          techStackDraft: acceptedStack,
          featureGenerationHandoff: handoff,
          expectedRevision: requireRevision(restored),
          expectedWriteRevision: restored.techStackWriteRevision,
        }),
      ).rejects.toThrow('Project not found.')

      // Back to the owner: deleting removes browser overlays and keeps the row
      // as provisional soft-deleted state; stale calls cannot resurrect it.
      bridge.request = actor.request
      const deleted = await serverProjectService.deleteProject({
        ownerId: actor.userId,
        projectId,
        expectedRevision: requireRevision(restored),
      })
      expect(deleted).toEqual({ deletedId: projectId })
      expect(readProjectArtifactOverlay(actor.accountId, projectId)).toBeNull()
      expect(window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)).toBeNull()
      expect(await serverProjectService.getProject({ ownerId: actor.userId, projectId })).toBeNull()

      const [deletedRow] = await db
        .select({ deletedAt: schema.projects.deletedAt })
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
      expect(deletedRow?.deletedAt).not.toBeNull()

      await expect(
        serverProjectService.saveDiscoveryDraft({
          ownerId: actor.userId,
          projectId,
          discoveryDraft: updatedDraft,
          expectedRevision: requireRevision(restored) + 1,
          expectedWriteRevision: restored.discoveryWriteRevision,
        }),
      ).rejects.toThrow('Project not found.')
      expect(readProjectArtifactOverlay(actor.accountId, projectId)).toBeNull()
    })
  },
)
