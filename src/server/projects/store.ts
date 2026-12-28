import '@tanstack/react-start/server-only'
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { stableJson } from '@/lib/stable-json'
import type { DiscoveryDraft } from '@/schemas/discovery'
import type { ProjectPlatform, ProjectWorkspaceTransition } from '@/schemas/project'
import {
  PROJECT_COUNTING_POLICY,
  assertProjectCreationWithinLimit,
  lockAccountBillingScope,
} from '@/server/billing/entitlements'

export type ProjectRow = typeof schema.projects.$inferSelect

export interface CreateProjectRowInput {
  projectId: string
  ownerId: string
  name: string
  description: string
  platform: ProjectPlatform
  discoveryDraft: DiscoveryDraft
}

export type CreateProjectRowResult =
  | { status: 'created'; row: ProjectRow }
  | { status: 'existing'; row: ProjectRow }
  | { status: 'conflict' }

export type ProjectMutationFailureReason =
  | 'not-found'
  | 'archived'
  | 'stale'
  | 'invalid-transition'
  | 'planning-locked'
  | 'invalid'
  | 'conflict'

export type ProjectMutationResult =
  | { status: 'updated'; row: ProjectRow }
  | { status: 'failed'; reason: ProjectMutationFailureReason }

function withoutDraftTimestamp(draft: DiscoveryDraft | null): Record<string, unknown> | null {
  if (!draft) return null
  const { updatedAt: _updatedAt, ...rest } = draft
  return rest
}

function matchesIdempotentCreation(row: ProjectRow, input: CreateProjectRowInput): boolean {
  return (
    row.name === input.name &&
    row.description === input.description &&
    row.platform === input.platform &&
    row.lifecycle === 'active' &&
    row.planningStage === 'discovery' &&
    row.isDraft === true &&
    row.archivedAt === null &&
    stableJson(withoutDraftTimestamp(row.discoveryDraft)) ===
      stableJson(withoutDraftTimestamp(input.discoveryDraft))
  )
}

/**
 * Inserts a canonical draft project with its initial Discovery draft in one
 * atomic transaction. A caller-supplied project id is idempotent only for the
 * same owner and identical creation payload; any other collision is a conflict
 * and never overwrites, resurrects, or reveals the existing row.
 *
 * The account-scoped advisory lock serializes counting and insertion, so
 * concurrent creations can never exceed the effective plan's project limit.
 * An idempotent retry of an already committed creation returns the existing
 * row without consuming another slot.
 */
export async function createProjectRow(
  input: CreateProjectRowInput,
): Promise<CreateProjectRowResult> {
  const db = getDatabase()
  const now = new Date()

  return db.transaction(async (tx) => {
    await lockAccountBillingScope(tx, input.ownerId)

    const [existing] = await tx
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, input.projectId))
      .limit(1)
    if (existing) {
      if (existing.ownerId !== input.ownerId || existing.deletedAt !== null) {
        return { status: 'conflict' }
      }
      if (!matchesIdempotentCreation(existing, input)) {
        return { status: 'conflict' }
      }
      return { status: 'existing', row: existing }
    }

    await assertProjectCreationWithinLimit(tx, input.ownerId, now)

    const inserted = await tx
      .insert(schema.projects)
      .values({
        id: input.projectId,
        ownerId: input.ownerId,
        name: input.name,
        description: input.description,
        platform: input.platform,
        lifecycle: 'active',
        planningStage: 'discovery',
        isDraft: true,
        discoveryDraft: input.discoveryDraft,
        revision: 0,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
        deletedAt: null,
      })
      .onConflictDoNothing({ target: schema.projects.id })
      .returning()

    const created = inserted[0]
    if (created) {
      return { status: 'created', row: created }
    }

    const [raced] = await tx
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, input.projectId))
      .limit(1)

    if (!raced) {
      throw new Error('Project creation conflict could not be resolved')
    }
    if (raced.ownerId !== input.ownerId || raced.deletedAt !== null) {
      return { status: 'conflict' }
    }
    if (!matchesIdempotentCreation(raced, input)) {
      return { status: 'conflict' }
    }
    return { status: 'existing', row: raced }
  })
}

