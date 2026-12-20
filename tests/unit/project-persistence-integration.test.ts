// @vitest-environment node
/**
 * Real PostgreSQL integration tests for the P04 project management boundary.
 *
 * Uses isolated test-owned Better Auth users, signed session cookies, and
 * application accounts. Never reads, mutates, or deletes existing real user
 * data. Skipped automatically when the local database/auth secret is absent.
 */
import { Pool } from 'pg'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDatabase, createDatabaseBoundary, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  archiveProject,
  createDraftProject,
  deleteProject,
  getProject,
  listProjects,
  renameProject,
  restoreProject,
  transitionProjectWorkspace,
} from '@/server/project-lifecycle'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

function expectOk<T extends { ok: boolean }>(
  result: T,
): asserts result is Extract<T, { ok: true }> {
  if (!result.ok) {
    throw new Error(`Expected ok result, received ${JSON.stringify(result)}`)
  }
}

describe.runIf(HAS_INTEGRATION_ENV)('P04 project persistence (PostgreSQL)', () => {
  let actorA: ProjectIntegrationActor
  let actorB: ProjectIntegrationActor
  const actors: ProjectIntegrationActor[] = []

  beforeAll(async () => {
    actorA = await createProjectIntegrationActor('a')
    actorB = await createProjectIntegrationActor('b')
    actors.push(actorA, actorB)
  })

  afterAll(async () => {
    await cleanupProjectIntegrationActors(actors)
    await closeDatabase()
  })

  async function createOwnedProject(
    owner: ProjectIntegrationActor,
    label: string,
    overrides: { name?: string; description?: string } = {},
  ) {
    const projectId = makeIntegrationProjectId(label)
    const result = await createDraftProject(
      {
        projectId,
        name: overrides.name ?? 'Integration Project',
        description: overrides.description ?? 'Integration description',
        discoveryDraft: makeIntegrationDiscoveryDraft({ inferredName: label }),
      },
      owner.request,
    )
    expectOk(result)
    return result.project
  }

  it('rejects unauthenticated and tampered-cookie project operations', async () => {
    const anonymous = new Request('http://localhost:3000/api/project-test')
    const tampered = new Request('http://localhost:3000/api/project-test', {
      headers: { cookie: 'better-auth.session_token=tampered.invalid-signature' },
    })
    const projectId = makeIntegrationProjectId('auth')

    for (const request of [anonymous, tampered]) {
      expect(await listProjects(request)).toEqual({ ok: false, reason: 'session' })
      expect(await getProject({ projectId }, request)).toEqual({ ok: false, reason: 'session' })
      expect(
        await createDraftProject(
          {
            projectId,
            name: 'No session',
            description: 'Should fail',
            discoveryDraft: makeIntegrationDiscoveryDraft(),
          },
          request,
        ),
      ).toEqual({ ok: false, reason: 'session' })
      expect(
        await renameProject({ projectId, name: 'No session', expectedRevision: 0 }, request),
      ).toEqual({ ok: false, reason: 'session' })
      expect(await archiveProject({ projectId, expectedRevision: 0 }, request)).toEqual({
        ok: false,
        reason: 'session',
      })
      expect(await restoreProject({ projectId, expectedRevision: 0 }, request)).toEqual({
        ok: false,
        reason: 'session',
      })
      expect(await deleteProject({ projectId, expectedRevision: 0 }, request)).toEqual({
        ok: false,
        reason: 'session',
      })
      expect(
        await transitionProjectWorkspace(
          { projectId, transition: { type: 'discovery-completed' } },
          request,
        ),
      ).toEqual({ ok: false, reason: 'session' })
    }
  })

  it('creates a canonical project with server-derived account ownership and initial Discovery draft', async () => {
    const projectId = makeIntegrationProjectId('create')
    const discoveryDraft = makeIntegrationDiscoveryDraft({
      ideaText: 'Track climbing routes and training sessions',
      inferredName: 'Atlas Planner',
      analysisSummary: 'A climbing training planner.',
    })

    const created = await createDraftProject(
      {
        projectId,
        name: '  Atlas Planner  ',
        description: 'A climbing training planner.',
        discoveryDraft,
      },
      actorA.request,
    )
    expectOk(created)

    expect(created.project.id).toBe(projectId)
    expect(created.project.ownerId).toBe(actorA.accountId)
    expect(created.project.ownerId).not.toBe(actorA.userId)
    expect(created.project.name).toBe('Atlas Planner')
    expect(created.project.lifecycle).toBe('active')
    expect(created.project.planningStage).toBe('discovery')
    expect(created.project.isDraft).toBe(true)
    expect(created.project.revision).toBe(0)
    expect(created.project.archivedAt).toBeNull()
    expect(created.project.discoveryDraft).toEqual(discoveryDraft)
    expect(created.project.mainPreview.kind).toBe('brief')
    expect(Number.isNaN(Date.parse(created.project.createdAt))).toBe(false)
    expect(Number.isNaN(Date.parse(created.project.updatedAt))).toBe(false)

    // Independent fresh pool/boundary reads the persisted row, proving real
    // PostgreSQL persistence rather than an in-memory object reference.
    const independentPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 })
    try {
      const independentDb = createDatabaseBoundary(independentPool)
      const rows = await independentDb
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
      expect(rows).toHaveLength(1)
      expect(rows[0]?.ownerId).toBe(actorA.accountId)
      expect(rows[0]?.name).toBe('Atlas Planner')
      expect(rows[0]?.planningStage).toBe('discovery')
      expect(rows[0]?.discoveryDraft).toEqual(discoveryDraft)
    } finally {
      await independentPool.end()
    }

    // Repeated canonical reads return the persisted record.
    const fetched = await getProject({ projectId }, actorA.request)
    expectOk(fetched)
    expect(fetched.project).toEqual(created.project)

    const listed = await listProjects(actorA.request)
    expectOk(listed)
    expect(listed.projects.some((project) => project.id === projectId)).toBe(true)

    // A newly registered account receives an empty canonical library (no fixtures).
    const emptyLibrary = await listProjects(actorB.request)
    expectOk(emptyLibrary)
    expect(emptyLibrary.projects).toEqual([])
  })

  it('enforces cross-account isolation and rejects browser-supplied ownership', async () => {
    const project = await createOwnedProject(actorA, 'isolation', { name: 'Owned by A' })

    const listB = await listProjects(actorB.request)
    expectOk(listB)
    expect(listB.projects.some((item) => item.id === project.id)).toBe(false)

    expect(await getProject({ projectId: project.id }, actorB.request)).toEqual({
      ok: false,
      reason: 'not-found',
    })
    expect(
      await renameProject(
        { projectId: project.id, name: 'Hijacked', expectedRevision: project.revision },
        actorB.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })
    expect(
      await archiveProject(
        { projectId: project.id, expectedRevision: project.revision },
        actorB.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })
    expect(
      await restoreProject(
        { projectId: project.id, expectedRevision: project.revision },
        actorB.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })
    expect(
      await deleteProject(
        { projectId: project.id, expectedRevision: project.revision },
        actorB.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })
    expect(
      await transitionProjectWorkspace(
        { projectId: project.id, transition: { type: 'workspace-saved' } },
        actorB.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })

    // Account B cannot claim Account A's project id through creation.
    const claimAttempt = await createDraftProject(
      {
        projectId: project.id,
        name: 'Claimed',
        description: 'Should conflict',
        discoveryDraft: makeIntegrationDiscoveryDraft(),
      },
      actorB.request,
    )
    expect(claimAttempt).toEqual({ ok: false, reason: 'conflict' })

    // Unexpected ownership fields fail strict input validation (mass assignment).
    const massAssignment = await createDraftProject(
      {
        projectId: makeIntegrationProjectId('mass'),
        name: 'Mass assignment',
        description: 'Should fail',
        discoveryDraft: makeIntegrationDiscoveryDraft(),
        ownerId: actorA.accountId,
      },
      actorB.request,
    )
    expect(massAssignment).toEqual({ ok: false, reason: 'invalid' })

    const unchanged = await getProject({ projectId: project.id }, actorA.request)
    expectOk(unchanged)
    expect(unchanged.project.name).toBe('Owned by A')
    expect(unchanged.project.ownerId).toBe(actorA.accountId)
    expect(unchanged.project.lifecycle).toBe('active')
    expect(unchanged.project.revision).toBe(0)
  })

  it('persists rename with atomic revision checks and rejects archived renames', async () => {
    const project = await createOwnedProject(actorA, 'rename', { name: 'Original' })

    expect(
      await renameProject(
        { projectId: project.id, name: 'Stale name', expectedRevision: 5 },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })

    const renamed = await renameProject(
      { projectId: project.id, name: '  Renamed Project  ', expectedRevision: project.revision },
      actorA.request,
    )
    expectOk(renamed)
    expect(renamed.project.name).toBe('Renamed Project')
    expect(renamed.project.revision).toBe(project.revision + 1)
    expect(Date.parse(renamed.project.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse(project.updatedAt),
    )

    const [first, second] = await Promise.all([
      renameProject(
        {
          projectId: project.id,
          name: 'Concurrent One',
          expectedRevision: renamed.project.revision,
        },
        actorA.request,
      ),
      renameProject(
        {
          projectId: project.id,
          name: 'Concurrent Two',
          expectedRevision: renamed.project.revision,
        },
        actorA.request,
      ),
    ])
    const successes = [first, second].filter((result) => result.ok)
    const failures = [first, second].filter((result) => !result.ok)
    expect(successes).toHaveLength(1)
    expect(failures).toHaveLength(1)
    expect(failures[0]).toEqual({ ok: false, reason: 'stale' })

    const winner = successes[0]
    if (!winner) {
      throw new Error('Expected one concurrent rename to succeed')
    }
    expectOk(winner)
    const reread = await getProject({ projectId: project.id }, actorA.request)
    expectOk(reread)
    expect(reread.project.name).toBe(winner.project.name)
    expect(reread.project.revision).toBe(renamed.project.revision + 1)

    const archived = await archiveProject(
      { projectId: project.id, expectedRevision: reread.project.revision },
      actorA.request,
    )
    expectOk(archived)
    const renameArchived = await renameProject(
      {
        projectId: project.id,
        name: 'Archived rename',
        expectedRevision: archived.project.revision,
      },
      actorA.request,
    )
    expect(renameArchived).toEqual({ ok: false, reason: 'archived' })
  })

  it('persists archive and restore transitions with stale and invalid-transition protection', async () => {
    const project = await createOwnedProject(actorA, 'lifecycle', { name: 'Lifecycle' })

    expect(
      await archiveProject({ projectId: project.id, expectedRevision: 9 }, actorA.request),
    ).toEqual({ ok: false, reason: 'stale' })

    const archived = await archiveProject(
      { projectId: project.id, expectedRevision: project.revision },
      actorA.request,
    )
    expectOk(archived)
    expect(archived.project.lifecycle).toBe('archived')
    expect(archived.project.archivedAt).not.toBeNull()
    expect(archived.project.revision).toBe(project.revision + 1)

    expect(
      await archiveProject(
        { projectId: project.id, expectedRevision: archived.project.revision },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid-transition' })

    // Stale restore is rejected with the pre-archive revision.
    expect(
      await restoreProject(
        { projectId: project.id, expectedRevision: project.revision },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })

    const restored = await restoreProject(
      { projectId: project.id, expectedRevision: archived.project.revision },
      actorA.request,
    )
    expectOk(restored)
    expect(restored.project.lifecycle).toBe('active')
    expect(restored.project.archivedAt).toBeNull()
    expect(restored.project.revision).toBe(archived.project.revision + 1)

    expect(
      await restoreProject(
        { projectId: project.id, expectedRevision: restored.project.revision },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid-transition' })

    // Concurrent rename vs archive with the same revision: exactly one wins.
    const [renameResult, archiveResult] = await Promise.all([
      renameProject(
        { projectId: project.id, name: 'Race rename', expectedRevision: restored.project.revision },
        actorA.request,
      ),
      archiveProject(
        { projectId: project.id, expectedRevision: restored.project.revision },
        actorA.request,
      ),
    ])
    expect([renameResult.ok, archiveResult.ok].filter(Boolean)).toHaveLength(1)
    const final = await getProject({ projectId: project.id }, actorA.request)
    expectOk(final)
    expect(final.project.revision).toBe(restored.project.revision + 1)
    if (archiveResult.ok) {
      expect(final.project.lifecycle).toBe('archived')
      expect(final.project.name).toBe('Lifecycle')
    } else {
      expect(final.project.lifecycle).toBe('active')
      expect(final.project.name).toBe('Race rename')
    }
  })

  it('implements provisional reversible deletion that excludes access without purging', async () => {
    const project = await createOwnedProject(actorA, 'delete', { name: 'Disposable' })

    expect(
      await deleteProject({ projectId: project.id, expectedRevision: 3 }, actorA.request),
    ).toEqual({ ok: false, reason: 'stale' })

    const deleted = await deleteProject(
      { projectId: project.id, expectedRevision: project.revision },
      actorA.request,
    )
    expect(deleted).toEqual({ ok: true, deletedId: project.id })

    const db = getDatabase()
    const [row] = await db.select().from(schema.projects).where(eq(schema.projects.id, project.id))
    expect(row).toBeDefined()
    expect(row?.deletedAt).not.toBeNull()
    expect(row?.ownerId).toBe(actorA.accountId)

    expect(await getProject({ projectId: project.id }, actorA.request)).toEqual({
      ok: false,
      reason: 'not-found',
    })
    const list = await listProjects(actorA.request)
    expectOk(list)
    expect(list.projects.some((item) => item.id === project.id)).toBe(false)

    const nextRevision = project.revision + 1
    expect(
      await renameProject(
        { projectId: project.id, name: 'Zombie', expectedRevision: nextRevision },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })
    expect(
      await archiveProject(
        { projectId: project.id, expectedRevision: nextRevision },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })
    expect(
      await restoreProject(
        { projectId: project.id, expectedRevision: nextRevision },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })
    expect(
      await deleteProject(
        { projectId: project.id, expectedRevision: nextRevision },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })
    expect(
      await transitionProjectWorkspace(
        { projectId: project.id, transition: { type: 'workspace-saved' } },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'not-found' })

    // Deleted identity cannot be recreated or resurrected by a duplicate create.
    const recreate = await createDraftProject(
      {
        projectId: project.id,
        name: 'Disposable',
        description: 'Integration description',
        discoveryDraft: makeIntegrationDiscoveryDraft({ inferredName: 'delete' }),
      },
      actorA.request,
    )
    expect(recreate).toEqual({ ok: false, reason: 'conflict' })
    const [stillDeleted] = await db
      .select({ deletedAt: schema.projects.deletedAt })
      .from(schema.projects)
      .where(eq(schema.projects.id, project.id))
    expect(stillDeleted?.deletedAt).not.toBeNull()
  })

  it('makes project creation idempotent and safe under duplicate/concurrent requests', async () => {
    const projectId = makeIntegrationProjectId('duplicate')
    const payload = {
      projectId,
      name: 'Duplicate Test',
      description: 'Same payload',
      discoveryDraft: makeIntegrationDiscoveryDraft({ inferredName: 'Duplicate Test' }),
    }

    const first = await createDraftProject(payload, actorA.request)
    expectOk(first)
    const repeated = await createDraftProject(payload, actorA.request)
    expectOk(repeated)
    expect(repeated.project.id).toBe(first.project.id)
    expect(repeated.project.revision).toBe(first.project.revision)

    // A retry after a lost response may re-run analysis and refresh the draft's
    // client timestamp while carrying the same identity/payload.
    const retriedAfterReanalysis = await createDraftProject(
      {
        ...payload,
        discoveryDraft: {
          ...payload.discoveryDraft,
          updatedAt: new Date(Date.parse(payload.discoveryDraft.updatedAt) + 1000).toISOString(),
        },
      },
      actorA.request,
    )
    expectOk(retriedAfterReanalysis)
    expect(retriedAfterReanalysis.project.id).toBe(first.project.id)

    const db = getDatabase()
    const duplicateRows = await db
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
    expect(duplicateRows).toHaveLength(1)

    const conflicting = await createDraftProject(
      { ...payload, name: 'Different Payload' },
      actorA.request,
    )
    expect(conflicting).toEqual({ ok: false, reason: 'conflict' })
    const unchanged = await getProject({ projectId }, actorA.request)
    expectOk(unchanged)
    expect(unchanged.project.name).toBe('Duplicate Test')

    // Concurrent identical create: one insert, both succeed with the same id.
    const concurrentId = makeIntegrationProjectId('concurrent_same')
    const concurrentPayload = { ...payload, projectId: concurrentId }
    const [left, right] = await Promise.all([
      createDraftProject(concurrentPayload, actorA.request),
      createDraftProject(concurrentPayload, actorA.request),
    ])
    expect(left.ok).toBe(true)
    expect(right.ok).toBe(true)
    if (left.ok && right.ok) {
      expect(left.project.id).toBe(concurrentId)
      expect(right.project.id).toBe(concurrentId)
    }
    const concurrentRows = await db
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(eq(schema.projects.id, concurrentId))
    expect(concurrentRows).toHaveLength(1)

    // Concurrent conflicting payloads for the same id: exactly one wins.
    const conflictId = makeIntegrationProjectId('concurrent_conflict')
    const [conflictLeft, conflictRight] = await Promise.all([
      createDraftProject({ ...payload, projectId: conflictId, name: 'Left' }, actorA.request),
      createDraftProject({ ...payload, projectId: conflictId, name: 'Right' }, actorA.request),
    ])
    expect([conflictLeft.ok, conflictRight.ok].filter(Boolean)).toHaveLength(1)
    expect(
      [conflictLeft, conflictRight].filter((result) => !result.ok).map((result) => result.reason),
    ).toEqual(['conflict'])

    // Creation without a client id produces distinct canonical ids concurrently.
    const [generatedLeft, generatedRight] = await Promise.all([
      createDraftProject(
        { ...payload, projectId: undefined, name: 'Generated Left' },
        actorA.request,
      ),
      createDraftProject(
        { ...payload, projectId: undefined, name: 'Generated Right' },
        actorA.request,
      ),
    ])
    expectOk(generatedLeft)
    expectOk(generatedRight)
    expect(generatedLeft.project.id).not.toBe(generatedRight.project.id)
    expect(generatedLeft.project.id).toMatch(/^proj_/)
  })

  it('validates narrow workspace metadata transitions and planning locks atomically', async () => {
    const project = await createOwnedProject(actorA, 'transition', { name: 'Transition' })

    const discoveryDraft = await transitionProjectWorkspace(
      {
        projectId: project.id,
        transition: {
          type: 'discovery-draft',
          name: 'Transition Renamed',
          description: 'Updated discovery description',
        },
      },
      actorA.request,
    )
    expectOk(discoveryDraft)
    expect(discoveryDraft.project.name).toBe('Transition Renamed')
    expect(discoveryDraft.project.description).toBe('Updated discovery description')
    expect(discoveryDraft.project.planningStage).toBe('discovery')
    expect(discoveryDraft.project.revision).toBe(project.revision + 1)

    const discoveryCompleted = await transitionProjectWorkspace(
      { projectId: project.id, transition: { type: 'discovery-completed' } },
      actorA.request,
    )
    expectOk(discoveryCompleted)
    expect(discoveryCompleted.project.planningStage).toBe('tech-stack')
    expect(discoveryCompleted.project.isDraft).toBe(true)

    const techStackCompleted = await transitionProjectWorkspace(
      { projectId: project.id, transition: { type: 'tech-stack-completed' } },
      actorA.request,
    )
    expectOk(techStackCompleted)
    expect(techStackCompleted.project.planningStage).toBe('features')

    const saved = await transitionProjectWorkspace(
      {
        projectId: project.id,
        transition: {
          type: 'workspace-saved',
          expectedUpdatedAt: techStackCompleted.project.updatedAt,
        },
      },
      actorA.request,
    )
    expectOk(saved)
    expect(saved.project.revision).toBe(techStackCompleted.project.revision + 1)

    const staleSave = await transitionProjectWorkspace(
      {
        projectId: project.id,
        transition: {
          type: 'workspace-saved',
          expectedUpdatedAt: techStackCompleted.project.updatedAt,
        },
      },
      actorA.request,
    )
    expect(staleSave).toEqual({ ok: false, reason: 'stale' })

    const workspace = await transitionProjectWorkspace(
      {
        projectId: project.id,
        transition: { type: 'spec-handoff-committed', name: 'Transition Workspace' },
      },
      actorA.request,
    )
    expectOk(workspace)
    expect(workspace.project.planningStage).toBe('workspace')
    expect(workspace.project.name).toBe('Transition Workspace')
    expect(workspace.project.isDraft).toBe(true)

    // Initial-planning transitions are locked after the project reaches workspace.
    expect(
      await transitionProjectWorkspace(
        {
          projectId: project.id,
          transition: {
            type: 'discovery-draft',
            name: 'Too late',
            description: 'Too late',
          },
        },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'planning-locked' })
    expect(
      await transitionProjectWorkspace(
        {
          projectId: project.id,
          transition: { type: 'feature-canvas-saved', name: 'Too late' },
        },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'planning-locked' })

    // Unexpected transition fields are rejected by the strict schema.
    expect(
      await transitionProjectWorkspace(
        {
          projectId: project.id,
          transition: { type: 'workspace-saved', lifecycle: 'archived' },
        },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })

    // Archiving blocks workspace mutations atomically.
    const archived = await archiveProject(
      { projectId: project.id, expectedRevision: workspace.project.revision },
      actorA.request,
    )
    expectOk(archived)
    expect(
      await transitionProjectWorkspace(
        { projectId: project.id, transition: { type: 'workspace-saved' } },
        actorA.request,
      ),
    ).toEqual({ ok: false, reason: 'archived' })
  })

  it('enforces database constraints and owner foreign key integrity', async () => {
    const db = getDatabase()
    const baseId = makeIntegrationProjectId('constraint')
    const ownerId = actorA.accountId
    const missingOwner = globalThis.crypto.randomUUID()

    await expect(
      db.execute(
        sql`insert into projects (id, owner_id, name, planning_stage) values (${baseId}, ${ownerId}, 'Bad stage', 'bogus')`,
      ),
    ).rejects.toBeTruthy()
    await expect(
      db.execute(
        sql`insert into projects (id, owner_id, name, lifecycle) values (${baseId}, ${ownerId}, 'Bad lifecycle', 'deleted')`,
      ),
    ).rejects.toBeTruthy()
    await expect(
      db.execute(
        sql`insert into projects (id, owner_id, name, revision) values (${baseId}, ${ownerId}, 'Bad revision', -1)`,
      ),
    ).rejects.toBeTruthy()
    await expect(
      db.execute(
        sql`insert into projects (id, owner_id, name) values (${baseId}, ${ownerId}, '   ')`,
      ),
    ).rejects.toBeTruthy()
    await expect(
      db.execute(
        sql`insert into projects (id, owner_id, name, archived_at) values (${baseId}, ${ownerId}, 'Active with archived at', now())`,
      ),
    ).rejects.toBeTruthy()
    await expect(
      db.execute(
        sql`insert into projects (id, owner_id, name) values (${baseId}, ${missingOwner}, 'Missing owner')`,
      ),
    ).rejects.toBeTruthy()
  })
})
