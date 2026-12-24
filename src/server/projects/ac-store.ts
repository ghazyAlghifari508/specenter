import '@tanstack/react-start/server-only'
import { and, asc, eq, sql } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  computeRequirementDigests,
  extractTocHeadings,
} from '@/features/prd/domain/document-identity'
import {
  computeAcRevision,
  createAcWorkspaceFromGeneration,
  validateAcceptanceCriterion,
} from '@/features/ac/domain/criteria'
import { validateAcBlockBounds } from '@/features/ac/domain/generation/model-criteria'
import { AcceptanceCriteriaGenerationResultSchema } from '@/schemas/prd'
import type { AcGeneratedDocument, AcWorkspaceState, AcceptanceCriterion } from '@/schemas/ac'
import { AcceptanceCriterionSchema } from '@/schemas/ac'
import { AcGenerationExecutableInputSchema, AiOperationResultPayloadSchema } from '@/schemas/ai'
import type {
  ApplyAcProposalInput,
  CreateAcVersionInput,
  RestoreAcVersionInput,
  SaveAcDocumentInput,
} from '@/schemas/workspace'
import { createServerLogger } from '@/server/logger'
import { lockOwnedProjectRow } from './planning-store'
import { deriveAcceptancePreview, toAcVersion } from './workspace-records'
import type { ProjectMutationFailureReason, ProjectRow } from './store'

const log = createServerLogger({ name: 'ac-store' })

type Transaction = Parameters<Parameters<SpecenterDatabase['transaction']>[0]>[0]

export type AcStoreResult =
  | { status: 'updated'; row: ProjectRow }
  | { status: 'unchanged'; row: ProjectRow }
  | { status: 'failed'; reason: ProjectMutationFailureReason; detail?: string }

function failed(reason: ProjectMutationFailureReason, detail?: string): AcStoreResult {
  return { status: 'failed', reason, ...(detail ? { detail } : {}) }
}

async function lockAcDocument(tx: Transaction, projectId: string) {
  const [row] = await tx
    .select()
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, projectId))
    .limit(1)
    .for('update')
  return row ?? null
}

async function lockSpecDocument(tx: Transaction, projectId: string) {
  const [row] = await tx
    .select()
    .from(schema.prdDocuments)
    .where(eq(schema.prdDocuments.projectId, projectId))
    .limit(1)
    .for('update')
  return row ?? null
}

async function latestAcVersion(tx: Transaction, acDocumentId: string) {
  const [row] = await tx
    .select()
    .from(schema.acVersions)
    .where(eq(schema.acVersions.acDocumentId, acDocumentId))
    .orderBy(sql`${schema.acVersions.sequence} desc`)
    .limit(1)
  return row ?? null
}

async function nextAcVersionSequence(tx: Transaction, acDocumentId: string): Promise<number> {
  const [row] = await tx
    .select({ max: sql<number>`coalesce(max(${schema.acVersions.sequence}), 0)::int` })
    .from(schema.acVersions)
    .where(eq(schema.acVersions.acDocumentId, acDocumentId))
  return (row?.max ?? 0) + 1
}

async function touchProject(tx: Transaction, projectId: string): Promise<ProjectRow | null> {
  const [row] = await tx
    .update(schema.projects)
    .set({ revision: sql`${schema.projects.revision} + 1`, updatedAt: new Date() })
    .where(eq(schema.projects.id, projectId))
    .returning()
  return row ?? null
}

function displaySequence(value: string): number {
  const match = /^AC-(\d+)$/.exec(value.trim().toUpperCase())
  return match ? Number(match[1]) : 0
}

function nextFreeDisplayId(used: ReadonlySet<string>, start: number): { id: string; next: number } {
  let counter = Math.max(start, 1)
  while (used.has(`AC-${String(counter).padStart(3, '0')}`)) counter += 1
  return { id: `AC-${String(counter).padStart(3, '0')}`, next: counter + 1 }
}

interface CriteriaValidationInput {
  projectId: string
  criteria: readonly AcceptanceCriterion[]
  persisted: readonly AcceptanceCriterion[]
  validFeatureIds: ReadonlySet<string>
  validRequirementIds: ReadonlySet<string>
  nowIso: string
}

/**
 * Validates and normalizes a criteria set at the authoritative boundary.
 * Identity is stable across saves; new criteria receive safe display numbers
 * even under concurrent allocation.
 */
