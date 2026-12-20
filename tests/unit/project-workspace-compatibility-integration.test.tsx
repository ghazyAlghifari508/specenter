// @vitest-environment jsdom
/**
 * Service → authenticated server boundary → PostgreSQL → local artifact overlay
 * compatibility flow. Uses isolated test-owned accounts and cleans up only the
 * data it created.
 */
import { eq } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { serverProjectService } from '@/services/project-client'
import {
  TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
  readProjectArtifactOverlay,
} from '@/services/project-artifacts'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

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
    transitionProjectWorkspaceFn: ({ data }: { data: unknown }) =>
      lifecycle.transitionProjectWorkspace(data, activeRequest()),
  }
})

describe.runIf(HAS_INTEGRATION_ENV)(
  'P04 project workspace compatibility (service + PostgreSQL)',
  () => {
    let actor: ProjectIntegrationActor
    let otherActor: ProjectIntegrationActor
    const actors: ProjectIntegrationActor[] = []

    beforeAll(async () => {
      actor = await createProjectIntegrationActor('compat')
      otherActor = await createProjectIntegrationActor('compat_other')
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

    it('creates, opens, refreshes, renames, archives/restores, and deletes through the real boundary without losing deferred artifacts', async () => {
      bridge.request = actor.request
      const projectId = makeIntegrationProjectId('compat')

      const empty = await serverProjectService.listProjects({ ownerId: actor.userId })
      expect(empty).toEqual([])

      const discoveryDraft = makeIntegrationDiscoveryDraft({
        ideaText: 'Plan a community garden plot booking app',
        inferredName: 'Garden Plot',
        analysisSummary: 'Booking and scheduling scope.',
      })

      const created = await serverProjectService.createDraftProject({
        ownerId: actor.userId,
        projectId,
        name: 'Garden Plot',
        description: discoveryDraft.ideaText,
        discoveryDraft,
      })
      expect(created.id).toBe(projectId)
      expect(created.ownerId).toBe(actor.accountId)
      expect(created.planningStage).toBe('discovery')
      expect(created.discoveryDraft).toEqual(discoveryDraft)
      const createdRevision = requireRevision(created)

      // Opening a newly created canonical project works through the route service path.
      const opened = await serverProjectService.getProject({
        ownerId: actor.userId,
        projectId,
      })
      expect(opened?.id).toBe(projectId)
      expect(opened?.planningStage).toBe('discovery')
      expect(opened?.discoveryDraft?.ideaText).toBe(discoveryDraft.ideaText)

      // Saving deferred discovery state updates canonical metadata via a narrow
      // transition and stores the artifact in the account-scoped local overlay.
      const updatedDraft = makeIntegrationDiscoveryDraft({
        ideaText: 'Plan a community garden plot booking app with waitlists',
        inferredName: 'Garden Plot',
        analysisSummary: 'Booking, waitlists, and scheduling scope.',
      })
      const saved = await serverProjectService.saveDiscoveryDraft({
        ownerId: actor.userId,
        projectId,
        name: 'Garden Plot',
        description: updatedDraft.ideaText,
        discoveryDraft: updatedDraft,
        planningStage: 'discovery',
      })
      expect(saved.revision).toBe(createdRevision + 1)
      const savedRevision = requireRevision(saved)
      expect(saved.planningStage).toBe('discovery')
      expect(saved.discoveryDraft?.ideaText).toBe(updatedDraft.ideaText)
      expect(saved.mainPreview.documentLabel).toBe('Discovery Brief')
      expect(readProjectArtifactOverlay(actor.accountId, projectId)?.discoveryDraft?.ideaText).toBe(
        updatedDraft.ideaText,
      )

      // Refreshing the project representation preserves canonical metadata + overlay.
      const refreshed = await serverProjectService.getProject({
        ownerId: actor.userId,
        projectId,
      })
      expect(refreshed?.revision).toBe(savedRevision)
      expect(refreshed?.discoveryDraft?.ideaText).toBe(updatedDraft.ideaText)
      expect(refreshed?.mainPreview.documentLabel).toBe('Discovery Brief')

      // Rename persists canonically and preserves deferred workspace artifacts.
      const renamed = await serverProjectService.renameProject({
        ownerId: actor.userId,
        projectId,
        name: 'Garden Plot Pro',
        expectedRevision: savedRevision,
      })
      const renamedRevision = requireRevision(renamed)
      expect(renamed.name).toBe('Garden Plot Pro')
      expect(renamedRevision).toBe(savedRevision + 1)
      expect(renamed.discoveryDraft?.ideaText).toBe(updatedDraft.ideaText)
      expect(renamed.mainPreview.documentLabel).toBe('Discovery Brief')

      // Archive and restore preserve identity and deferred artifact state.
      const archived = await serverProjectService.archiveProject({
        ownerId: actor.userId,
        projectId,
        expectedRevision: renamedRevision,
      })
      const archivedRevision = requireRevision(archived)
      expect(archived.lifecycle).toBe('archived')
      expect(archived.discoveryDraft?.ideaText).toBe(updatedDraft.ideaText)
      expect(readProjectArtifactOverlay(actor.accountId, projectId)).not.toBeNull()

      const restored = await serverProjectService.restoreProject({
        ownerId: actor.userId,
        projectId,
        expectedRevision: archivedRevision,
      })
      const restoredRevision = requireRevision(restored)
      expect(restored.lifecycle).toBe('active')
      expect(restored.discoveryDraft?.ideaText).toBe(updatedDraft.ideaText)
      expect(restored.mainPreview.documentLabel).toBe('Discovery Brief')

      // Another authenticated account cannot see or open the project.
      bridge.request = otherActor.request
      const otherList = await serverProjectService.listProjects({ ownerId: otherActor.userId })
      expect(otherList).toEqual([])
      expect(
        await serverProjectService.getProject({ ownerId: otherActor.userId, projectId }),
      ).toBeNull()
      await expect(
        serverProjectService.renameProject({
          ownerId: otherActor.userId,
          projectId,
          name: 'Stolen',
          expectedRevision: restoredRevision,
        }),
      ).rejects.toThrow('Project not found.')

      // Back to the owner: deleting removes the overlay and keeps the row as
      // provisional soft-deleted state; stale calls cannot resurrect it.
      bridge.request = actor.request
      const deleted = await serverProjectService.deleteProject({
        ownerId: actor.userId,
        projectId,
        expectedRevision: restoredRevision,
      })
      expect(deleted).toEqual({ deletedId: projectId })
      expect(readProjectArtifactOverlay(actor.accountId, projectId)).toBeNull()
      expect(window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)).toBeNull()
      expect(await serverProjectService.getProject({ ownerId: actor.userId, projectId })).toBeNull()

      const db = getDatabase()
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
        }),
      ).rejects.toThrow('Draft project no longer exists.')
      expect(readProjectArtifactOverlay(actor.accountId, projectId)).toBeNull()
    })
  },
)
