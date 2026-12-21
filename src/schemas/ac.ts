import { z } from 'zod'

export const AcScenarioTypeSchema = z.enum([
  'happy-path',
  'validation',
  'error-handling',
  'access-control',
])
export type AcScenarioType = z.infer<typeof AcScenarioTypeSchema>

export const AcConditionPhaseSchema = z.enum(['given', 'when', 'then'])
export type AcConditionPhase = z.infer<typeof AcConditionPhaseSchema>

export const CriterionConditionSchema = z.object({
  id: z.string().min(1),
  phase: AcConditionPhaseSchema,
  text: z.string().min(1),
})
export type CriterionCondition = z.infer<typeof CriterionConditionSchema>

/**
 * Rich acceptance-criteria content. Blocks are specification content attached to
 * a criterion or to a conditional document section; they never replace the
 * canonical criterion metadata that downstream artifacts consume.
 */
export interface AcListItem {
  text: string
  children: AcListItem[]
}

export const AcListItemSchema: z.ZodType<AcListItem> = z.lazy(() =>
  z.object({
    text: z.string().min(1),
    children: z.array(AcListItemSchema).default([]),
  }),
)

export const AcBlockSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('paragraph'), text: z.string().min(1) }),
  z.object({
    kind: z.literal('list'),
    ordered: z.boolean().default(false),
    items: z.array(AcListItemSchema).min(1),
  }),
  z.object({
    kind: z.literal('table'),
    caption: z.string().min(1).nullable().default(null),
    headers: z.array(z.string().min(1)).min(1),
    rows: z.array(z.array(z.string())).default([]),
  }),
  z.object({
    kind: z.literal('code'),
    language: z.string().min(1).nullable().default(null),
    code: z.string().min(1),
  }),
  z.object({ kind: z.literal('mermaid'), source: z.string().min(1) }),
])
export type AcBlock = z.infer<typeof AcBlockSchema>

/**
 * Conditional sections of an adaptive Acceptance Criteria document. Every
 * section is optional and only rendered when it carries meaningful content.
 */
export const AcGeneratedDocumentSchema = z.object({
  scope: z.array(AcBlockSchema).default([]),
  glossary: AcBlockSchema.nullable().default(null),
  calculationReference: AcBlockSchema.nullable().default(null),
  confirmedDecisions: AcBlockSchema.nullable().default(null),
  nonFunctional: z.array(AcBlockSchema).default([]),
  definitionOfDone: z.array(AcBlockSchema).default([]),
})
export type AcGeneratedDocument = z.infer<typeof AcGeneratedDocumentSchema>

export const AcceptanceCriterionKindSchema = z.enum(['scenario', 'rule'])
export type AcceptanceCriterionKind = z.infer<typeof AcceptanceCriterionKindSchema>

export const AcceptanceCriterionSchema = z.object({
  id: z.string().min(1),
  displayId: z.string().default(''),
  projectId: z.string().min(1),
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
  sourcePrdRevision: z.string().nullable().default(null),
  order: z.number().int().min(0).default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type AcceptanceCriterion = z.infer<typeof AcceptanceCriterionSchema>

export const AcChangeFieldSchema = z.enum([
  'moduleTitle',
  'featureId',
  'sourceRequirementIds',
  'title',
  'criterionKind',
  'statement',
  'details',
  'givenText',
  'whenText',
  'thenText',
  'additionalConditions',
  'scenarioType',
  'sourcePrdRevision',
])
export type AcChangeField = z.infer<typeof AcChangeFieldSchema>

export const AcFieldChangeSchema = z.object({
  field: AcChangeFieldSchema,
  before: z.union([z.string(), z.array(z.string()), z.null()]),
  after: z.union([z.string(), z.array(z.string()), z.null()]),
})
export type AcFieldChange = z.infer<typeof AcFieldChangeSchema>

export const AcChangeKindSchema = z.enum(['add', 'modify', 'remove'])
export type AcChangeKind = z.infer<typeof AcChangeKindSchema>

export const AcChangeSchema = z.object({
  kind: AcChangeKindSchema,
  criterionId: z.string().min(1),
  before: AcceptanceCriterionSchema.nullable(),
  after: AcceptanceCriterionSchema.nullable(),
  fieldChanges: z.array(AcFieldChangeSchema),
})
export type AcChange = z.infer<typeof AcChangeSchema>

export const AcProposalStatusSchema = z.enum([
  'ready',
  'outdated',
  'applying',
  'applied',
  'discarded',
  'apply-failed',
])
export type AcProposalStatus = z.infer<typeof AcProposalStatusSchema>

export const AcProposalSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  target: z.literal('ac').default('ac'),
  artifactId: z.string().default(''),
  baseRevision: z.string().min(1),
  sourcePrdRevision: z.string().nullable().default(null),
  sourceFeatureRevision: z.string().nullable().default(null),
  instruction: z.string().min(1),
  assistantSummary: z.string().min(1),
  changes: z.array(AcChangeSchema),
  status: AcProposalStatusSchema,
  createdAt: z.string(),
})
export type AcProposal = z.infer<typeof AcProposalSchema>

