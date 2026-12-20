import '@tanstack/react-start/server-only'
import { and, eq, isNull, ne, sql } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  buildCanonicalConfirmedDiscovery,
  validateDiscoveryDraftContent,
  validateDiscoveryForCompletion,
} from '@/features/discovery/domain/discovery-validation'
import {
  buildCanonicalFeatureHandoff,
  validateFeatureGenerationHandoff,
  validateTechStackDraftForSave,
  validateTechStackForCompletion,
} from '@/features/tech-stack/domain/stack-validation'
import { stableJson } from '@/lib/stable-json'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type {
  CompleteDiscoveryInput,
  CompleteTechStackInput,
  SaveDiscoveryDraftInput,
  SaveTechStackDraftInput,
} from '@/schemas/project'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  type FeatureGenerationHandoff,
  type ProjectTechStackDraft,
} from '@/schemas/tech-stack'
import {
  parseStoredConfirmedDiscovery,
  parseStoredFeatureGenerationHandoff,
  parseStoredTechStackDraft,
} from './records'
import type { ProjectMutationFailureReason, ProjectRow } from './store'

export type PlanningMutationResult =
  | { status: 'updated'; row: ProjectRow }
  | { status: 'unchanged'; row: ProjectRow }
  | { status: 'failed'; reason: ProjectMutationFailureReason }

function failed(reason: ProjectMutationFailureReason): PlanningMutationResult {
  return { status: 'failed', reason }
}

/** Shared transaction surface needed to lock the parent project row. */
type ProjectTransaction = Pick<SpecenterDatabase, 'select'>

async function lockOwnedProjectRow(
  tx: ProjectTransaction,
  ownerId: string,
  projectId: string,
): Promise<ProjectRow | null> {
  const [row] = await tx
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
    .for('update')
  return row ?? null
}

function lifecycleFailure(row: ProjectRow): ProjectMutationFailureReason | null {
  if (row.lifecycle === 'archived') {
    return 'archived'
  }
  return null
}

function planningLockFailure(row: ProjectRow): ProjectMutationFailureReason | null {
  if (row.planningStage === 'workspace') {
    return 'planning-locked'
  }
  return null
}

function writeRevisionFailure(
  row: ProjectRow,
  expectedRevision: number,
  expectedWriteRevision: number,
  currentWriteRevision: number,
): ProjectMutationFailureReason | null {
  if (row.revision !== expectedRevision || currentWriteRevision !== expectedWriteRevision) {
    return 'stale'
  }
  return null
}

const DISCOVERY_WRITE_INCREMENT = sql`${schema.projects.discoveryWriteRevision} + 1`
const TECH_STACK_WRITE_INCREMENT = sql`${schema.projects.techStackWriteRevision} + 1`
const REVISION_INCREMENT = sql`${schema.projects.revision} + 1`

export async function saveDiscoveryDraftRow(
  input: SaveDiscoveryDraftInput & { ownerId: string },
): Promise<PlanningMutationResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    const lifecycle = lifecycleFailure(row)
    if (lifecycle) return failed(lifecycle)
    const locked = planningLockFailure(row)
    if (locked) return failed(locked)
    const stale = writeRevisionFailure(
      row,
      input.expectedRevision,
      input.expectedWriteRevision,
      row.discoveryWriteRevision,
    )
    if (stale) return failed(stale)

    const validation = validateDiscoveryDraftContent(input.discoveryDraft)
    if (!validation.ok) return failed('invalid')

    const now = new Date()
    const nowIso = now.toISOString()
    const savedDraft = { ...input.discoveryDraft, updatedAt: nowIso }
    const nextName = input.name ?? row.name
    const nextDescription = input.description ?? row.description
    const metadataChanged = nextName !== row.name || nextDescription !== row.description

    const updated = await tx
      .update(schema.projects)
      .set({
        discoveryDraft: savedDraft,
        discoveryWriteRevision: DISCOVERY_WRITE_INCREMENT,
        updatedAt: now,
        ...(metadataChanged
          ? {
              name: nextName,
              description: nextDescription,
              revision: REVISION_INCREMENT,
            }
          : {}),
      })
      .where(
        and(
          eq(schema.projects.id, input.projectId),
          eq(schema.projects.ownerId, input.ownerId),
          isNull(schema.projects.deletedAt),
          eq(schema.projects.lifecycle, 'active'),
          ne(schema.projects.planningStage, 'workspace'),
          eq(schema.projects.revision, input.expectedRevision),
          eq(schema.projects.discoveryWriteRevision, input.expectedWriteRevision),
        ),
      )
      .returning()

    const nextRow = updated[0]
    if (!nextRow) return failed('stale')
    return { status: 'updated', row: nextRow }
  })
}