export function normalizeCriteriaForSave(
  input: CriteriaValidationInput,
):
  | { ok: true; criteria: AcceptanceCriterion[]; nextDisplayNumber: number }
  | { ok: false; errors: string[] } {
  const errors: string[] = []
  const persistedById = new Map(input.persisted.map((criterion) => [criterion.id, criterion]))
  const usedIds = new Set<string>()
  const usedDisplayIds = new Set<string>()
  let nextDisplayNumber = 1
  for (const criterion of input.persisted) {
    nextDisplayNumber = Math.max(nextDisplayNumber, displaySequence(criterion.displayId) + 1)
  }

  const normalized: AcceptanceCriterion[] = []
  for (const [index, criterion] of input.criteria.entries()) {
    const persisted = persistedById.get(criterion.id)
    if (usedIds.has(criterion.id)) {
      errors.push(`Duplicate criterion identity ${criterion.id}.`)
      continue
    }
    usedIds.add(criterion.id)
    if (criterion.projectId !== input.projectId) {
      errors.push(`Criterion ${criterion.id} belongs to another project.`)
    }
    if (criterion.featureId && !input.validFeatureIds.has(criterion.featureId)) {
      errors.push(`Criterion ${criterion.id} references an unknown feature.`)
    }
    for (const requirementId of criterion.sourceRequirementIds) {
      const preservedOnExisting =
        persisted !== undefined && persisted.sourceRequirementIds.includes(requirementId)
      if (!input.validRequirementIds.has(requirementId) && !preservedOnExisting) {
        errors.push(`Criterion ${criterion.id} references an unknown requirement.`)
      }
    }
    const conditionIds = new Set<string>()
    for (const condition of criterion.additionalConditions) {
      if (!condition.id.trim() || conditionIds.has(condition.id)) {
        errors.push(`Criterion ${criterion.id} has duplicate condition identities.`)
      }
      conditionIds.add(condition.id)
    }
    const blockErrors = validateAcBlockBounds(criterion.details ?? [])
    if (blockErrors.length > 0) {
      errors.push(`Criterion ${criterion.id}: ${blockErrors.join(' ')}`)
    }
    const domainIssues = validateAcceptanceCriterion(
      { ...criterion, projectId: input.projectId },
      input.projectId,
    ).filter((issue) => issue.severity === 'error')
    if (domainIssues.length > 0) {
      errors.push(...domainIssues.map((issue) => issue.message))
    }

    let displayId: string
    if (persisted) {
      displayId = persisted.displayId
    } else {
      const requested = criterion.displayId.trim()
      const candidate =
        /^AC-\d+$/.test(requested) && !usedDisplayIds.has(requested)
          ? requested
          : nextFreeDisplayId(usedDisplayIds, nextDisplayNumber).id
      displayId = candidate
    }
    usedDisplayIds.add(displayId)
    nextDisplayNumber = Math.max(nextDisplayNumber, displaySequence(displayId) + 1)

    normalized.push({
      ...criterion,
      displayId,
      projectId: input.projectId,
      order: index,
      createdAt: persisted?.createdAt ?? input.nowIso,
      updatedAt: input.nowIso,
      sourcePrdRevision: persisted
        ? persisted.sourcePrdRevision
        : (criterion.sourcePrdRevision ?? null),
      additionalConditions: criterion.additionalConditions.map((condition, conditionIndex) => ({
        ...condition,
        id: condition.id || `${criterion.id}_cond_${conditionIndex + 1}`,
      })),
    })
  }
  if (errors.length > 0) return { ok: false, errors: errors.slice(0, 12) }
  return { ok: true, criteria: normalized, nextDisplayNumber }
}

function validFeatureIds(row: ProjectRow): Set<string> {
  const nodes = row.featureCanvasState?.nodes ?? []
  return new Set(nodes.filter((node) => node.kind === 'feature').map((node) => node.id))
}

function requirementIds(document: {
  content: Parameters<typeof extractTocHeadings>[0]
}): Set<string> {
  return new Set(extractTocHeadings(document.content).map((heading) => heading.sectionId))
}

