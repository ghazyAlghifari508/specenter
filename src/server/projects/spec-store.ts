import '@tanstack/react-start/server-only'
import { and, asc, eq, sql } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  computeContentRevision,
  computeMeaningfulRequirementRevision,
  computeRequirementDigests,
  diffRequirementDigests,
  extractTocHeadings,
  normalizeBlockIdentities,
} from '@/features/prd/domain/document-identity'
import {
  validatePrdDocument,
  validateSectionMappings,
} from '@/features/prd/domain/document-validation'
import {
  AiOperationResultPayloadSchema,
  SpecGenerationExecutableInputSchema,
  type SpecGenerationResultPayload,
} from '@/schemas/ai'
import { validateSpecDiagramChanges } from '@/features/prd/domain/spec-diagrams'
import type { PrdJsonNode } from '@/schemas/prd'
import type {
  CreateSpecVersionInput,
  RestoreSpecVersionInput,
  SaveSpecDocumentInput,
} from '@/schemas/workspace'
import { createServerLogger } from '@/server/logger'
import { AiOperationError } from '@/server/ai/errors'
import {
  resolveSpecGenerationSource,
  specSourceDriftFields,
  type SpecGenerationSource,
} from '@/server/ai/spec-generation'
import { lockOwnedProjectRow } from './planning-store'
import { parseStoredConfirmedDiscovery, parseStoredTechStackDraft } from './records'
import { deriveSpecMainPreview, toPrdVersion } from './workspace-records'
import type { ProjectMutationFailureReason, ProjectRow } from './store'

const log = createServerLogger({ name: 'spec-store' })

type Transaction = Parameters<Parameters<SpecenterDatabase['transaction']>[0]>[0]

export type SpecStoreResult =
  | { status: 'updated'; row: ProjectRow }
  | { status: 'unchanged'; row: ProjectRow }
  | { status: 'failed'; reason: ProjectMutationFailureReason; detail?: string }

function failed(reason: ProjectMutationFailureReason, detail?: string): SpecStoreResult {
  return { status: 'failed', reason, ...(detail ? { detail } : {}) }
}

function validFeatureIds(row: ProjectRow): Set<string> {
  const nodes = row.featureCanvasState?.nodes ?? []
  return new Set(nodes.filter((node) => node.kind === 'feature').map((node) => node.id))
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

async function lockAcDocument(tx: Transaction, projectId: string) {
  const [row] = await tx
    .select()
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, projectId))
    .limit(1)
    .for('update')
  return row ?? null
}

async function nextSpecVersionSequence(tx: Transaction, documentId: string): Promise<number> {
  const [row] = await tx
    .select({ max: sql<number>`coalesce(max(${schema.prdVersions.sequence}), 0)::int` })
    .from(schema.prdVersions)
    .where(eq(schema.prdVersions.documentId, documentId))
  return (row?.max ?? 0) + 1
}

async function latestSpecVersion(tx: Transaction, documentId: string) {
  const [row] = await tx
    .select()
    .from(schema.prdVersions)
    .where(eq(schema.prdVersions.documentId, documentId))
    .orderBy(sql`${schema.prdVersions.sequence} desc`)
    .limit(1)
  return row ?? null
}

async function touchProject(tx: Transaction, projectId: string): Promise<ProjectRow | null> {
  const [row] = await tx
    .update(schema.projects)
    .set({ revision: sql`${schema.projects.revision} + 1`, updatedAt: new Date() })
    .where(eq(schema.projects.id, projectId))
    .returning()
  return row ?? null
}

function versionTitle(content: PrdJsonNode, fallback: string): string {
  const heading = extractTocHeadings(content)[0]
  return heading ? heading.text.slice(0, 200) : fallback
}

/**
 * Applies Spec drift bookkeeping when the Spec content meaningfully changes.
 * AC content is never modified or regenerated here; only affected requirement
 * tracking is updated.
 */
async function recordSpecDrift(
  tx: Transaction,
  projectId: string,
  previousMeaningfulRevision: string,
  nextContent: PrdJsonNode,
  nextMeaningfulRevision: string,
): Promise<void> {
  const ac = await lockAcDocument(tx, projectId)
  if (!ac || previousMeaningfulRevision === nextMeaningfulRevision) return
  const nextDigests = computeRequirementDigests(nextContent)
  const changed = diffRequirementDigests(ac.sourceRequirementDigests, nextDigests)
  if (changed.length === 0) return
  const affected = [...new Set([...ac.affectedRequirementIds, ...changed])].slice(0, 500)
  await tx
    .update(schema.acDocuments)
    .set({ affectedRequirementIds: affected, updatedAt: new Date() })
    .where(eq(schema.acDocuments.id, ac.id))
}

