import '@tanstack/react-start/server-only'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDatabase, type SpecenterDatabase } from '@/db'
import * as schema from '@/db/schema'
import { ARTIFACT_DISPLAY_LABELS } from '@/lib/artifact-display'
import {
  extractPlainText,
  extractTocHeadings,
  extractTopLevelSectionHeadings,
  stripSectionNumber,
} from '@/features/prd/domain/document-identity'
import { validatePrdDocument } from '@/features/prd/domain/document-validation'
import { AcWorkspaceStateSchema, AcceptanceCriterionSchema } from '@/schemas/ac'
import type { AcVersion, AcWorkspaceState } from '@/schemas/ac'
import type { PrdDocument, PrdSectionMapping, PrdVersion } from '@/schemas/prd'
import { PrdJsonNodeSchema, PrdSectionMappingSchema } from '@/schemas/prd'
import {
  DesignHistoryEntrySchema,
  DesignLayoutStateSchema,
  DesignScreenSchema,
  ProjectDesignDirectionSchema,
  ProjectDesignSourceReferencesSchema,
} from '@/schemas/design'
import type {
  DesignHistoryEntry,
  DesignLayoutState,
  DesignScreen,
  ProjectDesignArtifact,
  ProjectDesignDirection,
  ProjectDesignSourceReferences,
} from '@/schemas/design'
import type {
  CanonicalProjectRecord,
  ProjectAcceptanceCriterionPreview,
  ProjectMainPreview,
  ProjectTaskGraphPreview,
} from '@/schemas/project'
import {
  ImplementationTaskSchema,
  TaskImplementationStatusSchema,
  TaskNodePositionSchema,
  TaskPhaseSchema,
  TaskViewIdCompatSchema,
  TaskViewportSchema,
  TaskWorkspaceSourceSchema,
  TaskWorkspaceStateSchema,
  ProjectBuildSourceReferencesSchema,
  type ImplementationTask,
  TASK_LAYOUT_VERSION,
  type ProjectBuildSourceReferences,
  type TaskImplementationStatus,
  type TaskNodePosition,
  type TaskPhase,
  type TaskVersion,
  type TaskViewport,
  type TaskWorkspaceSource,
  type TaskWorkspaceState,
} from '@/schemas/task'
import { computeStackRevision } from '@/schemas/tech-stack'
import {
  computeBuildSourceFingerprint,
  buildSourceNeedsReview,
} from '@/features/tasks/domain/content-revision'
import { resolveDesignApplicability } from '@/features/projects/domain/artifact-availability'
import { applyDesignLayoutToScreens } from '@/features/design/domain/artifact-layout'
import { computeDesignDirectionRevision } from '@/features/design/domain/content-revision'
import { parseStoredAssistantState, toProjectRecord } from './records'
import type { ProjectRow } from './store'

export type PrdDocumentRow = typeof schema.prdDocuments.$inferSelect
export type PrdVersionRow = typeof schema.prdVersions.$inferSelect
export type AcDocumentRow = typeof schema.acDocuments.$inferSelect
export type AcVersionRow = typeof schema.acVersions.$inferSelect
export type DesignArtifactRow = typeof schema.designArtifacts.$inferSelect
export type DesignVersionRow = typeof schema.designVersions.$inferSelect
export type DesignDirectionRow = typeof schema.designDirections.$inferSelect
export type TaskArtifactRow = typeof schema.taskArtifacts.$inferSelect
export type TaskVersionRow = typeof schema.taskVersions.$inferSelect

type ReadDb = Pick<SpecenterDatabase, 'select'>

const DEFERRED_PRD_CONVERSATION_ID = 'conv_prd_deferred'
const DEFERRED_AC_CONVERSATION_ID = 'conv_ac_deferred'

/** Derived library preview from canonical Spec content. */
export function deriveSpecMainPreview(content: PrdDocument['content']): ProjectMainPreview {
  const headings = extractTocHeadings(content)
  const topLevel = extractTopLevelSectionHeadings(headings)
  const firstParagraph = (content.content ?? []).find(
    (node) => node.type === 'paragraph' && extractPlainText(node).trim().length > 0,
  )
  const excerpt = firstParagraph
    ? extractPlainText(firstParagraph).trim().slice(0, 140)
    : headings[1]?.text
  return {
    kind: 'prd',
    documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
    overviewHeading: stripSectionNumber(headings[0]?.text ?? 'Product overview'),
    ...(headings[1] ? { secondaryHeading: stripSectionNumber(headings[1].text) } : {}),
    featureItems: topLevel.slice(0, 4).map((section) => section.label),
    ...(excerpt ? { guidanceText: excerpt } : {}),
  }
}

