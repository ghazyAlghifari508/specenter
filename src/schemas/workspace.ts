import { z } from 'zod'
import { AcGeneratedDocumentSchema, AcceptanceCriterionSchema } from './ac'
import { AiOperationIdSchema } from './ai'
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