/** Canonical Spec autosave. Never writes historical versions. */
export async function saveSpecDocumentRow(
  input: SaveSpecDocumentInput & { ownerId: string },
): Promise<SpecStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const document = await lockSpecDocument(tx, input.projectId)
    if (!document) return failed('not-found')
    if (document.writeRevision !== input.expectedWriteRevision) return failed('stale')

    const normalized = normalizeBlockIdentities(input.document.content)
    const validation = validatePrdDocument(normalized)
    if (!validation.ok) return failed('invalid')
    const semanticErrors = validateSpecDiagramChanges(document.content, normalized)
    if (semanticErrors.length) return failed('invalid', semanticErrors[0])
    const mappings = validateSectionMappings(
      normalized,
      input.document.sectionMappings,
      validFeatureIds(row),
    )
    if (!mappings.ok) return failed('invalid')

    const documentRevision = computeContentRevision(normalized)
    const meaningfulRevision = computeMeaningfulRequirementRevision(normalized)
    await recordSpecDrift(
      tx,
      input.projectId,
      document.meaningfulRevision,
      normalized,
      meaningfulRevision,
    )

    const now = new Date()
    const [updated] = await tx
      .update(schema.prdDocuments)
      .set({
        content: normalized,
        sectionMappings: input.document.sectionMappings,
        documentRevision,
        meaningfulRevision,
        writeRevision: sql`${schema.prdDocuments.writeRevision} + 1`,
        mainPreview: deriveSpecMainPreview(normalized),
        updatedAt: now,
        ...(input.document.acknowledgedContextRevision !== undefined
          ? { acknowledgedContextRevision: input.document.acknowledgedContextRevision }
          : {}),
      })
      .where(
        and(
          eq(schema.prdDocuments.id, document.id),
          eq(schema.prdDocuments.writeRevision, input.expectedWriteRevision),
        ),
      )
      .returning()
    if (!updated) return failed('stale')
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

/** Creates an immutable checkpoint of the current document. */
export async function createSpecVersionRow(
  input: CreateSpecVersionInput & { ownerId: string },
): Promise<SpecStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const document = await lockSpecDocument(tx, input.projectId)
    if (!document) return failed('not-found')
    if (document.writeRevision !== input.expectedWriteRevision) return failed('stale')
    const latest = await latestSpecVersion(tx, document.id)
    if (latest && latest.revision === document.documentRevision) {
      return { status: 'unchanged', row }
    }
    const sequence = await nextSpecVersionSequence(tx, document.id)
    await tx.insert(schema.prdVersions).values({
      projectId: document.projectId,
      documentId: document.id,
      sequence,
      revision: document.documentRevision,
      meaningfulRevision: document.meaningfulRevision,
      content: document.content,
      sectionMappings: document.sectionMappings,
      source: input.source,
      title: input.title ?? versionTitle(document.content, 'Spec checkpoint'),
      sourceDiscoveryRevision: document.sourceDiscoveryRevision,
      sourceStackRevision: document.sourceStackRevision,
      sourceFeatureRevision: document.sourceFeatureRevision,
      acknowledgedContextRevision: document.acknowledgedContextRevision,
    })
    return { status: 'updated', row }
  })
}

/**
 * Applies an assistant proposal through the canonical mutation boundary: the
 * base document revision and write revision must still match, the proposed
 * editor content is validated, and the previous revision is checkpointed before
 * the new AI-assisted version is recorded.
 */