/** Non-deleted projects owned by the account, active and archived. */
export async function listProjectRows(ownerId: string): Promise<ProjectRow[]> {
  const db = getDatabase()
  return db
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.ownerId, ownerId), isNull(schema.projects.deletedAt)))
    .orderBy(desc(schema.projects.updatedAt), asc(schema.projects.id))
}

/**
 * Owner-scoped project lookup used by every read and mutation fallback.
 * Another account's project and a deleted project are indistinguishable.
 */
export async function findProjectRow(
  ownerId: string,
  projectId: string,
): Promise<ProjectRow | null> {
  const db = getDatabase()
  const [row] = await db
    .select()
    .from(schema.projects)
    .where(
      and(
        eq(schema.projects.id, projectId),
        eq(schema.projects.ownerId, ownerId),
        isNull(schema.projects.deletedAt),
      ),
    )
    .limit(1)
  return row ?? null
}

const REVISION_INCREMENT = sql`revision + 1`

export async function renameProjectRow(input: {
  ownerId: string
  projectId: string
  name: string
  expectedRevision: number
}): Promise<ProjectMutationResult> {
  const db = getDatabase()
  const updated = await db
    .update(schema.projects)
    .set({
      name: input.name,
      revision: REVISION_INCREMENT,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.projects.id, input.projectId),
        eq(schema.projects.ownerId, input.ownerId),
        isNull(schema.projects.deletedAt),
        eq(schema.projects.lifecycle, 'active'),
        eq(schema.projects.revision, input.expectedRevision),
      ),
    )
    .returning()

  const row = updated[0]
  if (row) {
    return { status: 'updated', row }
  }

  const current = await findProjectRow(input.ownerId, input.projectId)
  if (!current) {
    return { status: 'failed', reason: 'not-found' }
  }
  if (current.lifecycle === 'archived') {
    return { status: 'failed', reason: 'archived' }
  }
  return { status: 'failed', reason: 'stale' }
}

export async function archiveProjectRow(input: {
  ownerId: string
  projectId: string
  expectedRevision: number
}): Promise<ProjectMutationResult> {
  const db = getDatabase()
  const now = new Date()
  const updated = await db
    .update(schema.projects)
    .set({
      lifecycle: 'archived',
      archivedAt: now,
      revision: REVISION_INCREMENT,
      updatedAt: now,
    })
    .where(
      and(
        eq(schema.projects.id, input.projectId),
        eq(schema.projects.ownerId, input.ownerId),
        isNull(schema.projects.deletedAt),
        eq(schema.projects.lifecycle, 'active'),
        eq(schema.projects.revision, input.expectedRevision),
      ),
    )
    .returning()

  const row = updated[0]
  if (row) {
    return { status: 'updated', row }
  }

  const current = await findProjectRow(input.ownerId, input.projectId)
  if (!current) {
    return { status: 'failed', reason: 'not-found' }
  }
  if (current.lifecycle === 'archived') {
    return { status: 'failed', reason: 'invalid-transition' }
  }
  return { status: 'failed', reason: 'stale' }
}

export async function restoreProjectRow(input: {
  ownerId: string
  projectId: string
  expectedRevision: number
}): Promise<ProjectMutationResult> {
  const db = getDatabase()
  return db.transaction(async (tx) => {
    await lockAccountBillingScope(tx, input.ownerId)
    // Restoring only increases counted usage when archived projects are not
    // already counted by the active policy.
    if (!PROJECT_COUNTING_POLICY.countsArchivedProjects) {
      await assertProjectCreationWithinLimit(tx, input.ownerId)
    }

    const updated = await tx
      .update(schema.projects)
      .set({
        lifecycle: 'active',
        archivedAt: null,
        revision: REVISION_INCREMENT,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.projects.id, input.projectId),
          eq(schema.projects.ownerId, input.ownerId),
          isNull(schema.projects.deletedAt),
          eq(schema.projects.lifecycle, 'archived'),
          eq(schema.projects.revision, input.expectedRevision),
        ),
      )
      .returning()

    const row = updated[0]
    if (row) {
      return { status: 'updated', row }
    }

    const current = await findProjectRow(input.ownerId, input.projectId)
    if (!current) {
      return { status: 'failed', reason: 'not-found' }
    }
    if (current.lifecycle !== 'archived') {
      return { status: 'failed', reason: 'invalid-transition' }
    }
    return { status: 'failed', reason: 'stale' }
  })
}