/** Derived acceptance preview from the first canonical criterion. */
export function deriveAcceptancePreview(
  criteria: readonly unknown[],
): ProjectAcceptanceCriterionPreview | null {
  const first = AcceptanceCriterionSchema.safeParse(criteria[0])
  if (!first.success) return null
  return {
    code: first.data.displayId || first.data.id,
    title: first.data.title,
    givenText: first.data.givenText,
    whenText: first.data.whenText,
    thenText: first.data.thenText,
  }
}

export function parseStoredSpecContent(value: unknown): PrdDocument['content'] {
  const parsed = PrdJsonNodeSchema.safeParse(value)
  if (!parsed.success) {
    throw new Error('Stored Spec document content is invalid')
  }
  const result = validatePrdDocument(parsed.data)
  if (!result.ok) {
    throw new Error('Stored Spec document content is invalid')
  }
  return result.value
}

export function parseStoredSectionMappings(value: unknown): PrdSectionMapping[] {
  const parsed = PrdSectionMappingSchema.array().safeParse(value)
  if (!parsed.success) {
    throw new Error('Stored Spec section mappings are invalid')
  }
  return parsed.data
}

export function toPrdDocument(row: PrdDocumentRow): PrdDocument {
  return {
    id: row.id,
    projectId: row.projectId,
    documentRevision: row.documentRevision,
    meaningfulRevision: row.meaningfulRevision,
    content: parseStoredSpecContent(row.content),
    sectionMappings: parseStoredSectionMappings(row.sectionMappings),
    sourceDiscoveryRevision: row.sourceDiscoveryRevision,
    sourceStackRevision: row.sourceStackRevision,
    sourceFeatureRevision: row.sourceFeatureRevision,
    ...(row.acknowledgedContextRevision
      ? { acknowledgedContextRevision: row.acknowledgedContextRevision }
      : {}),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toPrdVersion(row: PrdVersionRow): PrdVersion {
  return {
    id: row.id,
    documentId: row.documentId,
    projectId: row.projectId,
    revision: row.revision,
    meaningfulRevision: row.meaningfulRevision,
    content: parseStoredSpecContent(row.content),
    sectionMappings: parseStoredSectionMappings(row.sectionMappings),
    source: row.source,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    ...(row.restoredFromVersionId ? { restoredFromVersionId: row.restoredFromVersionId } : {}),
  }
}

export function toAcVersion(row: AcVersionRow): AcVersion {
  return {
    id: row.id,
    projectId: row.projectId,
    revision: row.revision,
    criteria: AcceptanceCriterionSchema.array().parse(row.criteria),
    document: row.document ?? null,
    source: row.source,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    sourcePrdRevision: row.sourcePrdRevision ?? null,
    sourceFeatureRevision: row.sourceFeatureRevision ?? null,
    ...(row.nextDisplayNumber !== null ? { nextDisplayNumber: row.nextDisplayNumber } : {}),
  }
}

export function toAcWorkspaceState(
  row: AcDocumentRow,
  versions: readonly AcVersionRow[],
): AcWorkspaceState {
  const parsed = AcWorkspaceStateSchema.parse({
    projectId: row.projectId,
    revision: row.revision,
    criteria: AcceptanceCriterionSchema.array().parse(row.criteria),
    document: row.document ?? null,
    versions: versions.map(toAcVersion),
    conversations: [],
    activeConversationId: DEFERRED_AC_CONVERSATION_ID,
    source: row.source,
    nextDisplayNumber: row.nextDisplayNumber,
    partialGeneration: row.partialGeneration ?? null,
  })
  return parsed
}

export function parseStoredDesignDirection(value: unknown): ProjectDesignDirection {
  const parsed = ProjectDesignDirectionSchema.safeParse(value)
  if (!parsed.success) throw new Error('Stored Design Direction is invalid')
  return parsed.data
}

export function parseStoredDesignScreens(value: unknown): DesignScreen[] {
  const parsed = DesignScreenSchema.array().safeParse(value)
  if (!parsed.success) throw new Error('Stored Design screens are invalid')
  return parsed.data
}

export function parseStoredDesignLayout(value: unknown): DesignLayoutState {
  const parsed = DesignLayoutStateSchema.safeParse(value)
  if (!parsed.success) throw new Error('Stored Design layout is invalid')
  return parsed.data
}

export function parseStoredDesignSourceReferences(value: unknown): ProjectDesignSourceReferences {
  const parsed = ProjectDesignSourceReferencesSchema.safeParse(value)
  if (!parsed.success) throw new Error('Stored Design source references are invalid')
  return parsed.data
}

/** Immutable historical Design content projected for the existing history UI. */
export function toDesignHistoryEntry(
  row: DesignVersionRow,
  currentLayout?: DesignLayoutState | null,
): DesignHistoryEntry {
  return DesignHistoryEntrySchema.parse({
    id: row.id,
    versionId: row.versionId,
    title: row.title,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
    screens: applyDesignLayoutToScreens(
      parseStoredDesignScreens(row.screens),
      currentLayout ?? null,
    ),
    sourceReferences: parseStoredDesignSourceReferences(row.sourceReferences),
    designDirection: parseStoredDesignDirection(row.designDirection),
  })
}

/** Composes the current canonical Design artifact for the existing UI shape. */
export function toDesignArtifact(
  row: DesignArtifactRow,
  versions: readonly DesignVersionRow[],
): ProjectDesignArtifact {
  const layout = parseStoredDesignLayout(row.layout)
  return {
    id: row.id,
    projectId: row.projectId,
    versionId: row.versionId,
    sourceReferences: parseStoredDesignSourceReferences(row.sourceReferences),
    designDirection: parseStoredDesignDirection(row.designDirection),
    screens: applyDesignLayoutToScreens(parseStoredDesignScreens(row.screens), layout),
    ...(layout.canvasState !== undefined ? { canvasState: layout.canvasState } : {}),
    history: versions.map((version) => toDesignHistoryEntry(version, layout)),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toDesignDirection(row: DesignDirectionRow): ProjectDesignDirection {
  return parseStoredDesignDirection(row.direction)
}

/**
 * Honest derived review state: the current Design content references a Spec,
 * AC, Feature Canvas or Direction state that no longer matches.
 * It never rewrites or deletes existing Design content.
 */
export function deriveDesignNeedsReview(input: {
  artifact: DesignArtifactRow | null
  specDocument: PrdDocumentRow | null
  acDocument: AcDocumentRow | null
  project: ProjectRow
  direction: DesignDirectionRow | null
}): boolean {
  if (!input.artifact) return false
  const references = parseStoredDesignSourceReferences(input.artifact.sourceReferences)
  if (!input.specDocument || !input.acDocument) return true
  if (
    references.specificationDocumentRevision &&
    references.specificationDocumentRevision !== input.specDocument.documentRevision
  ) {
    return true
  }
  if (
    references.specificationMeaningfulRevision &&
    references.specificationMeaningfulRevision !== input.specDocument.meaningfulRevision
  ) {
    return true
  }
  if (
    references.acceptanceCriteriaRevision &&
    references.acceptanceCriteriaRevision !== input.acDocument.revision
  ) {
    return true
  }
  const hierarchyRevision = input.project.featureCanvasState?.hierarchyRevision
  if (
    references.featureHierarchyRevision &&
    hierarchyRevision &&
    references.featureHierarchyRevision !== hierarchyRevision
  ) {
    return true
  }
  const directionRevision = input.direction
    ? computeDesignDirectionRevision(toDesignDirection(input.direction))
    : undefined
  if (
    references.designDirectionRevision &&
    directionRevision &&
    references.designDirectionRevision !== directionRevision
  ) {
    return true
  }
  return false
}

export interface WorkspaceArtifactRows {
  prdDocument: PrdDocumentRow | null
  prdVersions: PrdVersionRow[]
  acDocument: AcDocumentRow | null
  acVersions: AcVersionRow[]
  designArtifact: DesignArtifactRow | null
  designVersions: DesignVersionRow[]
  designDirection: DesignDirectionRow | null
  taskArtifact: TaskArtifactRow | null
  taskVersions: TaskVersionRow[]
  /** Presentation-only phase projection for library listings (no task content). */
  taskPreviewPhases?: TaskPhase[] | null
}

export async function loadSpecDocument(
  projectId: string,
  db: ReadDb = getDatabase(),
): Promise<PrdDocumentRow | null> {
  const [row] = await db
    .select()
    .from(schema.prdDocuments)
    .where(eq(schema.prdDocuments.projectId, projectId))
    .limit(1)
  return row ?? null
}

export async function loadSpecVersions(
  documentId: string,
  options: { limit?: number; db?: ReadDb } = {},
): Promise<PrdVersionRow[]> {
  const db = options.db ?? getDatabase()
  const query = db
    .select()
    .from(schema.prdVersions)
    .where(eq(schema.prdVersions.documentId, documentId))
    .orderBy(asc(schema.prdVersions.sequence))
  return options.limit ? query.limit(options.limit) : query
}

export async function loadAcDocument(
  projectId: string,
  db: ReadDb = getDatabase(),
): Promise<AcDocumentRow | null> {
  const [row] = await db
    .select()
    .from(schema.acDocuments)
    .where(eq(schema.acDocuments.projectId, projectId))
    .limit(1)
  return row ?? null
}

export async function loadAcVersions(
  acDocumentId: string,
  options: { limit?: number; db?: ReadDb } = {},
): Promise<AcVersionRow[]> {
  const db = options.db ?? getDatabase()
  const query = db
    .select()
    .from(schema.acVersions)
    .where(eq(schema.acVersions.acDocumentId, acDocumentId))
    .orderBy(asc(schema.acVersions.sequence))
  return options.limit ? query.limit(options.limit) : query
}

export async function loadDesignDirection(
  projectId: string,
  db: ReadDb = getDatabase(),
): Promise<DesignDirectionRow | null> {
  const [row] = await db
    .select()
    .from(schema.designDirections)
    .where(eq(schema.designDirections.projectId, projectId))
    .limit(1)
  return row ?? null
}

export async function loadDesignArtifact(
  projectId: string,
  db: ReadDb = getDatabase(),
): Promise<DesignArtifactRow | null> {
  const [row] = await db
    .select()
    .from(schema.designArtifacts)
    .where(eq(schema.designArtifacts.projectId, projectId))
    .limit(1)
  return row ?? null
}

export async function loadDesignVersions(
  artifactId: string,
  options: { limit?: number; db?: ReadDb } = {},
): Promise<DesignVersionRow[]> {
  const db = options.db ?? getDatabase()
  const query = db
    .select()
    .from(schema.designVersions)
    .where(eq(schema.designVersions.artifactId, artifactId))
    .orderBy(asc(schema.designVersions.sequence))
  return options.limit ? query.limit(options.limit) : query
}

export async function loadTaskArtifact(
  projectId: string,
  db: ReadDb = getDatabase(),
): Promise<TaskArtifactRow | null> {
  const [row] = await db
    .select()
    .from(schema.taskArtifacts)
    .where(eq(schema.taskArtifacts.projectId, projectId))
    .limit(1)
  return row ?? null
}

export async function loadTaskVersions(
  artifactId: string,
  options: { limit?: number; db?: ReadDb } = {},
): Promise<TaskVersionRow[]> {
  const db = options.db ?? getDatabase()
  const query = db
    .select()
    .from(schema.taskVersions)
    .where(eq(schema.taskVersions.artifactId, artifactId))
    .orderBy(asc(schema.taskVersions.sequence))
  return options.limit ? query.limit(options.limit) : query
}

export async function loadWorkspaceArtifacts(
  projectId: string,
  options: { includeVersions?: boolean; db?: ReadDb } = {},
): Promise<WorkspaceArtifactRows> {
  const db = options.db ?? getDatabase()
  const [prdDocument, acDocument, designArtifact, designDirection, taskArtifact] =
    await Promise.all([
      loadSpecDocument(projectId, db),
      loadAcDocument(projectId, db),
      loadDesignArtifact(projectId, db),
      loadDesignDirection(projectId, db),
      loadTaskArtifact(projectId, db),
    ])
  const includeVersions = options.includeVersions ?? true
  const [prdVersions, acVersions, designVersions, taskVersions] = await Promise.all([
    includeVersions && prdDocument
      ? loadSpecVersions(prdDocument.id, { db })
      : Promise.resolve([] as PrdVersionRow[]),
    includeVersions && acDocument
      ? loadAcVersions(acDocument.id, { db })
      : Promise.resolve([] as AcVersionRow[]),
    includeVersions && designArtifact
      ? loadDesignVersions(designArtifact.id, { db })
      : Promise.resolve([] as DesignVersionRow[]),
    includeVersions && taskArtifact
      ? loadTaskVersions(taskArtifact.id, { db })
      : Promise.resolve([] as TaskVersionRow[]),
  ])
  return {
    prdDocument,
    prdVersions,
    acDocument,
    acVersions,
    designArtifact,
    designVersions,
    designDirection,
    taskArtifact,
    taskVersions,
  }
}

const EMPTY_CLI_STATE = {
  status: 'disconnected',
  lastEventId: null,
  lastSequence: 0,
  failureMessage: null,
  incomingNotice: null,
} as const

export function parseStoredBuildTasks(value: unknown): ImplementationTask[] {
  const parsed = ImplementationTaskSchema.array().safeParse(value)
  if (!parsed.success) throw new Error('Stored Build tasks are invalid')
  return parsed.data
}

export function parseStoredBuildPhases(value: unknown): TaskPhase[] {
  const parsed = TaskPhaseSchema.array().safeParse(value)
  if (!parsed.success) throw new Error('Stored Build phases are invalid')
  return parsed.data
}

export function parseStoredBuildPositions(value: unknown): Record<string, TaskNodePosition> {
  const parsed = z.record(z.string(), TaskNodePositionSchema).safeParse(value)
  if (!parsed.success) throw new Error('Stored Build positions are invalid')
  return parsed.data
}

export function parseStoredBuildViewport(value: unknown): TaskViewport {
  const parsed = TaskViewportSchema.safeParse(value)
  if (!parsed.success) throw new Error('Stored Build viewport is invalid')
  return parsed.data
}

export function parseStoredBuildKanbanOrder(
  value: unknown,
): Record<TaskImplementationStatus, string[]> {
  const parsed = z.record(TaskImplementationStatusSchema, z.array(z.string())).safeParse(value)
  if (!parsed.success) throw new Error('Stored Build board ordering is invalid')
  return {
    'To do': parsed.data['To do'] ?? [],
    'In progress': parsed.data['In progress'] ?? [],
    'In review': parsed.data['In review'] ?? [],
    Done: parsed.data.Done ?? [],
  }
}

export function parseStoredBuildSourceReferences(value: unknown): ProjectBuildSourceReferences {
  const parsed = ProjectBuildSourceReferencesSchema.safeParse(value)
  if (!parsed.success) throw new Error('Stored Build source references are invalid')
  return parsed.data
}

/** UI-facing source fingerprint derived from exact canonical provenance. */
export function sourceFromBuildReferences(
  references: ProjectBuildSourceReferences,
  extra: { generationOperationId?: string | null; generatedAt?: string | null } = {},
): TaskWorkspaceSource {
  return TaskWorkspaceSourceSchema.parse({
    prdRevision: references.specificationDocumentRevision,
    acRevision: references.acceptanceCriteriaRevision,
    featureRevision: references.featureHierarchyRevision,
    stackRevision: references.techStackRevision,
    ...(references.designVersionId ? { designRevision: references.designVersionId } : {}),
    ...(extra.generationOperationId !== undefined
      ? { generationOperationId: extra.generationOperationId }
      : {}),
    ...(extra.generatedAt !== undefined ? { generatedAt: extra.generatedAt } : {}),
  })
}

/** Immutable historical Build plan projected for the existing history UI. */
export function toTaskVersion(row: TaskVersionRow): TaskVersion {
  return {
    id: row.id,
    label: row.title,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
    planRevision: row.planRevision,
    tasks: parseStoredBuildTasks(row.tasks),
    positions: parseStoredBuildPositions(row.positions),
    phases: parseStoredBuildPhases(row.phases),
    workspaceSource: sourceFromBuildReferences(
      parseStoredBuildSourceReferences(row.sourceReferences),
    ),
    ...(row.restoredFromVersionId ? { restoredFromVersionId: row.restoredFromVersionId } : {}),
    sequence: row.sequence,
  }
}

/** Current upstream source fingerprint for a project's Build plan. */
export function deriveCurrentBuildSource(input: {
  specDocument: PrdDocumentRow | null
  acDocument: AcDocumentRow | null
  project: ProjectRow
  designArtifact: DesignArtifactRow | null
}): TaskWorkspaceSource {
  const designApplicable = resolveDesignApplicability(input.project) === 'applicable'
  return TaskWorkspaceSourceSchema.parse({
    prdRevision: input.specDocument?.documentRevision ?? '',
    acRevision: input.acDocument?.revision ?? '',
    featureRevision: input.project.featureCanvasState?.hierarchyRevision ?? '',
    stackRevision: input.project.techStackDraft
      ? computeStackRevision({
          architectureMode: input.project.techStackDraft.architectureMode,
          categories: input.project.techStackDraft.categories,
          selections: input.project.techStackDraft.selections,
          customTechnologies: input.project.techStackDraft.customTechnologies,
        })
      : '',
    ...(designApplicable && input.designArtifact
      ? { designRevision: input.designArtifact.versionId }
      : {}),
  })
}

/**
 * Honest derived Build review state: the plan captured upstream revisions that
 * no longer match. Acknowledgment hides the indicator for the exact current
 * sources but never rewrites captured provenance. It is never destructive.
 */
export function deriveBuildNeedsReview(input: {
  artifact: TaskArtifactRow | null
  specDocument: PrdDocumentRow | null
  acDocument: AcDocumentRow | null
  project: ProjectRow
  designArtifact: DesignArtifactRow | null
}): { needsReview: boolean; currentSource: TaskWorkspaceSource } | null {
  if (!input.artifact) return null
  const references = parseStoredBuildSourceReferences(input.artifact.sourceReferences)
  const currentSource = deriveCurrentBuildSource(input)
  const mismatch = buildSourceNeedsReview(
    {
      specificationMeaningfulRevision: references.specificationMeaningfulRevision,
      acceptanceCriteriaRevision: references.acceptanceCriteriaRevision,
      featureHierarchyRevision: references.featureHierarchyRevision,
      techStackRevision: references.techStackRevision,
      ...(references.designVersionId ? { designVersionId: references.designVersionId } : {}),
    },
    {
      prdMeaningfulRevision: input.specDocument?.meaningfulRevision ?? '',
      acRevision: input.acDocument?.revision ?? '',
      featureRevision: input.project.featureCanvasState?.hierarchyRevision ?? '',
      stackRevision: currentSource.stackRevision,
      ...(currentSource.designRevision ? { designVersionId: currentSource.designRevision } : {}),
    },
  )
  const acknowledged =
    input.artifact.reviewAcknowledgedRevision === computeBuildSourceFingerprint(currentSource)
  return { needsReview: mismatch && !acknowledged, currentSource }
}

/** Composes the canonical Build artifact into the existing UI workspace shape. */
export function composeTaskWorkspace(
  row: TaskArtifactRow,
  versions: readonly TaskVersionRow[],
): TaskWorkspaceState {
  const tasks = parseStoredBuildTasks(row.tasks)
  const phases = parseStoredBuildPhases(row.phases)
  const positions = parseStoredBuildPositions(row.positions)
  const viewport = parseStoredBuildViewport(row.viewport)
  const kanbanOrder = parseStoredBuildKanbanOrder(row.kanbanOrder)
  const references = parseStoredBuildSourceReferences(row.sourceReferences)
  const generatedVersion = versions.find((version) => version.source === 'generated')
  return TaskWorkspaceStateSchema.parse({
    projectId: row.projectId,
    artifactId: `tasks:${row.projectId}`,
    planRevision: row.planRevision,
    progressRevision: row.progressRevision,
    nextDisplayNumber: row.nextDisplayNumber,
    tasks,
    phases,
    positions,
    // Only the current layout was ever written to the database; without this
    // every load would be treated as an old one and lose the saved view.
    layoutVersion: TASK_LAYOUT_VERSION,
    viewport,
    viewportInitialized: row.viewportInitialized,
    selectedTaskId: row.selectedTaskId,
    activeView: TaskViewIdCompatSchema.parse(row.activeView),
    kanbanOrder,
    source: sourceFromBuildReferences(references, {
      generationOperationId: generatedVersion?.operationId ?? null,
      generatedAt: generatedVersion?.createdAt.toISOString() ?? null,
    }),
    conversations: [],
    activeConversationId: null,
    proposals: [],
    versions: versions.map(toTaskVersion),
    cli: EMPTY_CLI_STATE,
    processedEventIds: [],
    updatedAt: row.updatedAt.toISOString(),
    planWriteRevision: row.planWriteRevision,
    progressWriteRevision: row.progressWriteRevision,
    layoutRevision: row.layoutRevision,
  })
}

/** Honest library miniature derived from the canonical phase structure. */
export function deriveTaskGraphPreview(
  phases: readonly TaskPhase[],
): ProjectTaskGraphPreview | null {
  if (phases.length === 0) return null
  const ordered = [...phases].sort((left, right) => left.order - right.order)
  const titles = ordered.map((phase) => phase.title)
  const verification = titles.find((title) => /verif|test|integrat/i.test(title))
  return {
    rootLabel: titles[0]!,
    leftLabel: titles[1] ?? titles[0]!,
    rightLabel: titles[2] ?? titles[titles.length - 1]!,
    outcomeLabel: verification ?? titles[titles.length - 1]!,
  }
}

export interface WorkspaceDownstreamStatus {
  acNeedsReview: boolean
  affectedRequirementIds: string[]
  lastAcSyncedPrdRevision?: string
  acknowledgedPrdRevision?: string
  tasksNeedsReview?: boolean
  lastTasksSyncedAcRevision?: string
}

/** Canonical P08-owned downstream freshness fields, derived from persisted state. */
export function deriveWorkspaceDownstreamStatus(
  prdDocument: PrdDocumentRow | null,
  acDocument: AcDocumentRow | null,
): WorkspaceDownstreamStatus {
  if (!prdDocument || !acDocument) {
    return { acNeedsReview: false, affectedRequirementIds: [] }
  }
  const acNeedsReview =
    acDocument.sourceMeaningfulPrdRevision !== null &&
    acDocument.sourceMeaningfulPrdRevision !== prdDocument.meaningfulRevision
  return {
    acNeedsReview,
    affectedRequirementIds: [...acDocument.affectedRequirementIds],
    ...(acDocument.sourcePrdRevision
      ? { lastAcSyncedPrdRevision: acDocument.sourcePrdRevision }
      : {}),
    ...(acDocument.acknowledgedPrdRevision
      ? { acknowledgedPrdRevision: acDocument.acknowledgedPrdRevision }
      : {}),
  }
}

/**
 * Composes the canonical project record with migrated Spec/AC responsibilities.
 * Historical versions are included only for detail responses.
 */
export function composeWorkspaceProject(
  row: ProjectRow,
  artifacts: WorkspaceArtifactRows,
  options: { includeWorkspaceStates?: boolean } = {},
): CanonicalProjectRecord {
  const includeWorkspaceStates = options.includeWorkspaceStates ?? true
  const base = toProjectRecord(row)
  const assistant = parseStoredAssistantState(row)
  const prdDocument = artifacts.prdDocument ? toPrdDocument(artifacts.prdDocument) : null
  const prdWorkspaceState =
    includeWorkspaceStates && prdDocument
      ? {
          document: prdDocument,
          versions: artifacts.prdVersions.map(toPrdVersion),
          conversations: assistant?.prd?.conversations ?? [],
          activeConversationId:
            assistant?.prd?.activeConversationId ?? DEFERRED_PRD_CONVERSATION_ID,
        }
      : null
  const acWorkspaceState =
    includeWorkspaceStates && artifacts.acDocument
      ? {
          ...toAcWorkspaceState(artifacts.acDocument, artifacts.acVersions),
          conversations: assistant?.ac?.conversations ?? [],
          activeConversationId: assistant?.ac?.activeConversationId ?? DEFERRED_AC_CONVERSATION_ID,
        }
      : null
  const downstream = deriveWorkspaceDownstreamStatus(artifacts.prdDocument, artifacts.acDocument)
  const designGenerationResult =
    includeWorkspaceStates && artifacts.designArtifact
      ? {
          ...toDesignArtifact(artifacts.designArtifact, artifacts.designVersions),
          ...(assistant?.designProposals && assistant.designProposals.length > 0
            ? { proposals: assistant.designProposals }
            : {}),
        }
      : null
  const designDirection = artifacts.designDirection
    ? toDesignDirection(artifacts.designDirection)
    : (designGenerationResult?.designDirection ?? null)
  const buildNeedsReview = deriveBuildNeedsReview({
    artifact: artifacts.taskArtifact,
    specDocument: artifacts.prdDocument,
    acDocument: artifacts.acDocument,
    project: row,
    designArtifact: artifacts.designArtifact,
  })
  const taskWorkspaceState =
    includeWorkspaceStates && artifacts.taskArtifact
      ? {
          ...composeTaskWorkspace(artifacts.taskArtifact, artifacts.taskVersions),
          conversations: assistant?.build?.conversations ?? [],
          activeConversationId: assistant?.build?.activeConversationId ?? null,
          proposals: assistant?.build?.proposals ?? [],
        }
      : null
  const taskGraphPreview = artifacts.taskArtifact
    ? deriveTaskGraphPreview(parseStoredBuildPhases(artifacts.taskArtifact.phases))
    : artifacts.taskPreviewPhases
      ? deriveTaskGraphPreview(artifacts.taskPreviewPhases)
      : base.taskGraphPreview
  return {
    ...base,
    mainPreview:
      artifacts.prdDocument !== null ? artifacts.prdDocument.mainPreview : base.mainPreview,
    acceptancePreview:
      artifacts.acDocument !== null ? (artifacts.acDocument.acceptancePreview ?? null) : null,
    ...(taskWorkspaceState !== null ? { taskWorkspaceState } : {}),
    taskGraphPreview,
    ...(prdWorkspaceState !== null ? { prdWorkspaceState } : {}),
    ...(acWorkspaceState !== null ? { acWorkspaceState } : {}),
    ...(designGenerationResult !== null ? { designGenerationResult } : {}),
    ...(designDirection !== null ? { designDirection } : {}),
    ...(artifacts.prdDocument !== null
      ? { prdWriteRevision: artifacts.prdDocument.writeRevision }
      : {}),
    ...(artifacts.acDocument !== null
      ? { acWriteRevision: artifacts.acDocument.writeRevision }
      : {}),
    ...(artifacts.designArtifact !== null
      ? {
          designWriteRevision: artifacts.designArtifact.writeRevision,
          designLayoutRevision: artifacts.designArtifact.layoutRevision,
          designNeedsReview: deriveDesignNeedsReview({
            artifact: artifacts.designArtifact,
            specDocument: artifacts.prdDocument,
            acDocument: artifacts.acDocument,
            project: row,
            direction: artifacts.designDirection,
          }),
        }
      : {}),
    ...(artifacts.prdDocument !== null || artifacts.acDocument !== null || buildNeedsReview
      ? {
          downstreamArtifactStatus: {
            acNeedsReview: downstream.acNeedsReview,
            tasksNeedsReview: buildNeedsReview?.needsReview ?? false,
            affectedRequirementIds: downstream.affectedRequirementIds,
            ...(downstream.lastAcSyncedPrdRevision
              ? { lastAcSyncedPrdRevision: downstream.lastAcSyncedPrdRevision }
              : {}),
            ...(downstream.acknowledgedPrdRevision
              ? { acknowledgedPrdRevision: downstream.acknowledgedPrdRevision }
              : {}),
            ...(artifacts.taskArtifact
              ? {
                  lastTasksSyncedAcRevision: parseStoredBuildSourceReferences(
                    artifacts.taskArtifact.sourceReferences,
                  ).acceptanceCriteriaRevision,
                }
              : {}),
          },
        }
      : {}),
  }
}

/** Loads the full workspace detail (current documents + versions) for one project. */
export async function loadWorkspaceProject(
  row: ProjectRow,
  db: ReadDb = getDatabase(),
): Promise<CanonicalProjectRecord> {
  const artifacts = await loadWorkspaceArtifacts(row.id, { includeVersions: true, db })
  return composeWorkspaceProject(row, artifacts)
}

/**
 * Library listing: current documents are loaded only to expose preview fields
 * that are already stored on the document rows; historical versions are never
 * loaded.
 */
export async function listWorkspaceProjects(ownerId: string): Promise<CanonicalProjectRecord[]> {
  const db = getDatabase()
  const rows = await db
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.ownerId, ownerId), sql`${schema.projects.deletedAt} is null`))
    .orderBy(desc(schema.projects.updatedAt), asc(schema.projects.id))
  if (rows.length === 0) return []
  const projectIds = rows.map((row) => row.id)
  const [prdRows, acRows, taskRows] = await Promise.all([
    db.select().from(schema.prdDocuments).where(inArray(schema.prdDocuments.projectId, projectIds)),
    db.select().from(schema.acDocuments).where(inArray(schema.acDocuments.projectId, projectIds)),
    db
      .select({ projectId: schema.taskArtifacts.projectId, phases: schema.taskArtifacts.phases })
      .from(schema.taskArtifacts)
      .where(inArray(schema.taskArtifacts.projectId, projectIds)),
  ])
  const prdByProject = new Map(prdRows.map((row) => [row.projectId, row]))
  const acByProject = new Map(acRows.map((row) => [row.projectId, row]))
  const taskPhasesByProject = new Map(taskRows.map((row) => [row.projectId, row.phases]))
  return rows.map((row) =>
    composeWorkspaceProject(
      row,
      {
        prdDocument: prdByProject.get(row.id) ?? null,
        prdVersions: [],
        acDocument: acByProject.get(row.id) ?? null,
        acVersions: [],
        designArtifact: null,
        designVersions: [],
        designDirection: null,
        taskArtifact: null,
        taskVersions: [],
        taskPreviewPhases: taskPhasesByProject.get(row.id) ?? null,
      },
      // Library entries never carry workspace documents or version history.
      { includeWorkspaceStates: false },
    ),
  )
}