export async function applySpecProposalRow(input: {
  ownerId: string
  projectId: string
  expectedWriteRevision: number
  baseDocumentRevision: string
  content: SaveSpecDocumentInput['document']['content']
  sectionMappings: SaveSpecDocumentInput['document']['sectionMappings']
  acknowledgedContextRevision?: string
  title?: string
}): Promise<SpecStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const document = await lockSpecDocument(tx, input.projectId)
    if (!document) return failed('not-found')
    if (document.writeRevision !== input.expectedWriteRevision) return failed('stale')
    if (document.documentRevision !== input.baseDocumentRevision) return failed('stale')

    const normalized = normalizeBlockIdentities(input.content)
    const validation = validatePrdDocument(normalized)
    if (!validation.ok) return failed('invalid')
    const semanticErrors = validateSpecDiagramChanges(document.content, normalized)
    if (semanticErrors.length) return failed('invalid', semanticErrors[0])
    const mappings = validateSectionMappings(
      normalized,
      input.sectionMappings,
      validFeatureIds(row),
    )
    if (!mappings.ok) return failed('invalid')

    const documentRevision = computeContentRevision(normalized)
    const meaningfulRevision = computeMeaningfulRequirementRevision(normalized)
    const now = new Date()
    const latest = await latestSpecVersion(tx, document.id)
    let sequence = await nextSpecVersionSequence(tx, document.id)
    if (!latest || latest.revision !== document.documentRevision) {
      await tx.insert(schema.prdVersions).values({
        projectId: document.projectId,
        documentId: document.id,
        sequence,
        revision: document.documentRevision,
        meaningfulRevision: document.meaningfulRevision,
        content: document.content,
        sectionMappings: document.sectionMappings,
        source: 'manual',
        title: versionTitle(document.content, 'Before AI edit'),
        sourceDiscoveryRevision: document.sourceDiscoveryRevision,
        sourceStackRevision: document.sourceStackRevision,
        sourceFeatureRevision: document.sourceFeatureRevision,
        acknowledgedContextRevision: document.acknowledgedContextRevision,
      })
      sequence += 1
    }
    await tx.insert(schema.prdVersions).values({
      projectId: document.projectId,
      documentId: document.id,
      sequence,
      revision: documentRevision,
      meaningfulRevision,
      content: normalized,
      sectionMappings: input.sectionMappings,
      source: 'ai-assisted',
      title: input.title ?? versionTitle(normalized, 'AI-assisted revision'),
      sourceDiscoveryRevision: document.sourceDiscoveryRevision,
      sourceStackRevision: document.sourceStackRevision,
      sourceFeatureRevision: document.sourceFeatureRevision,
      acknowledgedContextRevision:
        input.acknowledgedContextRevision ?? document.acknowledgedContextRevision,
    })
    await recordSpecDrift(
      tx,
      input.projectId,
      document.meaningfulRevision,
      normalized,
      meaningfulRevision,
    )
    await tx
      .update(schema.prdDocuments)
      .set({
        content: normalized,
        sectionMappings: input.sectionMappings,
        documentRevision,
        meaningfulRevision,
        writeRevision: sql`${schema.prdDocuments.writeRevision} + 1`,
        mainPreview: deriveSpecMainPreview(normalized),
        updatedAt: now,
        ...(input.acknowledgedContextRevision !== undefined
          ? { acknowledgedContextRevision: input.acknowledgedContextRevision }
          : {}),
      })
      .where(eq(schema.prdDocuments.id, document.id))
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