function handoffMatchesAcceptedStack(
  handoff: FeatureGenerationHandoff,
  projectId: string,
  confirmedDiscovery: ConfirmedDiscoveryContext,
  stackDraft: ProjectTechStackDraft,
  stackRevision: string,
): boolean {
  const discoveryRevision = computeDiscoveryRevision(confirmedDiscovery)
  return (
    handoff.projectId === projectId &&
    handoff.confirmedDiscovery.projectId === projectId &&
    handoff.discoveryRevision === discoveryRevision &&
    stackDraft.projectId === projectId &&
    stackDraft.discoveryRevision === discoveryRevision &&
    handoff.stackRevision === stackRevision &&
    stableJson(handoff.categories) === stableJson(stackDraft.categories) &&
    stableJson(handoff.selections) === stableJson(stackDraft.selections) &&
    stableJson(handoff.customTechnologies) === stableJson(stackDraft.customTechnologies)
  )
}

export async function completeDiscoveryRow(
  input: CompleteDiscoveryInput & { ownerId: string },
): Promise<PlanningMutationResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    const lifecycle = lifecycleFailure(row)
    if (lifecycle) return failed(lifecycle)
    const locked = planningLockFailure(row)
    if (locked) return failed(locked)
    const stale = writeRevisionFailure(
      row,
      input.expectedRevision,
      input.expectedWriteRevision,
      row.discoveryWriteRevision,
    )
    if (stale) return failed(stale)

    const completion = validateDiscoveryForCompletion(input.draft)
    if (!completion.ok) return failed('invalid')

    const now = new Date()
    const nowIso = now.toISOString()
    const savedDraft = { ...input.draft, viewMode: 'review' as const, updatedAt: nowIso }
    const confirmedDiscovery = buildCanonicalConfirmedDiscovery({
      projectId: row.id,
      projectName: row.name,
      draft: savedDraft,
      nowIso,
    })
    const discoveryRevision = computeDiscoveryRevision(confirmedDiscovery)

    const previousConfirmed = parseStoredConfirmedDiscovery(row)
    const previousRevision = previousConfirmed ? computeDiscoveryRevision(previousConfirmed) : null
    const existingStack = parseStoredTechStackDraft(row)
    const existingHandoff = parseStoredFeatureGenerationHandoff(row)
    const stackRevision = existingStack
      ? computeStackRevision({
          categories: existingStack.categories,
          selections: existingStack.selections,
          customTechnologies: existingStack.customTechnologies,
        })
      : null

    const identicalRequirements =
      previousRevision !== null && previousRevision === discoveryRevision
    const handoffConsistent =
      existingHandoff !== null &&
      existingStack !== null &&
      stackRevision !== null &&
      handoffMatchesAcceptedStack(
        existingHandoff,
        row.id,
        confirmedDiscovery,
        existingStack,
        stackRevision,
      )

    let nextHandoff: FeatureGenerationHandoff | null
    let nextStage: 'tech-stack' | 'features'
    let bumpTechStackWriteRevision = false

    if (identicalRequirements && handoffConsistent && row.planningStage === 'features') {
      const refreshedHandoff: FeatureGenerationHandoff = {
        ...existingHandoff,
        projectId: row.id,
        projectName: row.name,
        confirmedDiscovery,
      }
      bumpTechStackWriteRevision = stableJson(refreshedHandoff) !== stableJson(existingHandoff)
      nextHandoff = refreshedHandoff
      nextStage = 'features'
    } else {
      nextHandoff = null
      // Clearing an outdated or inconsistent handoff is a Tech Stack artifact write.
      bumpTechStackWriteRevision = existingHandoff !== null
      nextStage = 'tech-stack'
    }

    const metadataChanged = nextStage !== row.planningStage || row.isDraft !== true

    const updated = await tx
      .update(schema.projects)
      .set({
        discoveryDraft: savedDraft,
        confirmedDiscovery,
        discoveryWriteRevision: DISCOVERY_WRITE_INCREMENT,
        featureGenerationHandoff: nextHandoff,
        planningStage: nextStage,
        isDraft: true,
        updatedAt: now,
        ...(bumpTechStackWriteRevision
          ? { techStackWriteRevision: TECH_STACK_WRITE_INCREMENT }
          : {}),
        ...(metadataChanged ? { revision: REVISION_INCREMENT } : {}),
      })
      .where(
        and(
          eq(schema.projects.id, input.projectId),
          eq(schema.projects.ownerId, input.ownerId),
          isNull(schema.projects.deletedAt),
          eq(schema.projects.lifecycle, 'active'),
          ne(schema.projects.planningStage, 'workspace'),
          eq(schema.projects.revision, input.expectedRevision),
          eq(schema.projects.discoveryWriteRevision, input.expectedWriteRevision),
        ),
      )
      .returning()

    const nextRow = updated[0]
    if (!nextRow) return failed('stale')
    return { status: 'updated', row: nextRow }
  })
}

