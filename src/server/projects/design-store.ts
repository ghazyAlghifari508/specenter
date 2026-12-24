import '@tanstack/react-start/server-only'
import { and, asc, eq, sql } from 'drizzle-orm'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  DESIGN_CANVAS_MAX_ZOOM,
  DESIGN_CANVAS_MIN_ZOOM,
} from '@/features/design/domain/canvas-layout'
import {
  applyDesignLayoutToScreens,
  buildInitialDesignLayout,
  extractDesignLayoutFromScreens,
  reconcileDesignLayout,
  stripDesignLayoutFromScreens,
} from '@/features/design/domain/artifact-layout'
import {
  computeDesignContentRevision,
  computeDesignDirectionRevision,
  nextDesignVersionId,
} from '@/features/design/domain/content-revision'
import { validateDesignDirection } from '@/features/design/domain/direction-validation'
import {
  validateDesignScreenHtml,
  validateDesignScreenSet,
} from '@/features/design/domain/html-safety'
import type { DesignLayoutState, DesignScreen, ProjectDesignDirection } from '@/schemas/design'
import {
  DesignCanvasStateSchema,
  DesignDeviceSchema,
  DesignScreenSchema,
  ProjectDesignSourceReferencesSchema,
} from '@/schemas/design'
import { AiOperationResultPayloadSchema, DesignGenerationExecutableInputSchema } from '@/schemas/ai'
import { AssistantWorkspaceStateSchema } from '@/schemas/project'
import type {
  AcceptDesignGenerationInput,
  ApplyDesignProposalInput,
  CreateDesignVersionInput,
  RestoreDesignVersionInput,
  SaveDesignContentInput,
  SaveDesignDirectionInput,
  SaveDesignLayoutInput,
} from '@/schemas/workspace'
import { createServerLogger } from '@/server/logger'
import { lockOwnedProjectRow } from './planning-store'
import { parseStoredAssistantState } from './records'
import {
  loadDesignDirection,
  parseStoredDesignLayout,
  parseStoredDesignScreens,
  toDesignHistoryEntry,
  type DesignArtifactRow,
  type DesignDirectionRow,
  type DesignVersionRow,
} from './workspace-records'
import type { ProjectMutationFailureReason, ProjectRow } from './store'

const log = createServerLogger({ name: 'design-store' })

type Transaction = Parameters<Parameters<SpecenterDatabase['transaction']>[0]>[0]

export type DesignStoreResult =
  | { status: 'updated'; row: ProjectRow }
  | { status: 'unchanged'; row: ProjectRow }
  | { status: 'failed'; reason: ProjectMutationFailureReason; detail?: string }

function failed(reason: ProjectMutationFailureReason, detail?: string): DesignStoreResult {
  return { status: 'failed', reason, ...(detail ? { detail } : {}) }
}

async function lockDesignArtifact(
  tx: Transaction,
  projectId: string,
): Promise<DesignArtifactRow | null> {
  const [row] = await tx
    .select()
    .from(schema.designArtifacts)
    .where(eq(schema.designArtifacts.projectId, projectId))
    .limit(1)
    .for('update')
  return row ?? null
}

async function lockDesignDirection(
  tx: Transaction,
  projectId: string,
): Promise<DesignDirectionRow | null> {
  const [row] = await tx
    .select()
    .from(schema.designDirections)
    .where(eq(schema.designDirections.projectId, projectId))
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

async function lockAcDocument(tx: Transaction, projectId: string) {
  const [row] = await tx
    .select()
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, projectId))
    .limit(1)
    .for('update')
  return row ?? null
}

async function latestDesignVersion(
  tx: Transaction,
  artifactId: string,
): Promise<DesignVersionRow | null> {
  const [row] = await tx
    .select()
    .from(schema.designVersions)
    .where(eq(schema.designVersions.artifactId, artifactId))
    .orderBy(sql`${schema.designVersions.sequence} desc`)
    .limit(1)
  return row ?? null
}