/** Restores an immutable historical snapshot as a new current revision. */
export async function restoreSpecVersionRow(
  input: RestoreSpecVersionInput & { ownerId: string },
): Promise<SpecStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const document = await lockSpecDocument(tx, input.projectId)
    if (!document) return failed('not-found')
    if (document.writeRevision !== input.expectedWriteRevision) return failed('stale')
    const [version] = await tx
      .select()
      .from(schema.prdVersions)
      .where(
        and(
          eq(schema.prdVersions.id, input.versionId),
          eq(schema.prdVersions.documentId, document.id),
          eq(schema.prdVersions.projectId, input.projectId),
        ),
      )
      .limit(1)
    if (!version) return failed('not-found')

    const content = normalizeBlockIdentities(version.content)
    const validation = validatePrdDocument(content)
    if (!validation.ok) return failed('invalid')
    const mappings = validateSectionMappings(content, version.sectionMappings, validFeatureIds(row))
    if (!mappings.ok) return failed('invalid')
    const documentRevision = computeContentRevision(content)
    const meaningfulRevision = computeMeaningfulRequirementRevision(content)

    const now = new Date()
    let sequence = await nextSpecVersionSequence(tx, document.id)
    const latest = await latestSpecVersion(tx, document.id)
    if (!latest || latest.revision !== document.documentRevision) {
      await tx.insert(schema.prdVersions).values({
        projectId: document.projectId,
        documentId: document.id,
        sequence,
        revision: document.documentRevision,
        meaningfulRevision: document.meaningfulRevision,
        content: document.content,
        sectionMappings: document.sectionMappings,
        source: 'manual',
        title: 'Before restore',
        sourceDiscoveryRevision: document.sourceDiscoveryRevision,
        sourceStackRevision: document.sourceStackRevision,
        sourceFeatureRevision: document.sourceFeatureRevision,
        acknowledgedContextRevision: document.acknowledgedContextRevision,
      })
      sequence += 1
    }
    await tx.insert(schema.prdVersions).values({
      projectId: document.projectId,
      documentId: document.id,
      sequence,
      revision: documentRevision,
      meaningfulRevision,
      content,
      sectionMappings: version.sectionMappings,
      source: 'restored',
      title: `Restored ${version.title}`.slice(0, 200),
      restoredFromVersionId: version.id,
      sourceDiscoveryRevision: version.sourceDiscoveryRevision,
      sourceStackRevision: version.sourceStackRevision,
      sourceFeatureRevision: version.sourceFeatureRevision,
      acknowledgedContextRevision: version.acknowledgedContextRevision,
    })
    await recordSpecDrift(
      tx,
      input.projectId,
      document.meaningfulRevision,
      content,
      meaningfulRevision,
    )
    await tx
      .update(schema.prdDocuments)
      .set({
        content,
        sectionMappings: version.sectionMappings,
        documentRevision,
        meaningfulRevision,
        writeRevision: sql`${schema.prdDocuments.writeRevision} + 1`,
        mainPreview: deriveSpecMainPreview(content),
        updatedAt: now,
        ...(version.sourceDiscoveryRevision !== null
          ? { sourceDiscoveryRevision: version.sourceDiscoveryRevision }
          : {}),
        ...(version.sourceStackRevision !== null
          ? { sourceStackRevision: version.sourceStackRevision }
          : {}),
        ...(version.sourceFeatureRevision !== null
          ? { sourceFeatureRevision: version.sourceFeatureRevision }
          : {}),
        ...(version.acknowledgedContextRevision !== null
          ? { acknowledgedContextRevision: version.acknowledgedContextRevision }
          : {}),
      })
      .where(eq(schema.prdDocuments.id, document.id))
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

export async function listSpecVersionRows(
  ownerId: string,
  projectId: string,
  limit = 100,
): Promise<
  | { ok: true; versions: ReturnType<typeof toPrdVersion>[] }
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
  const [document] = await getDatabase()
    .select()
    .from(schema.prdDocuments)
    .where(eq(schema.prdDocuments.projectId, projectId))
    .limit(1)
  if (!document) return { ok: true, versions: [] }
  const rows = await getDatabase()
    .select()
    .from(schema.prdVersions)
    .where(eq(schema.prdVersions.documentId, document.id))
    .orderBy(asc(schema.prdVersions.sequence))
    .limit(Math.min(Math.max(limit, 1), 100))
  return { ok: true, versions: rows.map(toPrdVersion) }
}

async function loadSuccessfulSpecOperation(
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
        eq(schema.executionOperations.operationType, 'spec.generate-document'),
        eq(schema.executionOperations.executionMode, 'worker'),
        eq(schema.executionOperations.status, 'succeeded'),
      ),
    )
    .limit(1)
    .for('share')
  return operation ?? null
}

/**
 * Server-authoritative Spec acceptance.
 *
 * The successful stored operation result is the only document authority. The
 * current document, its initial generated version, the planning handoff and the
 * workspace stage commit atomically; a duplicate acceptance returns the current
 * (possibly manually edited) state instead of resetting it.
 */
