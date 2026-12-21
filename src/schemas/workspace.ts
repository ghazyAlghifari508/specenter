import { z } from 'zod'
import { AcGeneratedDocumentSchema, AcceptanceCriterionSchema } from './ac'
import { AiOperationIdSchema } from './ai'
import {
  DESIGN_MAX_HISTORY_PAGE,
  DESIGN_MAX_HTML_BYTES_PER_SCREEN,
  DESIGN_MAX_SCREENS,
  DesignCanvasStateSchema,
  DesignDeviceSchema,
  ProjectDesignDirectionSchema,
} from './design'
import { PrdJsonNodeSchema, PrdSectionMappingSchema } from './prd'
import { ProjectIdSchema } from './project'

/**
 * Narrow, authenticated transport contracts for canonical P08 workspace
 * persistence.
 *
 * Every input is strict and carries only the editable artifact fields plus the
 * expected write revision. Owner identity, document identity, historical
 * versions, generation provenance, source revisions, timestamps, write
 * revisions and downstream state are server-controlled and can never be
 * assigned by the browser. An expected revision is a precondition, never an
 * authoritative replacement value.
 */

export const MAX_SPEC_SECTION_MAPPINGS = 200
export const MAX_AC_CRITERIA_PER_SAVE = 1_000
export const MAX_WORKSPACE_VERSION_PAGE = 100

export const SpecDocumentContentInputSchema = z.strictObject({
  content: PrdJsonNodeSchema,
  sectionMappings: z.array(PrdSectionMappingSchema).max(MAX_SPEC_SECTION_MAPPINGS),
  acknowledgedContextRevision: z.string().min(1).max(200).optional(),
})
export type SpecDocumentContentInput = z.infer<typeof SpecDocumentContentInputSchema>

export const SaveSpecDocumentInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  document: SpecDocumentContentInputSchema,
  expectedWriteRevision: z.number().int().min(0),
})
export type SaveSpecDocumentInput = z.infer<typeof SaveSpecDocumentInputSchema>

export const WorkspaceVersionSourceInputSchema = z.enum(['manual', 'ai-assisted'])
export type WorkspaceVersionSourceInput = z.infer<typeof WorkspaceVersionSourceInputSchema>

export const CreateSpecVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedWriteRevision: z.number().int().min(0),
  source: WorkspaceVersionSourceInputSchema,
  title: z.string().trim().min(1).max(200).optional(),
})
export type CreateSpecVersionInput = z.infer<typeof CreateSpecVersionInputSchema>

export const ApplySpecProposalInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedWriteRevision: z.number().int().min(0),
  /** Revision the proposal was generated from; must still be current. */
  baseDocumentRevision: z.string().min(1).max(200),
  document: SpecDocumentContentInputSchema,
  title: z.string().trim().min(1).max(200).optional(),
})
export type ApplySpecProposalInput = z.infer<typeof ApplySpecProposalInputSchema>

export const RestoreSpecVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  versionId: z.uuid(),
  expectedWriteRevision: z.number().int().min(0),
})
export type RestoreSpecVersionInput = z.infer<typeof RestoreSpecVersionInputSchema>

export const ListSpecVersionsInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  limit: z.number().int().min(1).max(MAX_WORKSPACE_VERSION_PAGE).optional(),
})
export type ListSpecVersionsInput = z.infer<typeof ListSpecVersionsInputSchema>

export const GetSpecVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  versionId: z.uuid(),
})
export type GetSpecVersionInput = z.infer<typeof GetSpecVersionInputSchema>

export const SaveAcDocumentInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  criteria: z.array(AcceptanceCriterionSchema).max(MAX_AC_CRITERIA_PER_SAVE),
  document: AcGeneratedDocumentSchema.nullable().optional(),
  acknowledgeReview: z.boolean().optional(),
  expectedWriteRevision: z.number().int().min(0),
})
export type SaveAcDocumentInput = z.infer<typeof SaveAcDocumentInputSchema>

export const CreateAcVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedWriteRevision: z.number().int().min(0),
  source: WorkspaceVersionSourceInputSchema,
  title: z.string().trim().min(1).max(200).optional(),
})
export type CreateAcVersionInput = z.infer<typeof CreateAcVersionInputSchema>

export const ApplyAcProposalInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedWriteRevision: z.number().int().min(0),
  /** Semantic AC revision the proposal was generated from. */
  baseRevision: z.string().min(1).max(200),
  criteria: z.array(AcceptanceCriterionSchema).max(MAX_AC_CRITERIA_PER_SAVE),
  document: AcGeneratedDocumentSchema.nullable().optional(),
  title: z.string().trim().min(1).max(200).optional(),
})
export type ApplyAcProposalInput = z.infer<typeof ApplyAcProposalInputSchema>

export const RestoreAcVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  versionId: z.uuid(),
  expectedWriteRevision: z.number().int().min(0),
})
export type RestoreAcVersionInput = z.infer<typeof RestoreAcVersionInputSchema>