/** Canonical AC autosave. Never writes historical versions. */
export async function saveAcDocumentRow(
  input: SaveAcDocumentInput & { ownerId: string },
): Promise<AcStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const ac = await lockAcDocument(tx, input.projectId)
    if (!ac) return failed('not-found')
    // Consistent lock order with Spec mutations: project -> Spec -> AC.
    const spec = await lockSpecDocument(tx, input.projectId)
    if (!spec) return failed('invalid-transition')
    if (ac.writeRevision !== input.expectedWriteRevision) return failed('stale')

    const nowIso = new Date().toISOString()
    const normalized = normalizeCriteriaForSave({
      projectId: input.projectId,
      criteria: input.criteria,
      persisted: ac.criteria,
      validFeatureIds: validFeatureIds(row),
      validRequirementIds: requirementIds({ content: spec.content }),
      nowIso,
    })
    if (!normalized.ok) return failed('invalid')
    const blockErrors = input.document ? validateAcBlockBounds(input.document.scope) : []
    if (blockErrors.length > 0) return failed('invalid')
    const revision = computeAcRevision(normalized.criteria)

    const [updated] = await tx
      .update(schema.acDocuments)
      .set({
        criteria: normalized.criteria,
        revision,
        writeRevision: sql`${schema.acDocuments.writeRevision} + 1`,
        nextDisplayNumber: normalized.nextDisplayNumber,
        acceptancePreview: deriveAcceptancePreview(normalized.criteria),
        updatedAt: new Date(),
        ...(input.document !== undefined ? { document: input.document } : {}),
        ...(input.acknowledgeReview
          ? {
              acknowledgedPrdRevision: spec.meaningfulRevision,
            }
          : {}),
      })
      .where(
        and(
          eq(schema.acDocuments.id, ac.id),
          eq(schema.acDocuments.writeRevision, input.expectedWriteRevision),
        ),
      )
      .returning()
    if (!updated) return failed('stale')
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

export async function createAcVersionRow(
  input: CreateAcVersionInput & { ownerId: string },
): Promise<AcStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const ac = await lockAcDocument(tx, input.projectId)
    if (!ac) return failed('not-found')
    if (ac.writeRevision !== input.expectedWriteRevision) return failed('stale')
    const latest = await latestAcVersion(tx, ac.id)
    if (latest && latest.revision === ac.revision) {
      return { status: 'unchanged', row }
    }
    const sequence = await nextAcVersionSequence(tx, ac.id)
    await tx.insert(schema.acVersions).values({
      projectId: ac.projectId,
      acDocumentId: ac.id,
      sequence,
      revision: ac.revision,
      criteria: ac.criteria,
      document: ac.document,
      source: input.source,
      title: input.title ?? 'Acceptance criteria checkpoint',
      sourcePrdRevision: ac.sourcePrdRevision,
      sourceMeaningfulPrdRevision: ac.sourceMeaningfulPrdRevision,
      sourceFeatureRevision: ac.sourceFeatureRevision,
      nextDisplayNumber: ac.nextDisplayNumber,
    })
    return { status: 'updated', row }
  })
}

export async function applyAcProposalRow(
  input: ApplyAcProposalInput & { ownerId: string },
): Promise<AcStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const ac = await lockAcDocument(tx, input.projectId)
    if (!ac) return failed('not-found')
    // Consistent lock order with Spec mutations: project -> Spec -> AC.
    const spec = await lockSpecDocument(tx, input.projectId)
    if (!spec) return failed('invalid-transition')
    if (ac.writeRevision !== input.expectedWriteRevision) return failed('stale')
    if (ac.revision !== input.baseRevision) return failed('stale')

    const nowIso = new Date().toISOString()
    const normalized = normalizeCriteriaForSave({
      projectId: input.projectId,
      criteria: input.criteria,
      persisted: ac.criteria,
      validFeatureIds: validFeatureIds(row),
      validRequirementIds: requirementIds({ content: spec.content }),
      nowIso,
    })
    if (!normalized.ok) return failed('invalid')
    const revision = computeAcRevision(normalized.criteria)

    const latest = await latestAcVersion(tx, ac.id)
    let sequence = await nextAcVersionSequence(tx, ac.id)
    if (!latest || latest.revision !== ac.revision) {
      await tx.insert(schema.acVersions).values({
        projectId: ac.projectId,
        acDocumentId: ac.id,
        sequence,
        revision: ac.revision,
        criteria: ac.criteria,
        document: ac.document,
        source: 'manual',
        title: 'Before AI edit',
        sourcePrdRevision: ac.sourcePrdRevision,
        sourceMeaningfulPrdRevision: ac.sourceMeaningfulPrdRevision,
        sourceFeatureRevision: ac.sourceFeatureRevision,
        nextDisplayNumber: ac.nextDisplayNumber,
      })
      sequence += 1
    }
    await tx.insert(schema.acVersions).values({
      projectId: ac.projectId,
      acDocumentId: ac.id,
      sequence,
      revision,
      criteria: normalized.criteria,
      document: input.document ?? ac.document,
      source: 'ai-assisted',
      title: input.title ?? 'AI-assisted acceptance criteria',
      sourcePrdRevision: ac.sourcePrdRevision,
      sourceMeaningfulPrdRevision: ac.sourceMeaningfulPrdRevision,
      sourceFeatureRevision: ac.sourceFeatureRevision,
      nextDisplayNumber: normalized.nextDisplayNumber,
    })
    await tx
      .update(schema.acDocuments)
      .set({
        criteria: normalized.criteria,
        revision,
        writeRevision: sql`${schema.acDocuments.writeRevision} + 1`,
        nextDisplayNumber: normalized.nextDisplayNumber,
        acceptancePreview: deriveAcceptancePreview(normalized.criteria),
        updatedAt: new Date(),
        ...(input.document !== undefined ? { document: input.document } : {}),
      })
      .where(eq(schema.acDocuments.id, ac.id))
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