async function nextDesignVersionSequence(tx: Transaction, artifactId: string): Promise<number> {
  const [row] = await tx
    .select({ max: sql<number>`coalesce(max(${schema.designVersions.sequence}), 0)::int` })
    .from(schema.designVersions)
    .where(eq(schema.designVersions.artifactId, artifactId))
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

function defaultVersionTitle(hasHistory: boolean, sequence: number): string {
  return hasHistory ? `Version ${sequence}` : 'Initial version'
}

function validateLayoutPatch(
  artifact: DesignArtifactRow,
  input: {
    screens?: SaveDesignLayoutInput['screens']
    canvasState?: DesignLayoutState['canvasState']
  },
): DesignLayoutState | null {
  const current = parseStoredDesignLayout(artifact.layout)
  const screens = parseStoredDesignScreens(artifact.screens)
  const ids = new Set(screens.map((screen) => screen.id))
  const frames: DesignLayoutState['frames'] = { ...current.frames }
  for (const patch of input.screens ?? []) {
    if (!ids.has(patch.id)) return null
    if (patch.position) {
      if (
        !Number.isFinite(patch.position.x) ||
        !Number.isFinite(patch.position.y) ||
        Math.abs(patch.position.x) > 2_000_000 ||
        Math.abs(patch.position.y) > 2_000_000
      ) {
        return null
      }
    }
    if (patch.device !== undefined && !DesignDeviceSchema.safeParse(patch.device).success) {
      return null
    }
    frames[patch.id] = {
      ...frames[patch.id],
      ...(patch.position ? { position: { ...patch.position } } : {}),
      ...(patch.device ? { device: patch.device } : {}),
    }
  }
  let canvasState = current.canvasState
  if (input.canvasState !== undefined) {
    const parsed = DesignCanvasStateSchema.safeParse(input.canvasState)
    if (!parsed.success) return null
    const nextCanvasState = parsed.data
    if (nextCanvasState.viewport) {
      if (
        !Number.isFinite(nextCanvasState.viewport.zoom) ||
        nextCanvasState.viewport.zoom < DESIGN_CANVAS_MIN_ZOOM ||
        nextCanvasState.viewport.zoom > DESIGN_CANVAS_MAX_ZOOM ||
        !Number.isFinite(nextCanvasState.viewport.pan.x) ||
        !Number.isFinite(nextCanvasState.viewport.pan.y) ||
        Math.abs(nextCanvasState.viewport.pan.x) > 10_000_000 ||
        Math.abs(nextCanvasState.viewport.pan.y) > 10_000_000
      ) {
        return null
      }
    }
    if (
      nextCanvasState.selectedScreenId !== undefined &&
      nextCanvasState.selectedScreenId !== null &&
      !ids.has(nextCanvasState.selectedScreenId)
    ) {
      return null
    }
    canvasState = nextCanvasState
  }
  return {
    frames,
    ...(canvasState !== undefined ? { canvasState } : {}),
  }
}

/** Persists the project's current selected/default Design Direction. */
export async function saveDesignDirectionRow(
  input: SaveDesignDirectionInput & { ownerId: string },
): Promise<DesignStoreResult> {
  const validated = validateDesignDirection(input.direction)
  if (!validated.ok) return failed('invalid')
  const direction = validated.direction
  const revision = computeDesignDirectionRevision(direction)
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    const existing = await lockDesignDirection(tx, input.projectId)
    if (existing) {
      if (
        input.expectedWriteRevision !== undefined &&
        existing.writeRevision !== input.expectedWriteRevision
      ) {
        return failed('stale')
      }
      if (existing.revision === revision) return { status: 'unchanged', row }
      await tx
        .update(schema.designDirections)
        .set({
          direction,
          revision,
          writeRevision: sql`${schema.designDirections.writeRevision} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(schema.designDirections.id, existing.id))
    } else {
      if (input.expectedWriteRevision !== undefined) return failed('stale')
      await tx.insert(schema.designDirections).values({
        projectId: input.projectId,
        direction,
        revision,
        writeRevision: 1,
      })
    }
    // Direction has its own revision; project metadata revision is untouched so
    // an in-flight generation is invalidated by the direction revision check,
    // not by unrelated project metadata churn.
    return { status: 'updated', row }
  })
}

/**
 * Server-authoritative Design acceptance.
 *
 * A successful stored durable operation is the only artifact authority. The
 * current content, its layout, its direction snapshot and the initial immutable
 * generated version commit in one owner-scoped transaction. Duplicate
 * acceptance returns current state (including later manual edits).
 */
export async function acceptDesignGenerationRow(
  input: AcceptDesignGenerationInput & { ownerId: string },
): Promise<DesignStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')

    const [operation] = await tx
      .select()
      .from(schema.executionOperations)
      .where(
        and(
          eq(schema.executionOperations.id, input.operationId),
          eq(schema.executionOperations.accountId, input.ownerId),
          eq(schema.executionOperations.projectId, input.projectId),
          eq(schema.executionOperations.operationType, 'design.generate-screens'),
          eq(schema.executionOperations.executionMode, 'worker'),
          eq(schema.executionOperations.status, 'succeeded'),
        ),
      )
      .limit(1)
      .for('share')
    if (!operation) return failed('invalid')
    const stored = AiOperationResultPayloadSchema.safeParse(operation.result)
    if (
      !stored.success ||
      stored.data.operationType !== 'design.generate-screens' ||
      stored.data.result.projectId !== row.id
    ) {
      return failed('invalid')
    }
    const payload = stored.data.result

    // Lock order: project -> Spec -> AC -> Direction -> Design artifact.
    const spec = await lockSpecDocument(tx, input.projectId)
    if (!spec) return failed('invalid-transition')
    const ac = await lockAcDocument(tx, input.projectId)
    if (!ac) return failed('invalid-transition')
    const directionRow = await lockDesignDirection(tx, input.projectId)
    const artifact = await lockDesignArtifact(tx, input.projectId)

    if (artifact) {
      const [acceptedVersion] = await tx
        .select({ id: schema.designVersions.id })
        .from(schema.designVersions)
        .where(
          and(
            eq(schema.designVersions.artifactId, artifact.id),
            eq(schema.designVersions.operationId, input.operationId),
          ),
        )
        .limit(1)
      if (acceptedVersion) return { status: 'unchanged', row }
      // No explicit regenerate-all workflow exists: initial generation must
      // never overwrite an existing accepted Design artifact.
      return failed('conflict')
    }
    if (
      input.expectedProjectRevision !== undefined &&
      input.expectedProjectRevision !== row.revision
    ) {
      return failed('stale', 'projectRevision')
    }
    if (
      input.expectedDesignWriteRevision !== undefined &&
      input.expectedDesignWriteRevision !== 0
    ) {
      return failed('stale', 'designWriteRevision')
    }

    const parsedInput = DesignGenerationExecutableInputSchema.safeParse(operation.executableInput)
    if (!parsedInput.success) return failed('invalid')
    const expected = parsedInput.data
    const canvas = row.featureCanvasState
    const wireframeRevision = row.wireframeState?.revision ?? null
    const drift: string[] = []
    if (expected.projectId !== row.id) drift.push('projectId')
    if (expected.expectedProjectRevision !== row.revision) drift.push('projectRevision')
    if (expected.expectedSpecDocumentId !== spec.id) drift.push('specDocumentId')
    if (expected.expectedSpecDocumentRevision !== spec.documentRevision) {
      drift.push('specDocumentRevision')
    }
    if (expected.expectedSpecMeaningfulRevision !== spec.meaningfulRevision) {
      drift.push('specMeaningfulRevision')
    }
    if (expected.expectedSpecWriteRevision !== spec.writeRevision) drift.push('specWriteRevision')
    if (expected.expectedAcDocumentId !== ac.id) drift.push('acDocumentId')
    if (expected.expectedAcRevision !== ac.revision) drift.push('acRevision')
    if (expected.expectedAcWriteRevision !== ac.writeRevision) drift.push('acWriteRevision')
    if (expected.expectedAcSourcePrdRevision !== (ac.sourcePrdRevision ?? '')) {
      drift.push('acSourcePrdRevision')
    }
    if (expected.expectedAcSourceMeaningfulPrdRevision !== (ac.sourceMeaningfulPrdRevision ?? '')) {
      drift.push('acSourceMeaningfulPrdRevision')
    }
    if (expected.expectedFeatureHierarchyRevision !== (canvas?.hierarchyRevision ?? '')) {
      drift.push('featureHierarchyRevision')
    }
    if (expected.expectedWireframeRevision !== wireframeRevision) drift.push('wireframeRevision')
    if (
      !directionRow ||
      expected.designDirectionId !== directionRow.direction.id ||
      expected.designDirectionRevision !== directionRow.revision
    ) {
      drift.push('designDirectionRevision')
    }
    if (drift.length > 0) return failed('stale', drift.join(','))
    const references = ProjectDesignSourceReferencesSchema.safeParse(payload.sourceReferences)
    if (
      !references.success ||
      references.data.specificationDocumentId !== spec.id ||
      references.data.specificationDocumentRevision !== spec.documentRevision ||
      references.data.specificationMeaningfulRevision !== spec.meaningfulRevision ||
      references.data.acceptanceCriteriaDocumentId !== ac.id ||
      references.data.acceptanceCriteriaRevision !== ac.revision ||
      references.data.featureHierarchyRevision !== (canvas?.hierarchyRevision ?? '') ||
      references.data.wireframeRevision !== wireframeRevision ||
      references.data.designDirectionId !== directionRow?.direction.id ||
      references.data.designDirectionRevision !== directionRow?.revision ||
      payload.directionId !== directionRow?.direction.id ||
      payload.directionRevision !== directionRow?.revision
    ) {
      return failed('stale', 'sourceReferences')
    }
    if (!canvas) return failed('invalid')
    const validFeatureIds = new Set(
      canvas.nodes.filter((node) => node.kind !== 'project').map((node) => node.id),
    )
    const validCriterionIds = new Set(ac.criteria.map((criterion) => criterion.id))
    const parsedScreens = DesignScreenSchema.array().safeParse(payload.screens)
    if (!parsedScreens.success || parsedScreens.data.length === 0) return failed('invalid')
    for (const screen of parsedScreens.data) {
      if (screen.featureIds.some((id) => !validFeatureIds.has(id))) return failed('invalid')
      if (screen.acceptanceCriterionIds.some((id) => !validCriterionIds.has(id))) {
        return failed('invalid')
      }
    }
    const screenSet = validateDesignScreenSet(parsedScreens.data)
    if (!screenSet.ok) return failed('invalid')

    const direction = directionRow.direction as ProjectDesignDirection
    const contentScreens = stripDesignLayoutFromScreens(parsedScreens.data)
    const layout = buildInitialDesignLayout(parsedScreens.data)
    for (const screen of parsedScreens.data) {
      if (screen.device) {
        layout.frames[screen.id] = { ...layout.frames[screen.id], device: screen.device }
      }
    }
    const contentRevision = computeDesignContentRevision(contentScreens)
    const versionId = `designver_${row.id}_1`
    const now = new Date()
    const [inserted] = await tx
      .insert(schema.designArtifacts)
      .values({
        projectId: row.id,
        versionId,
        contentRevision,
        writeRevision: 1,
        layoutRevision: 1,
        designDirection: direction,
        sourceReferences: references.data,
        screens: contentScreens,
        layout,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
    if (!inserted) return failed('invalid')
    await tx.insert(schema.designVersions).values({
      projectId: row.id,
      artifactId: inserted.id,
      sequence: 1,
      versionId,
      contentRevision,
      screens: contentScreens,
      designDirection: direction,
      sourceReferences: references.data,
      source: 'generated',
      title: 'Initial design',
      operationId: input.operationId,
      createdAt: now,
    })
    const project = await touchProject(tx, input.projectId)
    if (!project) return failed('stale')
    log.info(
      { projectId: row.id, operationId: input.operationId, screenCount: contentScreens.length },
      'Design generation accepted',
    )
    return { status: 'updated', row: project }
  })
}

function mergedScreens(
  current: readonly DesignScreen[],
  patches: readonly { id: string; html: string }[],
): { ok: true; screens: DesignScreen[] } | { ok: false } {
  const seen = new Set<string>()
  for (const patch of patches) {
    if (seen.has(patch.id)) return { ok: false }
    seen.add(patch.id)
    if (!current.some((screen) => screen.id === patch.id)) return { ok: false }
  }
  const byId = new Map(patches.map((patch) => [patch.id, patch.html]))
  const screens = current.map((screen) => {
    const html = byId.get(screen.id)
    return html === undefined ? screen : { ...screen, html, updatedAt: new Date().toISOString() }
  })
  return { ok: true, screens }
}

async function archiveCurrentContent(
  tx: Transaction,
  artifact: DesignArtifactRow,
  source: 'manual' | 'ai-assisted',
  title?: string,
): Promise<void> {
  const latest = await latestDesignVersion(tx, artifact.id)
  if (latest && latest.contentRevision === artifact.contentRevision) return
  const sequence = await nextDesignVersionSequence(tx, artifact.id)
  const screens = parseStoredDesignScreens(artifact.screens)
  await tx.insert(schema.designVersions).values({
    projectId: artifact.projectId,
    artifactId: artifact.id,
    sequence,
    versionId: artifact.versionId,
    contentRevision: artifact.contentRevision,
    screens,
    designDirection: artifact.designDirection as ProjectDesignDirection,
    sourceReferences: artifact.sourceReferences,
    source: latest ? source : 'generated',
    title: title ?? defaultVersionTitle(latest !== null, sequence),
    createdAt: new Date(),
  })
}

/**
 * Canonical content mutation for one or more frames.
 *
 * Only screen HTML is accepted. Screen identity, layout, direction, source
 * references, history and server-managed revisions are never client-assigned.
 * The previous content is archived as an immutable version exactly like the
 * existing prototype history semantics, then the content version advances.
 */
export async function saveDesignContentRow(
  input: SaveDesignContentInput & { ownerId: string },
): Promise<DesignStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockDesignArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.writeRevision !== input.expectedWriteRevision) return failed('stale')
    if (artifact.versionId !== input.baseVersionId) return failed('stale')

    const current = parseStoredDesignScreens(artifact.screens)
    const merged = mergedScreens(current, input.screens)
    if (!merged.ok) return failed('invalid')
    for (const patch of input.screens) {
      const result = validateDesignScreenHtml(patch.html)
      if (!result.ok) return failed('invalid')
    }
    const screenSet = validateDesignScreenSet(merged.screens)
    if (!screenSet.ok) return failed('invalid')

    await archiveCurrentContent(tx, artifact, 'manual')
    const contentRevision = computeDesignContentRevision(merged.screens)
    const [updated] = await tx
      .update(schema.designArtifacts)
      .set({
        screens: merged.screens,
        contentRevision,
        versionId: nextDesignVersionId(row.id, artifact.versionId),
        writeRevision: sql`${schema.designArtifacts.writeRevision} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.designArtifacts.id, artifact.id),
          eq(schema.designArtifacts.writeRevision, input.expectedWriteRevision),
        ),
      )
      .returning()
    if (!updated) return failed('stale')
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

/**
 * Canonical layout-only mutation: frame positions, preferred device and canvas
 * viewport/selection. It never advances content revision/version, never writes
 * history, never calls AI and never touches project metadata revision.
 */
export async function saveDesignLayoutRow(
  input: SaveDesignLayoutInput & { ownerId: string },
): Promise<DesignStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockDesignArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.layoutRevision !== input.expectedLayoutRevision) return failed('stale')
    const layout = validateLayoutPatch(artifact, {
      ...(input.screens ? { screens: input.screens } : {}),
      ...(input.canvasState !== undefined ? { canvasState: input.canvasState } : {}),
    })
    if (!layout) return failed('invalid')
    const [updated] = await tx
      .update(schema.designArtifacts)
      .set({
        layout,
        layoutRevision: sql`${schema.designArtifacts.layoutRevision} + 1`,
      })
      .where(
        and(
          eq(schema.designArtifacts.id, artifact.id),
          eq(schema.designArtifacts.layoutRevision, input.expectedLayoutRevision),
        ),
      )
      .returning()
    return updated ? { status: 'updated', row } : failed('stale')
  })
}

