import {
  AcBlockSchema,
  AcGeneratedDocumentSchema,
  AcceptanceCriterionKindSchema,
  AcScenarioTypeSchema,
  CriterionConditionSchema,
} from './ac'
import { z } from 'zod'

/**
 * JSON-serializable attribute values. Editor attributes cross the server
 * function boundary, so arbitrary non-serializable values are not allowed.
 */
export type PrdJsonValue =
  | string
  | number
  | boolean
  | null
  | PrdJsonValue[]
  | { [key: string]: PrdJsonValue }

export interface PrdJsonMark {
  type: string
  attrs?: Record<string, PrdJsonValue>
}

export interface PrdJsonNode {
  type: string
  attrs?: Record<string, PrdJsonValue>
  content?: PrdJsonNode[]
  marks?: PrdJsonMark[]
  text?: string
}

const PrdJsonValueSchema: z.ZodType<PrdJsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(PrdJsonValueSchema),
    z.record(z.string(), PrdJsonValueSchema),
  ]),
)

export const PrdJsonMarkSchema: z.ZodType<PrdJsonMark> = z.object({
  type: z.string().min(1),
  attrs: z.record(z.string(), PrdJsonValueSchema).optional(),
})

export const PrdJsonNodeSchema: z.ZodType<PrdJsonNode> = z.lazy(() =>
  z.object({
    type: z.string().min(1),
    attrs: z.record(z.string(), PrdJsonValueSchema).optional(),
    content: z.array(PrdJsonNodeSchema).optional(),
    marks: z.array(PrdJsonMarkSchema).optional(),
    text: z.string().optional(),
  }),
)

export const SpecSectionCategorySchema = z.enum([
  'overview',
  'scope',
  'functional',
  'business-rules',
  'non-functional',
  'user-flow',
  'architecture',
  'data',
  'technology-stack',
])
export type SpecSectionCategory = z.infer<typeof SpecSectionCategorySchema>
export const SpecSectionCategoriesSchema = z.array(SpecSectionCategorySchema).min(1).max(9)

export const SpecTableRepresentationSchema = z.enum([
  'flow-nodes',
  'flow-edges',
  'state-nodes',
  'state-transitions',
  'sequence-participants',
  'sequence-messages',
  'architecture-components',
  'architecture-edges',
  'relational-fields',
  'relational-relationships',
  'document-fields',
  'local-storage',
  'indexeddb',
  'local-database',
  'api-contracts',
  'static-content',
  'application-state',
  'other-data',
  'technology-stack',
])
export type SpecTableRepresentation = z.infer<typeof SpecTableRepresentationSchema>

export const PrdSectionMappingSchema = z.object({
  sectionId: z.string().min(1),
  headingText: z.string().min(1),
  level: z.number().int().min(1).max(4),
  sourceFeatureIds: z.array(z.string()),
  /** Semantic responsibilities of newly generated sections; absent on legacy documents. */
  categories: SpecSectionCategoriesSchema.optional(),
})
export type PrdSectionMapping = z.infer<typeof PrdSectionMappingSchema>

export const PrdDocumentSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  documentRevision: z.string().min(1),
  meaningfulRevision: z.string().min(1),
  content: PrdJsonNodeSchema,
  sectionMappings: z.array(PrdSectionMappingSchema),
  sourceDiscoveryRevision: z.string(),
  sourceStackRevision: z.string(),
  sourceFeatureRevision: z.string(),
  acknowledgedContextRevision: z.string().optional(),
  updatedAt: z.string(),
})
export type PrdDocument = z.infer<typeof PrdDocumentSchema>

export const PrdVersionSourceSchema = z.enum(['generated', 'manual', 'ai-assisted', 'restored'])
export type PrdVersionSource = z.infer<typeof PrdVersionSourceSchema>

export const PrdVersionSchema = z.object({
  id: z.string().min(1),
  documentId: z.string().min(1),
  projectId: z.string().min(1),
  revision: z.string().min(1),
  meaningfulRevision: z.string().min(1),
  content: PrdJsonNodeSchema,
  sectionMappings: z.array(PrdSectionMappingSchema),
  source: PrdVersionSourceSchema,
  title: z.string().min(1),
  createdAt: z.string(),
  restoredFromVersionId: z.string().optional(),
})
export type PrdVersion = z.infer<typeof PrdVersionSchema>