/** Restores an immutable AC snapshot; source provenance follows the snapshot. */
export async function restoreAcVersionRow(
  input: RestoreAcVersionInput & { ownerId: string },
): Promise<AcStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const ac = await lockAcDocument(tx, input.projectId)
    if (!ac) return failed('not-found')
    if (ac.writeRevision !== input.expectedWriteRevision) return failed('stale')
    const [version] = await tx
      .select()
      .from(schema.acVersions)
      .where(
        and(
          eq(schema.acVersions.id, input.versionId),
          eq(schema.acVersions.acDocumentId, ac.id),
          eq(schema.acVersions.projectId, input.projectId),
        ),
      )
      .limit(1)
    if (!version) return failed('not-found')

    const criteria = AcceptanceCriterionSchema.array().parse(version.criteria)
    const revision = computeAcRevision(criteria)
    const nextDisplayNumber = Math.max(
      ac.nextDisplayNumber,
      version.nextDisplayNumber ?? 1,
      ...criteria.map((criterion) => displaySequence(criterion.displayId) + 1),
      1,
    )

    const now = new Date()
    let sequence = await nextAcVersionSequence(tx, ac.id)
    const latest = await latestAcVersion(tx, ac.id)
    if (!latest || latest.revision !== ac.revision) {
      await tx.insert(schema.acVersions).values({
        projectId: ac.projectId,
        acDocumentId: ac.id,
        sequence,
        revision: ac.revision,
        criteria: ac.criteria,
        document: ac.document,
        source: 'manual',
        title: 'Before restore',
        sourcePrdRevision: ac.sourcePrdRevision,
        sourceMeaningfulPrdRevision: ac.sourceMeaningfulPrdRevision,
        sourceFeatureRevision: ac.sourceFeatureRevision,
        nextDisplayNumber: ac.nextDisplayNumber,
      })
      sequence += 1
    }
    await tx.insert(schema.acVersions).values({
      projectId: ac.projectId,
      acDocumentId: ac.id,
      sequence,
      revision,
      criteria,
      document: version.document,
      source: 'restored',
      title: `Restored ${version.title}`.slice(0, 200),
      sourcePrdRevision: version.sourcePrdRevision,
      sourceMeaningfulPrdRevision: version.sourceMeaningfulPrdRevision,
      sourceFeatureRevision: version.sourceFeatureRevision,
      nextDisplayNumber,
      restoredFromVersionId: version.id,
    })
    await tx
      .update(schema.acDocuments)
      .set({
        criteria,
        revision,
        document: version.document,
        writeRevision: sql`${schema.acDocuments.writeRevision} + 1`,
        nextDisplayNumber,
        acceptancePreview: deriveAcceptancePreview(criteria),
        // Restoring historical criteria must not claim they were synchronized
        // with the current Spec.
        sourcePrdRevision: version.sourcePrdRevision,
        sourceMeaningfulPrdRevision: version.sourceMeaningfulPrdRevision,
        sourceFeatureRevision: version.sourceFeatureRevision,
        acknowledgedPrdRevision: null,
        updatedAt: now,
      })
      .where(eq(schema.acDocuments.id, ac.id))
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

export async function listAcVersionRows(
  ownerId: string,
  projectId: string,
  limit = 100,
): Promise<
  | { ok: true; versions: ReturnType<typeof toAcVersion>[] }
  | { ok: false; reason: ProjectMutationFailureReason }