export const AcMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  selectedContext: z.string().nullable().optional(),
  proposalId: z.string().nullable().optional(),
  createdAt: z.string(),
})
export type AcMessage = z.infer<typeof AcMessageSchema>

export const AcConversationSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  messages: z.array(AcMessageSchema),
  proposals: z.array(AcProposalSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type AcConversation = z.infer<typeof AcConversationSchema>

export const AcVersionSourceSchema = z.enum(['generated', 'manual', 'ai-assisted', 'restored'])
export type AcVersionSource = z.infer<typeof AcVersionSourceSchema>

export const AcVersionSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  revision: z.string().min(1),
  criteria: z.array(AcceptanceCriterionSchema),
  document: AcGeneratedDocumentSchema.nullable().optional(),
  source: AcVersionSourceSchema,
  title: z.string().min(1),
  createdAt: z.string(),
  sourcePrdRevision: z.string().nullable().optional(),
  sourceFeatureRevision: z.string().nullable().optional(),
  nextDisplayNumber: z.number().int().min(1).optional(),
})
export type AcVersion = z.infer<typeof AcVersionSchema>

export const AcWorkspaceSourceSchema = z.object({
  operationId: z.string().min(1),
  sourcePrdRevision: z.string().min(1),
  sourceMeaningfulPrdRevision: z.string().min(1),
  sourceFeatureRevision: z.string(),
  generatedAt: z.string(),
})
export type AcWorkspaceSource = z.infer<typeof AcWorkspaceSourceSchema>

export const AcPartialGenerationSchema = z.object({
  generatedModuleTitles: z.array(z.string()),
  missingModuleTitles: z.array(z.string()),
})
export type AcPartialGeneration = z.infer<typeof AcPartialGenerationSchema>

export const AcWorkspaceStateSchema = z.object({
  projectId: z.string().min(1),
  revision: z.string().min(1),
  criteria: z.array(AcceptanceCriterionSchema),
  document: AcGeneratedDocumentSchema.nullable().optional(),
  versions: z.array(AcVersionSchema),
  conversations: z.array(AcConversationSchema),
  activeConversationId: z.string().min(1),
  source: AcWorkspaceSourceSchema.nullable(),
  nextDisplayNumber: z.number().int().min(1).default(1),
  partialGeneration: AcPartialGenerationSchema.nullable().optional(),
})
export type AcWorkspaceState = z.infer<typeof AcWorkspaceStateSchema>

export interface AcCriteriaGroup {
  id: string
  title: string
  count: number
  criteria: AcceptanceCriterion[]
}

export interface AcCoverageItem {
  featureId: string
  title: string
  moduleTitle: string
}

export interface AcCoverage {
  totalFeatures: number
  coveredFeatureIds: string[]
  uncovered: AcCoverageItem[]
}

export interface AcValidationIssue {
  path: string
  message: string
  criterionId?: string
  severity: 'error' | 'review'
}

export interface AcFilterState {
  query?: string
  moduleId?: string | null
  scenarioTypes?: AcScenarioType[]
  unlinkedOnly?: boolean
}