export async function createDesignVersionRow(
  input: CreateDesignVersionInput & { ownerId: string },
): Promise<DesignStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockDesignArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.writeRevision !== input.expectedWriteRevision) return failed('stale')
    const latest = await latestDesignVersion(tx, artifact.id)
    if (latest && latest.contentRevision === artifact.contentRevision) {
      return { status: 'unchanged', row }
    }
    const sequence = await nextDesignVersionSequence(tx, artifact.id)
    await tx.insert(schema.designVersions).values({
      projectId: artifact.projectId,
      artifactId: artifact.id,
      sequence,
      versionId: artifact.versionId,
      contentRevision: artifact.contentRevision,
      screens: parseStoredDesignScreens(artifact.screens),
      designDirection: artifact.designDirection as ProjectDesignDirection,
      sourceReferences: artifact.sourceReferences,
      source: input.source,
      title: input.title ?? defaultVersionTitle(latest !== null, sequence),
    })
    return { status: 'updated', row }
  })
}

/**
 * Applies an existing Design Assistant proposal through the canonical mutation
 * boundary. The proposal's base content version and the expected write revision
 * must still match; only its target screen is replaced after HTML validation.
 */
export async function applyDesignProposalRow(
  input: ApplyDesignProposalInput & { ownerId: string },
): Promise<DesignStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockDesignArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.writeRevision !== input.expectedWriteRevision) return failed('stale')
    if (artifact.versionId !== input.baseVersionId) return failed('stale')
    const current = parseStoredDesignScreens(artifact.screens)
    if (!current.some((screen) => screen.id === input.screenId)) return failed('invalid')
    const validation = validateDesignScreenHtml(input.html)
    if (!validation.ok) return failed('invalid')
    const merged = mergedScreens(current, [{ id: input.screenId, html: input.html }])
    if (!merged.ok) return failed('invalid')
    const screenSet = validateDesignScreenSet(merged.screens)
    if (!screenSet.ok) return failed('invalid')

    await archiveCurrentContent(tx, artifact, 'manual', 'Before AI edit')
    const contentRevision = computeDesignContentRevision(merged.screens)
    const [updated] = await tx
      .update(schema.designArtifacts)
      .set({
        screens: merged.screens,
        contentRevision,
        versionId: nextDesignVersionId(row.id, artifact.versionId),
        writeRevision: sql`${schema.designArtifacts.writeRevision} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(schema.designArtifacts.id, artifact.id))
      .returning()
    if (!updated) return failed('stale')
    let project = await touchProject(tx, input.projectId)
    if (!project) return failed('stale')
    const assistant = parseStoredAssistantState(row)
    if (assistant?.designProposals?.some((proposal) => proposal.id === input.proposalId)) {
      const nextAssistant = AssistantWorkspaceStateSchema.parse({
        ...assistant,
        designProposals: assistant.designProposals.map((proposal) =>
          proposal.id === input.proposalId ? { ...proposal, status: 'applied' as const } : proposal,
        ),
      })
      const [withAssistant] = await tx
        .update(schema.projects)
        .set({
          assistantState: nextAssistant,
          assistantWriteRevision: sql`${schema.projects.assistantWriteRevision} + 1`,
        })
        .where(eq(schema.projects.id, input.projectId))
        .returning()
      if (withAssistant) project = withAssistant
    }
    return { status: 'updated', row: project }
  })
}

/**
 * Restores an immutable historical content snapshot as a new current version.
 * Historical content, direction and provenance are restored verbatim; layout is
 * reconciled by stable screen id so newer presentation survives.
 */
export async function restoreDesignVersionRow(
  input: RestoreDesignVersionInput & { ownerId: string },
): Promise<DesignStoreResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return failed('not-found')
    if (row.lifecycle === 'archived') return failed('archived')
    if (row.planningStage !== 'workspace') return failed('invalid-transition')
    const artifact = await lockDesignArtifact(tx, input.projectId)
    if (!artifact) return failed('not-found')
    if (artifact.writeRevision !== input.expectedWriteRevision) return failed('stale')
    const [version] = await tx
      .select()
      .from(schema.designVersions)
      .where(
        and(
          eq(schema.designVersions.id, input.versionId),
          eq(schema.designVersions.artifactId, artifact.id),
          eq(schema.designVersions.projectId, input.projectId),
        ),
      )
      .limit(1)
    if (!version) return failed('not-found')
    const screens = parseStoredDesignScreens(version.screens)
    for (const screen of screens) {
      const validation = validateDesignScreenHtml(screen.html ?? '')
      if (!validation.ok) return failed('invalid')
    }
    const screenSet = validateDesignScreenSet(screens)
    if (!screenSet.ok) return failed('invalid')

    const currentLayout = parseStoredDesignLayout(artifact.layout)
    const layout = reconcileDesignLayout(screens, currentLayout)
    const contentRevision = computeDesignContentRevision(screens)

    let sequence = await nextDesignVersionSequence(tx, artifact.id)
    const latest = await latestDesignVersion(tx, artifact.id)
    if (!latest || latest.contentRevision !== artifact.contentRevision) {
      await tx.insert(schema.designVersions).values({
        projectId: artifact.projectId,
        artifactId: artifact.id,
        sequence,
        versionId: artifact.versionId,
        contentRevision: artifact.contentRevision,
        screens: parseStoredDesignScreens(artifact.screens),
        designDirection: artifact.designDirection as ProjectDesignDirection,
        sourceReferences: artifact.sourceReferences,
        source: 'manual',
        title: 'Before restore',
      })
      sequence += 1
    }
    const nextVersionId = nextDesignVersionId(row.id, artifact.versionId)
    await tx.insert(schema.designVersions).values({
      projectId: artifact.projectId,
      artifactId: artifact.id,
      sequence,
      versionId: nextVersionId,
      contentRevision,
      screens,
      designDirection: version.designDirection as ProjectDesignDirection,
      sourceReferences: version.sourceReferences,
      source: 'restored',
      title: `Restored ${version.title}`.slice(0, 200),
      restoredFromVersionId: version.id,
    })
    const [updated] = await tx
      .update(schema.designArtifacts)
      .set({
        screens,
        contentRevision,
        versionId: nextVersionId,
        writeRevision: sql`${schema.designArtifacts.writeRevision} + 1`,
        designDirection: version.designDirection as ProjectDesignDirection,
        sourceReferences: version.sourceReferences,
        layout,
        updatedAt: new Date(),
      })
      .where(eq(schema.designArtifacts.id, artifact.id))
      .returning()
    if (!updated) return failed('stale')
    const project = await touchProject(tx, input.projectId)
    return project ? { status: 'updated', row: project } : failed('stale')
  })
}

export async function listDesignVersionRows(
  ownerId: string,
  projectId: string,
  limit = 100,
): Promise<
  | { ok: true; versions: ReturnType<typeof toDesignHistoryEntry>[] }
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
  const [artifact] = await getDatabase()
    .select()
    .from(schema.designArtifacts)
    .where(eq(schema.designArtifacts.projectId, projectId))
    .limit(1)
  if (!artifact) return { ok: true, versions: [] }
  const rows = await getDatabase()
    .select()
    .from(schema.designVersions)
    .where(eq(schema.designVersions.artifactId, artifact.id))
    .orderBy(asc(schema.designVersions.sequence))
    .limit(Math.min(Math.max(limit, 1), 100))
  const layout = parseStoredDesignLayout(artifact.layout)
  return { ok: true, versions: rows.map((row) => toDesignHistoryEntry(row, layout)) }
}

export async function getDesignVersionRow(
  ownerId: string,
  projectId: string,
  versionId: string,
): Promise<
  | { ok: true; version: ReturnType<typeof toDesignHistoryEntry> }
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
  const [version] = await getDatabase()
    .select()
    .from(schema.designVersions)
    .where(
      and(eq(schema.designVersions.id, versionId), eq(schema.designVersions.projectId, projectId)),
    )
    .limit(1)
  if (!version) return { ok: false, reason: 'not-found' }
  const [artifact] = await getDatabase()
    .select()
    .from(schema.designArtifacts)
    .where(eq(schema.designArtifacts.projectId, projectId))
    .limit(1)
  const layout = artifact ? parseStoredDesignLayout(artifact.layout) : null
  return { ok: true, version: toDesignHistoryEntry(version, layout) }
}

/** Composes the current artifact with layout already merged for display. */
export function composeDesignScreensForDisplay(
  screens: readonly DesignScreen[],
  layout: DesignLayoutState,
): DesignScreen[] {
  return applyDesignLayoutToScreens(screens, layout)
}

/** Persists a resolved direction during operation registration. */
export async function persistDesignDirection(input: {
  ownerId: string
  projectId: string
  direction: ProjectDesignDirection
}): Promise<
  | { ok: true; direction: ProjectDesignDirection; revision: string }
  | { ok: false; reason?: ProjectMutationFailureReason }
> {
  const result = await saveDesignDirectionRow({
    ownerId: input.ownerId,
    projectId: input.projectId,
    direction: input.direction,
  })
  if (result.status === 'failed') return { ok: false, reason: result.reason }
  return {
    ok: true,
    direction: input.direction,
    revision: computeDesignDirectionRevision(input.direction),
  }
}

/** Owner-scoped direction lookup used by operations and the worker. */
export async function loadCanonicalDesignDirection(
  projectId: string,
): Promise<ProjectDesignDirection | null> {
  const row = await loadDesignDirection(projectId)
  return row ? (row.direction as ProjectDesignDirection) : null
}

export { extractDesignLayoutFromScreens }