> {
  const [project] = await getDatabase()
    .select()
    .from(schema.projects)
    .where(
      and(
        eq(schema.projects.id, projectId),
        eq(schema.projects.ownerId, ownerId),
        sql`${schema.projects.deletedAt} is null`,
      ),
    )
    .limit(1)
  if (!project) return { ok: false, reason: 'not-found' }
  const [ac] = await getDatabase()
    .select()
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, projectId))
    .limit(1)
  if (!ac) return { ok: true, versions: [] }
  const rows = await getDatabase()
    .select()
    .from(schema.acVersions)
    .where(eq(schema.acVersions.acDocumentId, ac.id))
    .orderBy(asc(schema.acVersions.sequence))
    .limit(Math.min(Math.max(limit, 1), 100))
  return { ok: true, versions: rows.map(toAcVersion) }
}

async function loadSuccessfulAcOperation(
  tx: Transaction,
  input: { ownerId: string; projectId: string; operationId: string },
) {
  const [operation] = await tx
    .select()
    .from(schema.executionOperations)
    .where(
      and(
        eq(schema.executionOperations.id, input.operationId),
        eq(schema.executionOperations.accountId, input.ownerId),
        eq(schema.executionOperations.projectId, input.projectId),
        eq(schema.executionOperations.operationType, 'ac.generate-criteria'),
        eq(schema.executionOperations.executionMode, 'worker'),
        eq(schema.executionOperations.status, 'succeeded'),
      ),
    )
    .limit(1)
    .for('share')
  return operation ?? null
}

/**
 * Server-authoritative AC acceptance. Only a successful authorized durable
 * operation initializes a generated AC artifact; current criteria and the
 * initial immutable version commit atomically.
 */
