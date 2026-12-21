import '@tanstack/react-start/server-only'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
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
} from '@/schemas/project'
import { applyDesignLayoutToScreens } from '@/features/design/domain/artifact-layout'
import { computeDesignDirectionRevision } from '@/features/design/domain/content-revision'
import { toProjectRecord } from './records'
import type { ProjectRow } from './store'

export type PrdDocumentRow = typeof schema.prdDocuments.$inferSelect
export type PrdVersionRow = typeof schema.prdVersions.$inferSelect
export type AcDocumentRow = typeof schema.acDocuments.$inferSelect
export type AcVersionRow = typeof schema.acVersions.$inferSelect
export type DesignArtifactRow = typeof schema.designArtifacts.$inferSelect
export type DesignVersionRow = typeof schema.designVersions.$inferSelect
export type DesignDirectionRow = typeof schema.designDirections.$inferSelect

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
 * AC, Feature Canvas, Wireframe or Direction state that no longer matches.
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
  const wireframeRevision = input.project.wireframeState?.revision ?? null
  if (
    references.wireframeRevision !== undefined &&
    references.wireframeRevision !== wireframeRevision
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

export async function loadWorkspaceArtifacts(
  projectId: string,
  options: { includeVersions?: boolean; db?: ReadDb } = {},
): Promise<WorkspaceArtifactRows> {
  const db = options.db ?? getDatabase()
  const [prdDocument, acDocument, designArtifact, designDirection] = await Promise.all([
    loadSpecDocument(projectId, db),
    loadAcDocument(projectId, db),
    loadDesignArtifact(projectId, db),
    loadDesignDirection(projectId, db),
  ])
  const includeVersions = options.includeVersions ?? true
  const [prdVersions, acVersions, designVersions] = await Promise.all([
    includeVersions && prdDocument
      ? loadSpecVersions(prdDocument.id, { db })
      : Promise.resolve([] as PrdVersionRow[]),
    includeVersions && acDocument
      ? loadAcVersions(acDocument.id, { db })
      : Promise.resolve([] as AcVersionRow[]),
    includeVersions && designArtifact
      ? loadDesignVersions(designArtifact.id, { db })
      : Promise.resolve([] as DesignVersionRow[]),
  ])
  return {
    prdDocument,
    prdVersions,
    acDocument,
    acVersions,
    designArtifact,
    designVersions,
    designDirection,
  }
}

export interface WorkspaceDownstreamStatus {
  acNeedsReview: boolean
  affectedRequirementIds: string[]
  lastAcSyncedPrdRevision?: string
  acknowledgedPrdRevision?: string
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
  const prdDocument = artifacts.prdDocument ? toPrdDocument(artifacts.prdDocument) : null
  const prdWorkspaceState =
    includeWorkspaceStates && prdDocument
      ? {
          document: prdDocument,
          versions: artifacts.prdVersions.map(toPrdVersion),
          conversations: [],
          activeConversationId: DEFERRED_PRD_CONVERSATION_ID,
        }
      : null
  const acWorkspaceState =
    includeWorkspaceStates && artifacts.acDocument
      ? toAcWorkspaceState(artifacts.acDocument, artifacts.acVersions)
      : null
  const downstream = deriveWorkspaceDownstreamStatus(artifacts.prdDocument, artifacts.acDocument)
  const designGenerationResult =
    includeWorkspaceStates && artifacts.designArtifact
      ? toDesignArtifact(artifacts.designArtifact, artifacts.designVersions)
      : null
  const designDirection = artifacts.designDirection
    ? toDesignDirection(artifacts.designDirection)
    : (designGenerationResult?.designDirection ?? null)
  return {
    ...base,
    mainPreview:
      artifacts.prdDocument !== null ? artifacts.prdDocument.mainPreview : base.mainPreview,
    acceptancePreview:
      artifacts.acDocument !== null ? (artifacts.acDocument.acceptancePreview ?? null) : null,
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
    ...(artifacts.prdDocument !== null || artifacts.acDocument !== null
      ? {
          downstreamArtifactStatus: {
            acNeedsReview: downstream.acNeedsReview,
            tasksNeedsReview: false,
            affectedRequirementIds: downstream.affectedRequirementIds,
            ...(downstream.lastAcSyncedPrdRevision
              ? { lastAcSyncedPrdRevision: downstream.lastAcSyncedPrdRevision }
              : {}),
            ...(downstream.acknowledgedPrdRevision
              ? { acknowledgedPrdRevision: downstream.acknowledgedPrdRevision }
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
  const [prdRows, acRows] = await Promise.all([
    db.select().from(schema.prdDocuments).where(inArray(schema.prdDocuments.projectId, projectIds)),
    db.select().from(schema.acDocuments).where(inArray(schema.acDocuments.projectId, projectIds)),
  ])
  const prdByProject = new Map(prdRows.map((row) => [row.projectId, row]))
  const acByProject = new Map(acRows.map((row) => [row.projectId, row]))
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
      },
      // Library entries never carry workspace documents or version history.
      { includeWorkspaceStates: false },
    ),
  )
}