export async function saveTechStackDraftRow(
  input: SaveTechStackDraftInput & { ownerId: string },
): Promise<PlanningMutationResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    const lifecycle = lifecycleFailure(row)
    if (lifecycle) return failed(lifecycle)
    const locked = planningLockFailure(row)
    if (locked) return failed(locked)
    const stale = writeRevisionFailure(
      row,
      input.expectedRevision,
      input.expectedWriteRevision,
      row.techStackWriteRevision,
    )
    if (stale) return failed(stale)

    const confirmedDiscovery = parseStoredConfirmedDiscovery(row)
    if (!confirmedDiscovery) return failed('invalid-transition')

    const validation = validateTechStackDraftForSave({
      projectId: row.id,
      draft: input.techStackDraft,
      confirmedDiscovery,
    })
    if (!validation.ok) return failed(validation.reason)

    const existingHandoff = parseStoredFeatureGenerationHandoff(row)
    const now = new Date()
    const nowIso = now.toISOString()
    const savedDraft: ProjectTechStackDraft = { ...input.techStackDraft, updatedAt: nowIso }

    const handoffConsistent =
      existingHandoff !== null &&
      row.planningStage === 'features' &&
      (() => {
        const handoffCheckConfirmed = parseStoredConfirmedDiscovery(row)
        if (!handoffCheckConfirmed) return false
        return handoffMatchesAcceptedStack(
          existingHandoff,
          row.id,
          handoffCheckConfirmed,
          savedDraft,
          validation.stackRevision,
        )
      })()

    const nextHandoff = handoffConsistent ? existingHandoff : null
    const nextStage = nextHandoff !== null ? 'features' : 'tech-stack'
    const metadataChanged = nextStage !== row.planningStage

    const updated = await tx
      .update(schema.projects)
      .set({
        techStackDraft: savedDraft,
        featureGenerationHandoff: nextHandoff,
        techStackWriteRevision: TECH_STACK_WRITE_INCREMENT,
        planningStage: nextStage,
        updatedAt: now,
        ...(metadataChanged ? { revision: REVISION_INCREMENT } : {}),
      })
      .where(
        and(
          eq(schema.projects.id, input.projectId),
          eq(schema.projects.ownerId, input.ownerId),
          isNull(schema.projects.deletedAt),
          eq(schema.projects.lifecycle, 'active'),
          ne(schema.projects.planningStage, 'workspace'),
          eq(schema.projects.revision, input.expectedRevision),
          eq(schema.projects.techStackWriteRevision, input.expectedWriteRevision),
        ),
      )
      .returning()

    const nextRow = updated[0]
    if (!nextRow) return failed('stale')
    return { status: 'updated', row: nextRow }
  })
}

function handoffSemanticallyEqual(
  left: FeatureGenerationHandoff,
  right: FeatureGenerationHandoff,
): boolean {
  return (
    left.operationId === right.operationId &&
    left.projectId === right.projectId &&
    left.projectName === right.projectName &&
    left.discoveryRevision === right.discoveryRevision &&
    left.stackRevision === right.stackRevision &&
    left.status === right.status &&
    stableJson(left.confirmedDiscovery) === stableJson(right.confirmedDiscovery) &&
    stableJson(left.categories) === stableJson(right.categories) &&
    stableJson(left.selections) === stableJson(right.selections) &&
    stableJson(left.customTechnologies) === stableJson(right.customTechnologies) &&
    stableJson(left.seedNodes) === stableJson(right.seedNodes)
  )
}