export const SelectedPrdContextSchema = z.object({
  projectId: z.string().min(1),
  documentId: z.string().min(1),
  baseRevision: z.string().min(1),
  blockId: z.string().nullable(),
  sectionId: z.string().nullable(),
  sectionTitle: z.string().min(1),
  selectedText: z.string(),
  contextExcerpt: z.string(),
  from: z.number().int().min(0).optional(),
  to: z.number().int().min(0).optional(),
})
export type SelectedPrdContext = z.infer<typeof SelectedPrdContextSchema>

export const PrdProposalStatusSchema = z.enum([
  'ready',
  'outdated',
  'applying',
  'applied',
  'discarded',
  'apply-failed',
])
export type PrdProposalStatus = z.infer<typeof PrdProposalStatusSchema>

export const PrdProposalAffectedSectionSchema = z.object({
  sectionId: z.string().min(1),
  heading: z.string().min(1),
})
export type PrdProposalAffectedSection = z.infer<typeof PrdProposalAffectedSectionSchema>

export const PrdProposalSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  target: z.literal('prd').default('prd'),
  documentId: z.string().min(1),
  baseRevision: z.string().min(1),
  instruction: z.string().min(1),
  assistantSummary: z.string().min(1),
  proposedContent: PrdJsonNodeSchema,
  proposedMappings: z.array(PrdSectionMappingSchema),
  affectedSections: z.array(PrdProposalAffectedSectionSchema),
  status: PrdProposalStatusSchema,
  createdAt: z.string(),
})
export type PrdProposal = z.infer<typeof PrdProposalSchema>

export const PrdAssistantMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  selectedContext: SelectedPrdContextSchema.nullable().optional(),
  proposalId: z.string().nullable().optional(),
  createdAt: z.string(),
})
export type PrdAssistantMessage = z.infer<typeof PrdAssistantMessageSchema>

export const PrdConversationSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  messages: z.array(PrdAssistantMessageSchema),
  proposals: z.array(PrdProposalSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type PrdConversation = z.infer<typeof PrdConversationSchema>

export const ProjectPrdWorkspaceStateSchema = z.object({
  document: PrdDocumentSchema,
  versions: z.array(PrdVersionSchema),
  conversations: z.array(PrdConversationSchema),
  activeConversationId: z.string().min(1),
})
export type ProjectPrdWorkspaceState = z.infer<typeof ProjectPrdWorkspaceStateSchema>

export const AcceptanceCriterionSeedSchema = z.object({
  id: z.string().min(1),
  displayId: z.string().optional(),
  featureId: z.string().nullable(),
  moduleTitle: z.string().min(1),
  sourceRequirementIds: z.array(z.string()),
  title: z.string().min(1),
  criterionKind: AcceptanceCriterionKindSchema.optional(),
  statement: z.string().min(1).nullable().optional(),
  details: z.array(AcBlockSchema).optional(),
  givenText: z.string().min(1),
  whenText: z.string().min(1),
  thenText: z.string().min(1),
  additionalConditions: z.array(CriterionConditionSchema).default([]),
  scenarioType: AcScenarioTypeSchema.nullable().default(null),
  order: z.number().int().min(0).optional(),
})
export type AcceptanceCriterionSeed = z.infer<typeof AcceptanceCriterionSeedSchema>

export const AcceptanceCriteriaGenerationResultSchema = z.object({
  operationId: z.string().min(1),
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  sourcePrdRevision: z.string().min(1),
  sourceMeaningfulPrdRevision: z.string().min(1),
  sourceFeatureRevision: z.string(),
  criteria: z.array(AcceptanceCriterionSeedSchema),
  document: AcGeneratedDocumentSchema.nullable().optional(),
  generatedAt: z.string(),
})
export type AcceptanceCriteriaGenerationResult = z.infer<
  typeof AcceptanceCriteriaGenerationResultSchema
>

export const DownstreamArtifactStatusSchema = z.object({
  acNeedsReview: z.boolean().default(false),
  tasksNeedsReview: z.boolean().default(false),
  affectedRequirementIds: z.array(z.string()).default([]),
  lastAcSyncedPrdRevision: z.string().optional(),
  acknowledgedPrdRevision: z.string().optional(),
  lastTasksSyncedAcRevision: z.string().optional(),
})
export type DownstreamArtifactStatus = z.infer<typeof DownstreamArtifactStatusSchema>
