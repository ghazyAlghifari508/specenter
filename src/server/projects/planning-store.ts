import '@tanstack/react-start/server-only'
import { and, eq, isNull, ne, sql } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  buildCanonicalConfirmedDiscovery,
  validateDiscoveryDraftContent,
  validateDiscoveryForCompletion,
} from '@/features/discovery/domain/discovery-validation'
import { resolveLegacyProjectPlatform } from '@/features/projects/domain/project-platform'
import {
  buildCanonicalFeatureHandoff,
  validateFeatureGenerationHandoff,
  validateTechStackDraftForSave,
  validateTechStackForCompletion,
} from '@/features/tech-stack/domain/stack-validation'
import {
  AiOperationResultPayloadSchema,
  FeatureGenerationExecutableInputSchema,
} from '@/schemas/ai'
import { getDiscoveryPresentationContent, getDiscoverySourceContent } from '@/schemas/discovery'
import {
  buildInitialCanvasStateFromHandoff,
  rebuildFeatureCanvas,
} from '@/features/feature-canvas/domain/hierarchy-selectors'
import { toProjectRecord } from './records'
import { stableJson } from '@/lib/stable-json'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type {
  CompleteDiscoveryInput,
  CompleteTechStackInput,
  SaveDiscoveryDraftInput,
  SaveTechStackDraftInput,
  ProjectPlatform,
} from '@/schemas/project'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  type ProjectTechStackDraft,
  type FeatureGenerationHandoff,
} from '@/schemas/tech-stack'
import {
  parseStoredConfirmedDiscovery,
  parseStoredDiscoveryDraft,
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

function resolveRowProjectPlatform(row: ProjectRow): ProjectPlatform {
  if (row.platform === 'web' || row.platform === 'mobile') {
    return row.platform
  }
  return resolveLegacyProjectPlatform({
    name: row.name,
    description: row.description,
    confirmedDiscovery: parseStoredConfirmedDiscovery(row),
    discoveryDraft: parseStoredDiscoveryDraft(row),
    techStackDraft: parseStoredTechStackDraft(row),
  })
}

/** Shared transaction surface needed to lock the parent project row. */
type ProjectTransaction = Pick<SpecenterDatabase, 'select'>

export async function lockOwnedProjectRow(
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

    const validation = validateDiscoveryDraftContent(
      input.discoveryDraft,
      resolveRowProjectPlatform(row),
    )
    if (!validation.ok) return failed('invalid')

    const now = new Date()
    const nowIso = now.toISOString()
    const savedDraft = { ...input.discoveryDraft, updatedAt: nowIso }
    const nextName = input.name ?? row.name
    const nextDescription = input.description ?? row.description
    const metadataChanged = nextName !== row.name || nextDescription !== row.description
    const storedDraft = parseStoredDiscoveryDraft(row)
    const sourceChanged =
      storedDraft === null ||
      stableJson(getDiscoverySourceContent(storedDraft)) !==
        stableJson(getDiscoverySourceContent(input.discoveryDraft))
    const presentationChanged =
      storedDraft === null ||
      stableJson(getDiscoveryPresentationContent(storedDraft)) !==
        stableJson(getDiscoveryPresentationContent(input.discoveryDraft))

    // Navigation, view mode and operation metadata persist without advancing
    // the source revision, so they never invalidate an in-flight AI operation.
    if (!sourceChanged && !metadataChanged && !presentationChanged) {
      return { status: 'unchanged', row }
    }

    const updated = await tx
      .update(schema.projects)
      .set({
        discoveryDraft: savedDraft,
        ...(sourceChanged ? { discoveryWriteRevision: DISCOVERY_WRITE_INCREMENT } : {}),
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

    const platform = resolveRowProjectPlatform(row)
    const completion = validateDiscoveryForCompletion(input.draft, platform)
    if (!completion.ok) return failed('invalid')

    const now = new Date()
    const nowIso = now.toISOString()
    const savedDraft = { ...input.draft, viewMode: 'review' as const, updatedAt: nowIso }
    const confirmedDiscovery = buildCanonicalConfirmedDiscovery({
      projectId: row.id,
      projectName: row.name,
      draft: savedDraft,
      platform,
      nowIso,
    })
    const discoveryRevision = computeDiscoveryRevision(confirmedDiscovery)

    const previousConfirmed = parseStoredConfirmedDiscovery(row)
    const previousRevision = previousConfirmed ? computeDiscoveryRevision(previousConfirmed) : null
    const existingStack = parseStoredTechStackDraft(row)
    const existingHandoff = parseStoredFeatureGenerationHandoff(row)
    const stackRevision = existingStack
      ? computeStackRevision({
          architectureMode: existingStack.architectureMode,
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
    const operationId = input.featureGenerationHandoff.operationId
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(operationId)) {
      return failed('invalid')
    }
    if (!existingStack) return failed('invalid')
    const candidate = validateFeatureGenerationHandoff({
      handoff: input.featureGenerationHandoff,
      projectId: row.id,
      projectName: row.name,
      confirmedDiscovery,
      draft: existingStack,
      stackRevision: computeStackRevision(existingStack),
    })
    if (!candidate.ok) return failed(candidate.reason)
    const operations = schema.executionOperations
    const [operation] = await tx
      .select()
      .from(operations)
      .where(
        and(
          eq(operations.id, operationId),
          eq(operations.accountId, input.ownerId),
          eq(operations.projectId, row.id),
          eq(operations.operationType, 'tech-stack.generate-features'),
          eq(operations.executionMode, 'worker'),
          eq(operations.status, 'succeeded'),
        ),
      )
      .for('share')
    if (!operation) return failed('invalid')
    const stored = AiOperationResultPayloadSchema.safeParse(operation.result)
    if (
      !stored.success ||
      stored.data.operationType !== 'tech-stack.generate-features' ||
      stored.data.result.operationId !== operationId
    )
      return failed('invalid')
    if (
      existingHandoff?.operationId === operationId &&
      row.featureCanvasState &&
      row.planningStage === 'features'
    ) {
      if (
        stableJson(stored.data.result.seedNodes) !==
        stableJson(input.featureGenerationHandoff.seedNodes)
      )
        return failed('conflict')
      return { status: 'unchanged', row }
    }
    // A `features` project may legitimately accept a regenerated hierarchy over
    // its existing canvas. The captured canvas write revision below fences that
    // replacement so a stale generation can never overwrite newer Scope work.
    const existingCanvas = row.planningStage === 'features' ? row.featureCanvasState : null
    const replacingCanvas = existingCanvas !== null
    if (row.planningStage !== 'tech-stack' && !replacingCanvas) return failed('invalid-transition')
    const source = FeatureGenerationExecutableInputSchema.safeParse(operation.executableInput)
    if (
      !source.success ||
      source.data.projectId !== row.id ||
      source.data.expectedDiscoveryRevision !== computeDiscoveryRevision(confirmedDiscovery) ||
      source.data.expectedDiscoveryWriteRevision !== row.discoveryWriteRevision ||
      source.data.expectedStackWriteRevision !== row.techStackWriteRevision ||
      source.data.expectedProjectRevision !== row.revision ||
      source.data.expectedCanvasWriteRevision !==
        (existingCanvas ? (existingCanvas.writeRevision ?? 0) : undefined) ||
      source.data.expectedStackRevision !== computeStackRevision(existingStack)
    ) {
      return failed('stale')
    }

    const stackValidation = validateTechStackForCompletion({
      projectId: row.id,
      draft: existingStack,
      confirmedDiscovery,
    })
    if (!stackValidation.ok) return failed(stackValidation.reason)
    const savedDraft: ProjectTechStackDraft = {
      ...existingStack,
      compatibility: stackValidation.compatibility,
      updatedAt: nowIso,
    }
    const handoffValidation = validateFeatureGenerationHandoff({
      handoff: stored.data.result,
      projectId: row.id,
      projectName: row.name,
      confirmedDiscovery,
      draft: savedDraft,
      stackRevision: stackValidation.stackRevision,
    })
    if (!handoffValidation.ok) return failed(handoffValidation.reason)

    const canonicalHandoff = buildCanonicalFeatureHandoff({
      operationId,
      projectId: row.id,
      projectName: row.name,
      confirmedDiscovery,
      draft: savedDraft,
      stackRevision: stackValidation.stackRevision,
      seedNodes: stored.data.result.seedNodes,
      generatedAt: stored.data.result.generatedAt,
    })

    const stale = writeRevisionFailure(
      row,
      input.expectedRevision,
      input.expectedWriteRevision,
      row.techStackWriteRevision,
    )
    if (stale) return failed(stale)

    const featureCanvasState = buildInitialCanvasStateFromHandoff({
      ...toProjectRecord(row),
      featureGenerationHandoff: canonicalHandoff,
    })
    if (!featureCanvasState) return failed('invalid')
    const nextCanvas =
      replacingCanvas && existingCanvas
        ? rebuildFeatureCanvas(featureCanvasState, existingCanvas)
        : featureCanvasState
    if (!nextCanvas.nodes.some(({ kind }) => kind === 'module')) return failed('invalid')
    const updated = await tx
      .update(schema.projects)
      .set({
        techStackDraft: savedDraft,
        featureGenerationHandoff: canonicalHandoff,
        featureCanvasState: {
          ...nextCanvas,
          layoutRevision: (row.featureCanvasState?.layoutRevision ?? 0) + 1,
          writeRevision: (row.featureCanvasState?.writeRevision ?? 0) + 1,
        },
        techStackWriteRevision: TECH_STACK_WRITE_INCREMENT,
        planningStage: 'features',
        isDraft: true,
        updatedAt: now,
        revision: REVISION_INCREMENT,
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