export async function acceptSpecGenerationRow(input: {
  ownerId: string
  projectId: string
  operationId: string
  expectedProjectRevision?: number
  expectedPrdWriteRevision?: number
}): Promise<SpecStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'features' && row.planningStage !== 'workspace') {
      return failed('invalid-transition')
    }
    const operation = await loadSuccessfulSpecOperation(tx, input)
    if (!operation) return failed('invalid')
    const stored = AiOperationResultPayloadSchema.safeParse(operation.result)
    if (
      !stored.success ||
      stored.data.operationType !== 'spec.generate-document' ||
      stored.data.result.projectId !== row.id
    ) {
      return failed('invalid')
    }
    const payload = stored.data.result

    const document = await lockSpecDocument(tx, input.projectId)
    if (document) {
      // Idempotent duplicate acceptance: never reset manual edits or restored content.
      const [acceptedVersion] = await tx
        .select({ id: schema.prdVersions.id })
        .from(schema.prdVersions)
        .where(
          and(
            eq(schema.prdVersions.documentId, document.id),
            eq(schema.prdVersions.operationId, input.operationId),
          ),
        )
        .limit(1)
      if (acceptedVersion) {
        return { status: 'unchanged', row }
      }
      // No explicit regeneration workflow exists; an initial generation result
      // must never overwrite an existing document.
      if (
        input.expectedPrdWriteRevision === undefined ||
        input.expectedPrdWriteRevision !== document.writeRevision
      ) {
        return failed('conflict')
      }
    }
    // Re-verify every canonical planning source against the captured executable input.
    let source: SpecGenerationSource
    try {
      source = resolveSpecGenerationSource({
        row,
        discoveryDraft: null,
        confirmedDiscovery: parseStoredConfirmedDiscovery(row),
        techStackDraft: parseStoredTechStackDraft(row),
      })
    } catch (error) {
      if (error instanceof AiOperationError && error.reason === 'stale') {
        return failed('stale', error.detail ?? undefined)
      }
      throw error
    }
    const parsedExecutable = SpecGenerationExecutableInputSchema.safeParse(
      operation.executableInput,
    )
    if (!parsedExecutable.success) return failed('invalid')
    const expected = parsedExecutable.data
    const driftFields = specSourceDriftFields({
      expected,
      sourceRevision: source.revision,
      documentWriteRevision: document?.writeRevision ?? null,
    })
    if (driftFields.length > 0) {
      log.warn(
        { projectId: row.id, operationId: input.operationId, fields: driftFields },
        'Spec generation acceptance rejected: source drift',
      )
      return failed('stale', driftFields.join(','))
    }
    const payloadDrift: string[] = []
    if (payload.sourceDiscoveryRevision !== expected.expectedDiscoveryRevision) {
      payloadDrift.push('result.discoveryRevision')
    }
    if (payload.sourceStackRevision !== expected.expectedStackRevision) {
      payloadDrift.push('result.stackRevision')
    }
    if (payload.sourceFeatureRevision !== expected.expectedHierarchyRevision) {
      payloadDrift.push('result.hierarchyRevision')
    }
    if (payloadDrift.length > 0) {
      log.warn(
        { projectId: row.id, operationId: input.operationId, fields: payloadDrift },
        'Spec generation acceptance rejected: result provenance mismatch',
      )
      return failed('stale', payloadDrift.join(','))
    }

    const now = new Date()
    const nowIso = now.toISOString()
    await recordSpecDrift(
      tx,
      row.id,
      document?.meaningfulRevision ?? '',
      payload.content,
      payload.meaningfulRevision,
    )
    let documentId: string
    if (document) {
      const [updated] = await tx
        .update(schema.prdDocuments)
        .set({
          content: payload.content,
          sectionMappings: payload.sectionMappings,
          documentRevision: payload.documentRevision,
          meaningfulRevision: payload.meaningfulRevision,
          writeRevision: sql`${schema.prdDocuments.writeRevision} + 1`,
          mainPreview: deriveSpecMainPreview(payload.content),
          sourceDiscoveryRevision: payload.sourceDiscoveryRevision,
          sourceStackRevision: payload.sourceStackRevision,
          sourceFeatureRevision: payload.sourceFeatureRevision,
          updatedAt: now,
        })
        .where(eq(schema.prdDocuments.id, document.id))
        .returning()
      if (!updated) return failed('stale')
      documentId = updated.id
    } else {
      const [inserted] = await tx
        .insert(schema.prdDocuments)
        .values({
          projectId: row.id,
          documentRevision: payload.documentRevision,
          meaningfulRevision: payload.meaningfulRevision,
          writeRevision: 1,
          content: payload.content,
          sectionMappings: payload.sectionMappings,
          sourceDiscoveryRevision: payload.sourceDiscoveryRevision,
          sourceStackRevision: payload.sourceStackRevision,
          sourceFeatureRevision: payload.sourceFeatureRevision,
          mainPreview: deriveSpecMainPreview(payload.content),
          createdAt: now,
          updatedAt: now,
        })
        .returning()
      if (!inserted) return failed('invalid')
      documentId = inserted.id
    }
    const sequence = await nextSpecVersionSequence(tx, documentId)
    await tx.insert(schema.prdVersions).values({
      projectId: row.id,
      documentId,
      sequence,
      revision: payload.documentRevision,
      meaningfulRevision: payload.meaningfulRevision,
      content: payload.content,
      sectionMappings: payload.sectionMappings,
      source: 'generated',
      title: payload.title.slice(0, 200),
      operationId: input.operationId,
      sourceDiscoveryRevision: payload.sourceDiscoveryRevision,
      sourceStackRevision: payload.sourceStackRevision,
      sourceFeatureRevision: payload.sourceFeatureRevision,
    })

    const handoff = buildAcceptedHandoff(row, payload, input.operationId, nowIso)
    const [project] = await tx
      .update(schema.projects)
      .set({
        planningStage: 'workspace',
        initialPrdHandoff: handoff,
        revision: sql`${schema.projects.revision} + 1`,
        updatedAt: now,
      })
      .where(eq(schema.projects.id, row.id))
      .returning()
    if (!project) return failed('stale')
    log.info(
      {
        projectId: row.id,
        operationId: input.operationId,
        status: document ? 'regenerated' : 'accepted',
      },
      'Spec generation accepted',
    )
    return { status: 'updated', row: project }
  })
}

