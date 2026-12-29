import { z } from 'zod'
import { CriterionConditionSchema } from './ac'
import { SelectedPrdContextSchema } from './prd'

export const ProjectAssistantArtifactTargetSchema = z.enum(['prd', 'ac', 'design', 'tasks'])
export type ProjectAssistantArtifactTarget = z.infer<typeof ProjectAssistantArtifactTargetSchema>

export const SelectedDesignContextSchema = z.object({
  projectId: z.string().min(1),
  artifactId: z.string().min(1),
  versionId: z.string().min(1),
  sourceRevision: z.string().min(1),
  screenId: z.string().min(1),
  screenName: z.string().min(1),
  scope: z.enum(['frame', 'element']),
  elementId: z.string().nullable().optional(),
  elementKind: z.string().nullable().optional(),
  elementLabel: z.string().nullable().optional(),
  elementPath: z.array(z.number().int().min(0)).optional(),
  elementTag: z.string().nullable().optional(),
  elementSignature: z.string().nullable().optional(),
})
export type SelectedDesignContext = z.infer<typeof SelectedDesignContextSchema>

export const SelectedProjectAssistantContextSchema = z.discriminatedUnion('target', [
  z.object({ target: z.literal('design'), context: SelectedDesignContextSchema }),
  z.object({ target: z.literal('prd'), context: SelectedPrdContextSchema }),
  z.object({
    target: z.literal('ac'),
    context: z.object({
      projectId: z.string().min(1),
      artifactId: z.string().min(1),
      criterionId: z.string().nullable(),
      moduleTitle: z.string().min(1),
      title: z.string().min(1),
      givenText: z.string(),
      whenText: z.string(),
      thenText: z.string(),
      additionalConditions: z.array(CriterionConditionSchema),
      featureId: z.string().nullable(),
      sourceRequirementIds: z.array(z.string()),
      baseRevision: z.string().min(1),
    }),
  }),
  z.object({
    target: z.literal('tasks'),
    context: z.object({
      projectId: z.string().min(1),
      selectedTaskIds: z.array(z.string().min(1)),
    }),
  }),
])
export type SelectedProjectAssistantContext = z.infer<typeof SelectedProjectAssistantContextSchema>

/**
 * Structured metadata for messages tied to one artifact generation operation.
 *
 * `request` is the concise visible user prompt. `completion` is the single
 * assistant message for the operation: it starts as `thinking`, moves to
 * `streaming`, and finishes as `complete` with the artifact card bound to the
 * same message. Legacy `preparation` and `artifact` messages remain parseable
 * so previously persisted conversations keep rendering.
 */
export const ProjectAssistantGenerationStatusSchema = z.enum([
  'thinking',
  'streaming',
  'complete',
  'error',
  'cancelled',
])
export type ProjectAssistantGenerationStatus = z.infer<
  typeof ProjectAssistantGenerationStatusSchema
>

const ProjectAssistantGenerationBaseShape = {
  operationId: z.string().min(1),
  target: ProjectAssistantArtifactTargetSchema,
  sourceRevision: z.string().min(1).optional(),
}

/**
 * One observable execution step persisted with the evolving generation
 * response. Steps mirror real operation state (request, provider execution,
 * canonical save); they are never simulated reasoning. `id` stays stable while
 * the label changes, and `kind` names the activity. Both are optional because
 * earlier conversations were persisted without them.
 */
export const ProjectAssistantExecutionStepSchema = z.object({
  id: z.string().trim().min(1).max(40).optional(),
  kind: z.enum(['context', 'plan', 'write', 'design', 'save']).optional(),
  label: z.string().trim().min(1).max(120),
  state: z.enum(['pending', 'active', 'complete', 'error', 'cancelled']),
})
export type ProjectAssistantExecutionStep = z.infer<typeof ProjectAssistantExecutionStepSchema>

export const ProjectAssistantExecutionStepsSchema = z
  .array(ProjectAssistantExecutionStepSchema)
  .max(8)

export const ProjectAssistantGenerationMetadataSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('request'),
    ...ProjectAssistantGenerationBaseShape,
  }),
  z.object({
    kind: z.literal('preparation'),
    ...ProjectAssistantGenerationBaseShape,
  }),
  z.object({
    kind: z.literal('completion'),
    ...ProjectAssistantGenerationBaseShape,
    status: ProjectAssistantGenerationStatusSchema.optional(),
    projectId: z.string().min(1).optional(),
    artifactRevision: z.string().min(1).optional(),
    steps: ProjectAssistantExecutionStepsSchema.optional(),
  }),
  z.object({
    kind: z.literal('artifact'),
    ...ProjectAssistantGenerationBaseShape,
    projectId: z.string().min(1),
    artifactRevision: z.string().min(1),
  }),
])
export type ProjectAssistantGenerationMetadata = z.infer<
  typeof ProjectAssistantGenerationMetadataSchema
>
export type ProjectAssistantGenerationMessageKind = ProjectAssistantGenerationMetadata['kind']

export const ProjectAssistantMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  createdAt: z.string(),
  target: ProjectAssistantArtifactTargetSchema.optional(),
  requestId: z.string().optional(),
  proposalId: z.string().nullable().optional(),
  scopeProposalId: z.string().nullable().optional(),
  context: SelectedProjectAssistantContextSchema.nullable().optional(),
  contextLabel: z.string().optional(),
  limited: z.boolean().optional(),
  /** Structured generation conversation metadata (request, responses, card). */
  generation: ProjectAssistantGenerationMetadataSchema.optional(),
  /**
   * Legacy generation activity metadata kept so previously persisted
   * conversations still parse. New messages use `generation` instead.
   */
  generationOperationId: z.string().optional(),
  generationPhase: z.enum(['start', 'complete']).optional(),
})
export type ProjectAssistantMessage = z.infer<typeof ProjectAssistantMessageSchema>

export const ProjectAssistantConversationSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  originTarget: ProjectAssistantArtifactTargetSchema.optional(),
  messages: z.array(ProjectAssistantMessageSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ProjectAssistantConversation = z.infer<typeof ProjectAssistantConversationSchema>

export const ScopeProposalNodeKindSchema = z.enum(['module', 'feature', 'subfeature'])
export type ScopeProposalNodeKind = z.infer<typeof ScopeProposalNodeKindSchema>

export const ScopeProposalChangeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('add'),
    ref: z.string().min(1).max(100),
    parentRef: z.string().min(1).max(100).nullable(),
    nodeKind: ScopeProposalNodeKindSchema,
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(400).default(''),
    priority: z.enum(['must-have', 'should-have', 'optional']).nullable().default(null),
  }),
  z.object({
    kind: z.literal('modify'),
    nodeId: z.string().min(1),
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(400).optional(),
    priority: z.enum(['must-have', 'should-have', 'optional']).nullable().optional(),
  }),
  z.object({
    kind: z.literal('remove'),
    nodeId: z.string().min(1),
  }),
])
export type ScopeProposalChange = z.infer<typeof ScopeProposalChangeSchema>

export const ScopeProposalStatusSchema = z.enum([
  'ready',
  'outdated',
  'applying',
  'applied',
  'discarded',
  'apply-failed',
])
export type ScopeProposalStatus = z.infer<typeof ScopeProposalStatusSchema>

export const ScopeProposalSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  target: z.literal('scope').default('scope'),
  baseHierarchyRevision: z.string().min(1),
  instruction: z.string().min(1),
  assistantSummary: z.string().min(1),
  changes: z.array(ScopeProposalChangeSchema).min(1).max(40),
  affectedArtifacts: z
    .array(z.enum(['spec', 'ac', 'design', 'build']))
    .default(['spec', 'ac', 'design', 'build']),
  status: ScopeProposalStatusSchema,
  createdAt: z.string(),
})
export type ScopeProposal = z.infer<typeof ScopeProposalSchema>

export const ProjectAssistantStateSchema = z.object({
  projectId: z.string().min(1),
  conversations: z.array(ProjectAssistantConversationSchema),
  activeConversationId: z.string().min(1),
  /** Structured scope changes proposed by the Workspace Assistant. */
  scopeProposals: z.array(ScopeProposalSchema).optional(),
})
export type ProjectAssistantState = z.infer<typeof ProjectAssistantStateSchema>