export async function completeTechStackAndGenerateFeaturesRow(
  input: CompleteTechStackInput & { ownerId: string },
): Promise<PlanningMutationResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    const lifecycle = lifecycleFailure(row)
    if (lifecycle) return failed(lifecycle)
    const locked = planningLockFailure(row)
    if (locked) return failed(locked)

    const confirmedDiscovery = parseStoredConfirmedDiscovery(row)
    if (!confirmedDiscovery) return failed('invalid-transition')

    const existingStack = parseStoredTechStackDraft(row)
    const existingHandoff = parseStoredFeatureGenerationHandoff(row)
    const now = new Date()
    const nowIso = now.toISOString()

    // Validate the candidate stack/handoff independently so an identical
    // operation retry can be recognized even after the write revision advanced.
    const stackValidation = validateTechStackForCompletion({
      projectId: row.id,
      draft: input.techStackDraft,
      confirmedDiscovery,
    })
    if (!stackValidation.ok) return failed(stackValidation.reason)
    const savedDraft: ProjectTechStackDraft = {
      ...input.techStackDraft,
      compatibility: stackValidation.compatibility,
      updatedAt: nowIso,
    }
    const handoffValidation = validateFeatureGenerationHandoff({
      handoff: input.featureGenerationHandoff,
      projectId: row.id,
      projectName: row.name,
      confirmedDiscovery,
      draft: savedDraft,
      stackRevision: stackValidation.stackRevision,
    })
    if (!handoffValidation.ok) return failed(handoffValidation.reason)

    const canonicalHandoff = buildCanonicalFeatureHandoff({
      operationId: input.featureGenerationHandoff.operationId,
      projectId: row.id,
      projectName: row.name,
      confirmedDiscovery,
      draft: savedDraft,
      stackRevision: stackValidation.stackRevision,
      seedNodes: input.featureGenerationHandoff.seedNodes,
      generatedAt: nowIso,
    })

    if (
      existingHandoff &&
      existingHandoff.operationId === input.featureGenerationHandoff.operationId
    ) {
      const acceptedStackMatches =
        existingStack !== null &&
        existingStack.projectId === row.id &&
        existingStack.discoveryRevision === computeDiscoveryRevision(confirmedDiscovery) &&
        stableJson(existingStack.categories) === stableJson(savedDraft.categories) &&
        stableJson(existingStack.selections) === stableJson(savedDraft.selections) &&
        stableJson(existingStack.customTechnologies) === stableJson(savedDraft.customTechnologies)
      if (
        row.planningStage === 'features' &&
        acceptedStackMatches &&
        handoffSemanticallyEqual(existingHandoff, canonicalHandoff)
      ) {
        return { status: 'unchanged', row }
      }
      return failed('conflict')
    }

    const stale = writeRevisionFailure(
      row,
      input.expectedRevision,
      input.expectedWriteRevision,
      row.techStackWriteRevision,
    )
    if (stale) return failed(stale)

    if (row.planningStage !== 'tech-stack' && row.planningStage !== 'features') {
      return failed('invalid-transition')
    }

    const metadataChanged = row.planningStage !== 'features' || row.isDraft !== true

    const updated = await tx
      .update(schema.projects)
      .set({
        techStackDraft: savedDraft,
        featureGenerationHandoff: canonicalHandoff,
        techStackWriteRevision: TECH_STACK_WRITE_INCREMENT,
        planningStage: 'features',
        isDraft: true,
        updatedAt: now,
        ...(metadataChanged ? { revision: REVISION_INCREMENT } : {}),
      })
      .where(
        and(
          eq(schema.projects.id, input.projectId),
          eq(schema.projects.ownerId, input.ownerId),
          isNull(schema.projects.deletedAt),
          eq(schema.projects.lifecycle, 'active'),
          ne(schema.projects.planningStage, 'workspace'),
          eq(schema.projects.revision, input.expectedRevision),
          eq(schema.projects.techStackWriteRevision, input.expectedWriteRevision),
        ),
      )
      .returning()

    const nextRow = updated[0]
    if (!nextRow) return failed('stale')
    return { status: 'updated', row: nextRow }
  })
}