function buildAcceptedHandoff(
  row: ProjectRow,
  payload: SpecGenerationResultPayload,
  operationId: string,
  generatedAt: string,
) {
  const canvas = row.featureCanvasState
  const featureById = new Map((canvas?.nodes ?? []).map((node) => [node.id, node]))
  const traced = new Set(payload.sectionMappings.flatMap((mapping) => mapping.sourceFeatureIds))
  // The level-1 heading is the document title; as a section it would repeat the whole document.
  const bodyMappings = payload.sectionMappings.filter((mapping) => mapping.level > 1)
  const sections = bodyMappings.map((mapping) => ({
    id: mapping.sectionId,
    heading: mapping.headingText,
    content: sectionPlainText(payload.content, mapping.sectionId) || mapping.headingText,
    featureIds: [...mapping.sourceFeatureIds],
  }))
  if (sections.length === 0) {
    sections.push({
      id: 'sec_overview',
      heading: 'Product overview',
      content: 'Product specification.',
      featureIds: [],
    })
  }
  return {
    operationId,
    projectId: row.id,
    projectName: row.name,
    hierarchyRevision:
      canvas && typeof canvas.hierarchyRevision === 'string' ? canvas.hierarchyRevision : '',
    discoveryRevision: payload.sourceDiscoveryRevision,
    stackRevision: payload.sourceStackRevision,
    status: 'ready' as const,
    summary:
      payload.summary.slice(0, 600) ||
      sections[0]?.content.slice(0, 280) ||
      'Specification accepted.',
    sections,
    featureTraceability: [...traced]
      .map((id) => featureById.get(id))
      .filter((node): node is NonNullable<typeof node> => Boolean(node && node.kind === 'feature'))
      .map((node) => ({
        featureId: node.id,
        moduleId: node.parentId,
        title: node.title,
        priority: node.priority,
      })),
    scopeExclusions: (canvas?.scopeExclusions ?? []).map((exclusion) => ({
      id: exclusion.id,
      title: exclusion.title,
      reason: exclusion.reason,
    })),
    generatedAt,
  }
}

function sectionPlainText(content: PrdJsonNode, sectionId: string): string {
  const nodes = content.content ?? []
  const start = nodes.findIndex(
    (node) => node.type === 'heading' && node.attrs?.blockId === sectionId,
  )
  if (start < 0) return ''
  const level = typeof nodes[start]?.attrs?.level === 'number' ? nodes[start].attrs.level : 2
  const parts: string[] = []
  for (let index = start + 1; index < nodes.length; index += 1) {
    const node = nodes[index]
    if (!node) break
    if (node.type === 'heading' && Number(node.attrs?.level ?? 2) <= level) break
    const text = plainNodeText(node).trim()
    if (text) parts.push(text)
  }
  return parts.join('\n').slice(0, 2_000)
}

function plainNodeText(node: PrdJsonNode): string {
  if (typeof node.text === 'string') return node.text
  const joiner = node.type === 'paragraph' || node.type === 'heading' ? '' : '\n'
  return (node.content ?? []).map(plainNodeText).join(joiner)
}