/**
 * Provisional reversible deletion (UD04 unresolved): records `deleted_at` and
 * advances metadata revision without purging project rows or future artifacts.
 */
export async function deleteProjectRow(input: {
  ownerId: string
  projectId: string
  expectedRevision: number
}): Promise<ProjectMutationResult> {
  const db = getDatabase()
  const now = new Date()
  const updated = await db
    .update(schema.projects)
    .set({
      deletedAt: now,
      revision: REVISION_INCREMENT,
      updatedAt: now,
    })
    .where(
      and(
        eq(schema.projects.id, input.projectId),
        eq(schema.projects.ownerId, input.ownerId),
        isNull(schema.projects.deletedAt),
        eq(schema.projects.revision, input.expectedRevision),
      ),
    )
    .returning()

  const row = updated[0]
  if (row) {
    return { status: 'updated', row }
  }

  const current = await findProjectRow(input.ownerId, input.projectId)
  if (!current) {
    return { status: 'failed', reason: 'not-found' }
  }
  return { status: 'failed', reason: 'stale' }
}

/**
 * Applies one narrowly typed transitional metadata transition atomically.
 *
 * Lifecycle and planning-lock predicates are enforced in the SQL WHERE clause;
 * no generic patch path exists. Artifact evidence remains browser-local and is
 * validated by the prototype workspace until P05–P10 migrate it.
 */
export async function applyWorkspaceTransitionRow(input: {
  ownerId: string
  projectId: string
  transition: ProjectWorkspaceTransition
}): Promise<ProjectMutationResult> {
  const db = getDatabase()
  const now = new Date()
  const { transition } = input

  const conditions = [
    eq(schema.projects.id, input.projectId),
    eq(schema.projects.ownerId, input.ownerId),
    isNull(schema.projects.deletedAt),
    eq(schema.projects.lifecycle, 'active'),
  ]

  let snapshotRevision: number | null = null
  if (transition.type !== 'workspace-saved') {
    const current = await findProjectRow(input.ownerId, input.projectId)
    if (!current) return { status: 'failed', reason: 'not-found' }
    if (current.lifecycle === 'archived') return { status: 'failed', reason: 'archived' }
    if (transition.type !== 'prd-workspace-saved') {
      return {
        status: 'failed',
        reason: current.planningStage === 'workspace' ? 'planning-locked' : 'invalid-transition',
      }
    }
    if (current.planningStage !== 'workspace') {
      return { status: 'failed', reason: 'invalid-transition' }
    }
    snapshotRevision = current.revision
    conditions.push(eq(schema.projects.revision, current.revision))
    conditions.push(eq(schema.projects.planningStage, current.planningStage))
  }

  let expectedUpdatedAtDate: Date | null = null
  if (transition.type === 'workspace-saved' && transition.expectedUpdatedAt) {
    expectedUpdatedAtDate = new Date(transition.expectedUpdatedAt)
    if (Number.isNaN(expectedUpdatedAtDate.getTime())) {
      return { status: 'failed', reason: 'invalid-transition' }
    }
    conditions.push(eq(schema.projects.updatedAt, expectedUpdatedAtDate))
  }

  const updated = await db
    .update(schema.projects)
    .set({ revision: sql`revision + 1`, updatedAt: now })
    .where(and(...conditions))
    .returning()

  const row = updated[0]
  if (row) {
    return { status: 'updated', row }
  }

  const current = await findProjectRow(input.ownerId, input.projectId)
  if (!current) {
    return { status: 'failed', reason: 'not-found' }
  }
  if (current.lifecycle === 'archived') {
    return { status: 'failed', reason: 'archived' }
  }
  if (expectedUpdatedAtDate) {
    return { status: 'failed', reason: 'stale' }
  }
  if (snapshotRevision !== null && current.revision !== snapshotRevision) {
    return { status: 'failed', reason: 'stale' }
  }
  return { status: 'failed', reason: 'invalid-transition' }
}