export async function acceptAcGenerationRow(input: {
  ownerId: string
  projectId: string
  operationId: string
  expectedAcWriteRevision?: number
}): Promise<AcStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const spec = await lockSpecDocument(tx, input.projectId)
    if (!spec) return failed('invalid-transition')
    const operation = await loadSuccessfulAcOperation(tx, input)
    if (!operation) return failed('invalid')
    const stored = AiOperationResultPayloadSchema.safeParse(operation.result)
    if (
      !stored.success ||
      stored.data.operationType !== 'ac.generate-criteria' ||
      stored.data.result.operationId !== input.operationId ||
      stored.data.result.projectId !== row.id
    ) {
      return failed('invalid')
    }
    const result = stored.data.result

    const ac = await lockAcDocument(tx, input.projectId)
    if (ac) {
      const [acceptedVersion] = await tx
        .select({ id: schema.acVersions.id })
        .from(schema.acVersions)
        .where(
          and(
            eq(schema.acVersions.acDocumentId, ac.id),
            eq(schema.acVersions.operationId, input.operationId),
          ),
        )
        .limit(1)
      if (acceptedVersion) {
        return { status: 'unchanged', row }
      }
      if (
        input.expectedAcWriteRevision === undefined ||
        input.expectedAcWriteRevision !== ac.writeRevision
      ) {
        return failed('conflict')
      }
    }

    const parsedInput = AcGenerationExecutableInputSchema.safeParse(operation.executableInput)
    if (!parsedInput.success) return failed('invalid')
    const expected = parsedInput.data
    const canvas = row.featureCanvasState
    const hierarchyRevision = canvas?.hierarchyRevision ?? ''
    const drift: string[] = []
    if (expected.projectId !== row.id) drift.push('projectId')
    if (expected.expectedPrdDocumentId !== spec.id) drift.push('specDocumentId')
    if (expected.expectedPrdRevision !== spec.documentRevision) drift.push('prdRevision')
    if (expected.expectedMeaningfulPrdRevision !== spec.meaningfulRevision) {
      drift.push('prdMeaningfulRevision')
    }
    if (expected.expectedPrdWriteRevision !== spec.writeRevision) drift.push('prdWriteRevision')
    if (expected.expectedFeatureRevision !== hierarchyRevision) drift.push('featureRevision')
    if (
      ac !== null
        ? expected.expectedAcWriteRevision !== ac.writeRevision
        : expected.expectedAcWriteRevision !== undefined
    ) {
      drift.push('acWriteRevision')
    }
    if (drift.length > 0) return failed('stale', drift.join(','))
    const resultDrift: string[] = []
    if (result.sourcePrdRevision !== spec.documentRevision) resultDrift.push('result.prdRevision')
    if (result.sourceMeaningfulPrdRevision !== spec.meaningfulRevision) {
      resultDrift.push('result.prdMeaningfulRevision')
    }
    if (result.sourceFeatureRevision !== hierarchyRevision) {
      resultDrift.push('result.featureRevision')
    }
    if (resultDrift.length > 0) return failed('stale', resultDrift.join(','))
    if (!canvas) return failed('invalid')
    const validFeatureIds = new Set(
      canvas.nodes.filter((node) => node.kind === 'feature').map((node) => node.id),
    )
    const validRequirementIds = new Set(
      extractTocHeadings(spec.content).map((heading) => heading.sectionId),
    )
    for (const criterion of result.criteria) {
      if (criterion.featureId && !validFeatureIds.has(criterion.featureId)) {
        return failed('invalid')
      }
      if (criterion.sourceRequirementIds.some((id) => !validRequirementIds.has(id))) {
        return failed('invalid')
      }
      if (validateAcBlockBounds(criterion.details ?? []).length > 0) {
        return failed('invalid')
      }
    }
    const parsedResult = AcceptanceCriteriaGenerationResultSchema.safeParse(result)
    if (!parsedResult.success) return failed('invalid')

    const now = new Date()
    const workspace = createAcWorkspaceFromGeneration(
      row.id,
      parsedResult.data,
      now.toISOString(),
      canvas.nodes,
    )
    const initialVersion = workspace.versions[0]
    if (!initialVersion) return failed('invalid')
    let acId: string
    let sequence: number
    if (ac) {
      const [updated] = await tx
        .update(schema.acDocuments)
        .set({
          criteria: workspace.criteria,
          document: workspace.document ?? null,
          revision: workspace.revision,
          writeRevision: sql`${schema.acDocuments.writeRevision} + 1`,
          source: workspace.source,
          nextDisplayNumber: workspace.nextDisplayNumber,
          partialGeneration: workspace.partialGeneration ?? null,
          sourcePrdRevision: result.sourcePrdRevision,
          sourceMeaningfulPrdRevision: result.sourceMeaningfulPrdRevision,
          sourceFeatureRevision: result.sourceFeatureRevision,
          sourceRequirementDigests: computeRequirementDigests(spec.content),
          acknowledgedPrdRevision: null,
          affectedRequirementIds: [],
          acceptancePreview: deriveAcceptancePreview(workspace.criteria),
          updatedAt: now,
        })
        .where(eq(schema.acDocuments.id, ac.id))
        .returning()
      if (!updated) return failed('stale')
      acId = updated.id
      sequence = await nextAcVersionSequence(tx, acId)
    } else {
      const [inserted] = await tx
        .insert(schema.acDocuments)
        .values({
          projectId: row.id,
          criteria: workspace.criteria,
          document: workspace.document ?? null,
          revision: workspace.revision,
          writeRevision: 1,
          source: workspace.source,
          nextDisplayNumber: workspace.nextDisplayNumber,
          partialGeneration: workspace.partialGeneration ?? null,
          sourcePrdRevision: result.sourcePrdRevision,
          sourceMeaningfulPrdRevision: result.sourceMeaningfulPrdRevision,
          sourceFeatureRevision: result.sourceFeatureRevision,
          sourceRequirementDigests: computeRequirementDigests(spec.content),
          affectedRequirementIds: [],
          acceptancePreview: deriveAcceptancePreview(workspace.criteria),
          createdAt: now,
          updatedAt: now,
        })
        .returning()
      if (!inserted) return failed('invalid')
      acId = inserted.id
      sequence = 1
    }
    await tx.insert(schema.acVersions).values({
      projectId: row.id,
      acDocumentId: acId,
      sequence,
      revision: initialVersion.revision,
      criteria: initialVersion.criteria,
      document: initialVersion.document ?? null,
      source: 'generated',
      title: initialVersion.title,
      sourcePrdRevision: result.sourcePrdRevision,
      sourceMeaningfulPrdRevision: result.sourceMeaningfulPrdRevision,
      sourceFeatureRevision: result.sourceFeatureRevision,
      nextDisplayNumber: workspace.nextDisplayNumber,
      operationId: input.operationId,
      createdAt: now,
    })
    const project = await touchProject(tx, input.projectId)
    if (!project) return failed('stale')
    log.info(
      {
        projectId: row.id,
        operationId: input.operationId,
        status: ac ? 'regenerated' : 'accepted',
      },
      'Acceptance criteria generation accepted',
    )
    return { status: 'updated', row: project }
  })
}

export type { AcWorkspaceState, AcGeneratedDocument }