export const ListAcVersionsInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  limit: z.number().int().min(1).max(MAX_WORKSPACE_VERSION_PAGE).optional(),
})
export type ListAcVersionsInput = z.infer<typeof ListAcVersionsInputSchema>

export const GetAcVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  versionId: z.uuid(),
})
export type GetAcVersionInput = z.infer<typeof GetAcVersionInputSchema>

/**
 * Server-authoritative acceptance of a durable generation result. The stored
 * operation result is the only document authority; the client supplies only
 * identifiers and optional revision preconditions.
 */
export const AcceptSpecGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  operationId: AiOperationIdSchema,
  expectedProjectRevision: z.number().int().min(0).optional(),
  expectedPrdWriteRevision: z.number().int().min(0).optional(),
})
export type AcceptSpecGenerationInput = z.infer<typeof AcceptSpecGenerationInputSchema>

export const AcceptAcGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  operationId: AiOperationIdSchema,
  expectedAcWriteRevision: z.number().int().min(0).optional(),
})
export type AcceptAcGenerationInput = z.infer<typeof AcceptAcGenerationInputSchema>

// ── P09 canonical Design workspace persistence ──────────────────────────

export const DesignScreenContentPatchSchema = z.strictObject({
  id: z.string().trim().min(1).max(200),
  html: z.string().max(DESIGN_MAX_HTML_BYTES_PER_SCREEN),
})
export type DesignScreenContentPatch = z.infer<typeof DesignScreenContentPatchSchema>

export const SaveDesignContentInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  /** Content version the edit was prepared against. */
  baseVersionId: z.string().trim().min(1).max(200),
  screens: z.array(DesignScreenContentPatchSchema).min(1).max(DESIGN_MAX_SCREENS),
  title: z.string().trim().min(1).max(200),
  source: z.enum(['manual', 'ai-assisted']),
  expectedWriteRevision: z.number().int().min(0),
})
export type SaveDesignContentInput = z.infer<typeof SaveDesignContentInputSchema>

export const DesignFrameLayoutPatchSchema = z.strictObject({
  id: z.string().trim().min(1).max(200),
  position: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
  device: DesignDeviceSchema.optional(),
})
export type DesignFrameLayoutPatch = z.infer<typeof DesignFrameLayoutPatchSchema>

export const SaveDesignLayoutInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  screens: z.array(DesignFrameLayoutPatchSchema).max(DESIGN_MAX_SCREENS).optional(),
  canvasState: DesignCanvasStateSchema.optional(),
  expectedLayoutRevision: z.number().int().min(0),
})
export type SaveDesignLayoutInput = z.infer<typeof SaveDesignLayoutInputSchema>

export const CreateDesignVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedWriteRevision: z.number().int().min(0),
  source: WorkspaceVersionSourceInputSchema,
  title: z.string().trim().min(1).max(200).optional(),
})
export type CreateDesignVersionInput = z.infer<typeof CreateDesignVersionInputSchema>

export const ApplyDesignProposalInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  /** Deferred Assistant proposal identity (metadata stays browser-local). */
  proposalId: z.string().trim().min(1).max(200),
  /** Content version the proposal was generated from. */
  baseVersionId: z.string().trim().min(1).max(200),
  screenId: z.string().trim().min(1).max(200),
  html: z.string().max(DESIGN_MAX_HTML_BYTES_PER_SCREEN),
  title: z.string().trim().min(1).max(200).optional(),
  expectedWriteRevision: z.number().int().min(0),
})
export type ApplyDesignProposalInput = z.infer<typeof ApplyDesignProposalInputSchema>

export const RestoreDesignVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  versionId: z.uuid(),
  expectedWriteRevision: z.number().int().min(0),
})
export type RestoreDesignVersionInput = z.infer<typeof RestoreDesignVersionInputSchema>

export const ListDesignVersionsInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  limit: z.number().int().min(1).max(DESIGN_MAX_HISTORY_PAGE).optional(),
})
export type ListDesignVersionsInput = z.infer<typeof ListDesignVersionsInputSchema>

export const GetDesignVersionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  versionId: z.uuid(),
})
export type GetDesignVersionInput = z.infer<typeof GetDesignVersionInputSchema>

export const SaveDesignDirectionInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  direction: ProjectDesignDirectionSchema,
  expectedWriteRevision: z.number().int().min(0).optional(),
})
export type SaveDesignDirectionInput = z.infer<typeof SaveDesignDirectionInputSchema>

/**
 * Server-authoritative acceptance of a durable Design generation result. The
 * stored operation result is the only artifact authority; the client supplies
 * only identifiers and optional revision preconditions.
 */
export const AcceptDesignGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  operationId: AiOperationIdSchema,
  expectedProjectRevision: z.number().int().min(0).optional(),
  expectedDesignWriteRevision: z.number().int().min(0).optional(),
})
export type AcceptDesignGenerationInput = z.infer<typeof AcceptDesignGenerationInputSchema>
