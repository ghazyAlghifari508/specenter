import { z } from 'zod'
import {
  ConfirmedDiscoveryContextSchema,
  DiscoveryAnswerSchema,
  DiscoveryCategoryKeySchema,
  DiscoveryQuestionSchema,
} from './discovery'
import { ProjectIdSchema, ProjectPlatformSchema } from './project'
import { AcceptanceCriteriaGenerationResultSchema, PrdProposalSchema } from './prd'
import { PrdJsonNodeSchema, PrdSectionMappingSchema } from './prd'
import { AcProposalSchema } from './ac'
import {
  DESIGN_MAX_INSTRUCTION_LENGTH,
  DESIGN_MAX_SCREENS,
  DesignProposalSchema,
  DesignScreenSchema,
  ProjectDesignSourceReferencesSchema,
} from './design'
import {
  ArchitectureModeSchema,
  FeatureGenerationHandoffSchema,
  StackSelectionItemSchema,
  TechStackBaselineSchema,
} from './tech-stack'
import {
  BUILD_MAX_INSTRUCTION_LENGTH,
  ImplementationTaskSchema,
  ProjectBuildSourceReferencesSchema,
  TaskPhaseSchema,
  TaskPlanProposalSchema,
} from './task'
import {
  ProjectAssistantArtifactTargetSchema,
  ScopeProposalSchema,
  SelectedProjectAssistantContextSchema,
} from './project-assistant'
import { SpecProvisionalDocumentSchema } from '@/features/prd/domain/generation/provisional-document'
import { AcProvisionalDocumentSchema } from '@/features/ac/domain/generation/provisional-criteria'
import {
  BUILD_PROGRESS_LIMITS,
  BuildProvisionalDocumentSchema,
} from '@/features/tasks/domain/generation/provisional-plan'
import { DesignProvisionalDocumentSchema } from '@/features/design/domain/generation/provisional-design'
import { ScopeProvisionalProgressSchema } from '@/features/feature-canvas/domain/generation/provisional-scope'

/**
 * Shared P06 AI operation contracts.
 *
 * These schemas are imported by both the browser transport adapters and the
 * server-only execution modules. Client input schemas are strict: ownership,
 * provider configuration, model selection, prompts, limits, queue names, and
 * usage metadata can never be supplied by the browser.
 */

export const AI_OPERATION_TYPE_VALUES = [
  'discovery.analyze-idea',
  'discovery.generate-adaptive-questions',
  'discovery.generate-follow-up-questions',
  'discovery.recommend-answer',
  'discovery.recommend-all-answers',
  'tech-stack.recommend-stack',
  'tech-stack.retry-category',
  'tech-stack.generate-features',
  'spec.generate-document',
  'ac.generate-criteria',
  'design.generate-screens',
  'build.generate-plan',
  'workspace.assist',
  'workspace.suggest',
] as const
export const AiOperationTypeSchema = z.enum(AI_OPERATION_TYPE_VALUES)
export type AiOperationType = z.infer<typeof AiOperationTypeSchema>

export const AI_OPERATION_STATUS_VALUES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancellation_requested',
  'cancelled',
] as const
export const AiOperationStatusSchema = z.enum(AI_OPERATION_STATUS_VALUES)
export type AiOperationStatus = z.infer<typeof AiOperationStatusSchema>

export const AiOperationExecutionModeSchema = z.enum(['interactive', 'worker'])
export type AiOperationExecutionMode = z.infer<typeof AiOperationExecutionModeSchema>

export const AiOperationIdSchema = z.uuid('Invalid operation identifier.')
export type AiOperationId = z.infer<typeof AiOperationIdSchema>

export const AI_FAILURE_REASON_VALUES = [
  'session',
  'restricted',
  'invalid',
  'not-found',
  'archived',
  'planning-locked',
  'stale',
  'conflict',
  'in-progress',
  'cancelled',
  'timeout',
  'configuration',
  'provider',
  'network',
  'rate-limited',
  'invalid-output',
  'concurrency-limit',
  'usage-limit',
  'unavailable',
  'interrupted',
] as const
export const AiFailureReasonSchema = z.enum(AI_FAILURE_REASON_VALUES)
export type AiFailureReason = z.infer<typeof AiFailureReasonSchema>

export interface AiOperationFailure {
  ok: false
  reason: AiFailureReason
  message: string
  operationId?: string
}

/**
 * Idea analysis returns only the validated classification. Discovery questions
 * are owned by the two-phase lifecycle, never by idea analysis.
 */
export const AnalyzeIdeaResultSchema = z.object({
  categoryKey: DiscoveryCategoryKeySchema,
  inferredName: z.string().min(1).max(200),
  analysisSummary: z.string().min(1).max(2_000),
})
export type AnalyzeIdeaResultPayload = z.infer<typeof AnalyzeIdeaResultSchema>

export const RecommendAllDiscoveryAnswersResultSchema = z.object({
  answers: z.record(z.string(), DiscoveryAnswerSchema),
  recommendedQuestionIds: z.array(z.string().min(1)),
})
export type RecommendAllDiscoveryAnswersResultPayload = z.infer<
  typeof RecommendAllDiscoveryAnswersResultSchema
>

/**
 * Durable Spec generation result. The server constructs document identity,
 * revisions and provenance from this validated editor content; the client can
 * never supply the canonical document row.
 */
export const SpecGenerationResultPayloadSchema = z.object({
  projectId: ProjectIdSchema,
  title: z.string().min(1).max(200),
  summary: z.string().min(1).max(2_000),
  content: PrdJsonNodeSchema,
  sectionMappings: z.array(PrdSectionMappingSchema),
  documentRevision: z.string().min(1),
  meaningfulRevision: z.string().min(1),
  sourceDiscoveryRevision: z.string(),
  sourceStackRevision: z.string(),
  sourceFeatureRevision: z.string(),
  generatedAt: z.string(),
})
export type SpecGenerationResultPayload = z.infer<typeof SpecGenerationResultPayloadSchema>

/**
 * Durable Design generation result. The server constructs screen identities,
 * timestamps, viewport defaults and the exact source provenance; the model only
 * supplies validated logical screen content and HTML.
 */
export const DesignGenerationResultPayloadSchema = z.object({
  projectId: ProjectIdSchema,
  directionId: z.string().min(1).max(200),
  directionRevision: z.string().min(1),
  sourceReferences: ProjectDesignSourceReferencesSchema,
  screens: z.array(DesignScreenSchema).min(1),
  generatedAt: z.string(),
})
export type DesignGenerationResultPayload = z.infer<typeof DesignGenerationResultPayloadSchema>

/**
 * Durable Build generation result. The server constructs every canonical field
 * (task/phase identities, display numbers, initial status, review state,
 * timestamps and source provenance) from validated model planning content; the
 * model never emits the persisted workspace.
 */
export const BuildGenerationResultPayloadSchema = z.object({
  projectId: ProjectIdSchema,
  summary: z.string().min(1).max(2_000),
  phases: z.array(TaskPhaseSchema).min(1),
  tasks: z.array(ImplementationTaskSchema).min(1),
  nextDisplayNumber: z.number().int().min(1),
  sourceReferences: ProjectBuildSourceReferencesSchema,
  generatedAt: z.string(),
})
export type BuildGenerationResultPayload = z.infer<typeof BuildGenerationResultPayloadSchema>

/** Discriminated validated result payload persisted per operation type. */
export const WorkspaceAssistProposalSchema = z.discriminatedUnion('target', [
  z.object({ target: z.literal('prd'), proposal: PrdProposalSchema }),
  z.object({ target: z.literal('ac'), proposal: AcProposalSchema }),
  z.object({ target: z.literal('design'), proposal: DesignProposalSchema }),
  z.object({ target: z.literal('tasks'), proposal: TaskPlanProposalSchema }),
  z.object({ target: z.literal('scope'), proposal: ScopeProposalSchema }),
])
export type WorkspaceAssistProposal = z.infer<typeof WorkspaceAssistProposalSchema>

export const WorkspaceAssistResultSchema = z.object({
  projectId: ProjectIdSchema,
  target: ProjectAssistantArtifactTargetSchema,
  assistantMessage: z.string().trim().min(1).max(8_000),
  proposal: WorkspaceAssistProposalSchema.nullable(),
})
export type WorkspaceAssistResultPayload = z.infer<typeof WorkspaceAssistResultSchema>

export const WorkspaceAssistConversationMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().max(4_000),
})

/** The longest message the assistant reads; longer ones are never cut short. */
export const ASSISTANT_MAX_INSTRUCTION_LENGTH = 2_000

export const WorkspaceAssistInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  operationId: AiOperationIdSchema.optional(),
  target: ProjectAssistantArtifactTargetSchema,
  instruction: z.string().trim().min(1).max(ASSISTANT_MAX_INSTRUCTION_LENGTH),
  conversationId: z.string().min(1).max(200),
  messageId: z.string().min(1).max(200),
  baseRevision: z.string().min(1).max(300),
  selectedContext: SelectedProjectAssistantContextSchema.nullable().optional(),
  quickAction: z.string().max(50).optional(),
  contextualAction: z.string().max(50).optional(),
  conversationHistory: z.array(WorkspaceAssistConversationMessageSchema).max(20).optional(),
})
export type WorkspaceAssistInput = z.infer<typeof WorkspaceAssistInputSchema>

/** The part of an artifact the user selected; the server reads its content. */
export const WorkspaceSuggestionSelectionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('section'), sectionId: z.string().min(1).max(300) }),
  z.strictObject({ kind: z.literal('criterion'), criterionId: z.string().min(1).max(300) }),
  z.strictObject({
    kind: z.literal('screen'),
    screenId: z.string().min(1).max(300),
    element: z.string().trim().min(1).max(200).optional(),
  }),
  z.strictObject({
    kind: z.literal('tasks'),
    taskIds: z.array(z.string().min(1).max(300)).min(1).max(20),
  }),
])
export type WorkspaceSuggestionSelection = z.infer<typeof WorkspaceSuggestionSelectionSchema>

export const WorkspaceSuggestInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  target: ProjectAssistantArtifactTargetSchema,
  selection: WorkspaceSuggestionSelectionSchema.nullable().optional(),
})
export type WorkspaceSuggestInput = z.infer<typeof WorkspaceSuggestInputSchema>

export const WORKSPACE_SUGGESTION_ICONS = [
  'add',
  'edit',
  'flow',
  'content',
  'search',
  'filter',
  'notification',
  'security',
  'performance',
  'media',
  'people',
  'payment',
  'schedule',
  'data',
  'settings',
] as const

export const WorkspaceSuggestionSchema = z.object({
  label: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(2_000),
  icon: z.enum(WORKSPACE_SUGGESTION_ICONS),
})
export type WorkspaceSuggestion = z.infer<typeof WorkspaceSuggestionSchema>

export const WorkspaceSuggestResultSchema = z.object({
  projectId: ProjectIdSchema,
  target: ProjectAssistantArtifactTargetSchema,
  suggestions: z.array(WorkspaceSuggestionSchema).min(1).max(10),
})
export type WorkspaceSuggestResultPayload = z.infer<typeof WorkspaceSuggestResultSchema>

export const AiOperationResultPayloadSchema = z.discriminatedUnion('operationType', [
  z.object({
    operationType: z.literal('tech-stack.generate-features'),
    result: FeatureGenerationHandoffSchema,
  }),
  z.object({
    operationType: z.literal('spec.generate-document'),
    result: SpecGenerationResultPayloadSchema,
  }),
  z.object({
    operationType: z.literal('ac.generate-criteria'),
    result: AcceptanceCriteriaGenerationResultSchema,
  }),
  z.object({
    operationType: z.literal('design.generate-screens'),
    result: DesignGenerationResultPayloadSchema,
  }),
  z.object({
    operationType: z.literal('build.generate-plan'),
    result: BuildGenerationResultPayloadSchema,
  }),
  z.object({
    operationType: z.literal('workspace.assist'),
    result: WorkspaceAssistResultSchema,
  }),
  z.object({
    operationType: z.literal('workspace.suggest'),
    result: WorkspaceSuggestResultSchema,
  }),
  z.object({
    operationType: z.literal('discovery.analyze-idea'),
    result: AnalyzeIdeaResultSchema,
  }),
  z.object({
    operationType: z.literal('discovery.generate-adaptive-questions'),
    result: z.array(DiscoveryQuestionSchema),
  }),
  z.object({
    operationType: z.literal('discovery.generate-follow-up-questions'),
    result: z.array(DiscoveryQuestionSchema),
  }),
  z.object({
    operationType: z.literal('discovery.recommend-answer'),
    result: DiscoveryAnswerSchema,
  }),
  z.object({
    operationType: z.literal('discovery.recommend-all-answers'),
    result: RecommendAllDiscoveryAnswersResultSchema,
  }),
  z.object({
    operationType: z.literal('tech-stack.recommend-stack'),
    result: TechStackBaselineSchema,
  }),
  z.object({
    operationType: z.literal('tech-stack.retry-category'),
    result: StackSelectionItemSchema,
  }),
])
export type AiOperationResultPayload = z.infer<typeof AiOperationResultPayloadSchema>

/**
 * Bounded provisional progress for streaming worker operations, namespaced by
 * artifact target. It is a preview only: success clears it, while a failed or
 * cancelled Scope, Spec, Acceptance Criteria, Design or Build operation keeps its
 * validated partial draft for recovery.
 */
export const OperationProgressSchema = z.object({
  features: ScopeProvisionalProgressSchema.optional(),
  prd: SpecProvisionalDocumentSchema.optional(),
  ac: AcProvisionalDocumentSchema.optional(),
  design: DesignProvisionalDocumentSchema.optional(),
  build: BuildProvisionalDocumentSchema.optional(),
})
export type OperationProgress = z.infer<typeof OperationProgressSchema>

export const AiOperationPublicRecordSchema = z.object({
  id: AiOperationIdSchema,
  projectId: ProjectIdSchema.nullable(),
  operationType: AiOperationTypeSchema,
  executionMode: AiOperationExecutionModeSchema,
  status: AiOperationStatusSchema,
  modelId: z.string().min(1),
  attemptCount: z.number().int().min(0),
  result: AiOperationResultPayloadSchema.nullable(),
  /**
   * Bounded provisional progress for streaming worker operations, or the
   * retained partial draft of a failed/cancelled one. It never becomes an
   * artifact.
   */
  progress: OperationProgressSchema.nullable().optional(),
  errorCode: AiFailureReasonSchema.nullable(),
  errorMessage: z.string().nullable(),
  /** Safe, bounded drift diagnostic (field names only, never content). */
  errorDetail: z.string().max(200).nullable().optional(),
  createdAt: z.string(),
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
})
export type AiOperationPublicRecord = z.infer<typeof AiOperationPublicRecordSchema>

// ── Strict authenticated operation inputs ───────────────────────────────

const BoundedDiscoveryQuestionsSchema = z.array(DiscoveryQuestionSchema).max(100)
const BoundedDiscoveryAnswersSchema = z.record(z.string(), DiscoveryAnswerSchema)
const BoundedIdeaTextSchema = z.string().trim().min(1).max(20_000)

export const AnalyzeIdeaAiInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    ideaText: BoundedIdeaTextSchema,
    platform: ProjectPlatformSchema.optional(),
  })
  .strict()
export type AnalyzeIdeaAiInput = z.infer<typeof AnalyzeIdeaAiInputSchema>

export const GenerateFollowUpQuestionsAiInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    projectId: ProjectIdSchema,
    ideaText: BoundedIdeaTextSchema,
    basicQuestions: BoundedDiscoveryQuestionsSchema,
    answers: BoundedDiscoveryAnswersSchema,
    expectedWriteRevision: z.number().int().min(0).optional(),
  })
  .strict()
export type GenerateFollowUpQuestionsAiInput = z.infer<
  typeof GenerateFollowUpQuestionsAiInputSchema
>

export const RecommendDiscoveryAnswerAiInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    projectId: ProjectIdSchema,
    ideaText: BoundedIdeaTextSchema,
    question: DiscoveryQuestionSchema,
    questions: BoundedDiscoveryQuestionsSchema.optional(),
    answers: BoundedDiscoveryAnswersSchema,
    expectedWriteRevision: z.number().int().min(0).optional(),
  })
  .strict()
export type RecommendDiscoveryAnswerAiInput = z.infer<typeof RecommendDiscoveryAnswerAiInputSchema>

export const RecommendAllDiscoveryAnswersAiInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    projectId: ProjectIdSchema,
    ideaText: BoundedIdeaTextSchema,
    phase: z.enum(['basic', 'follow-up']),
    questions: BoundedDiscoveryQuestionsSchema,
    answers: BoundedDiscoveryAnswersSchema,
    expectedWriteRevision: z.number().int().min(0).optional(),
  })
  .strict()
export type RecommendAllDiscoveryAnswersAiInput = z.infer<
  typeof RecommendAllDiscoveryAnswersAiInputSchema
>

export const RecommendTechStackAiInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    projectId: ProjectIdSchema,
    projectName: z.string().min(1).max(200).optional(),
    confirmedDiscovery: ConfirmedDiscoveryContextSchema,
    architectureMode: ArchitectureModeSchema.optional(),
  })
  .strict()
export type RecommendTechStackAiInput = z.infer<typeof RecommendTechStackAiInputSchema>

export const RetryTechStackCategoryAiInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    projectId: ProjectIdSchema,
    projectName: z.string().min(1).max(200).optional(),
    confirmedDiscovery: ConfirmedDiscoveryContextSchema,
    categoryId: z.string().min(1).max(100),
    architectureMode: ArchitectureModeSchema.optional(),
  })
  .strict()
export type RetryTechStackCategoryAiInput = z.infer<typeof RetryTechStackCategoryAiInputSchema>

export const StartDurableTechStackRecommendationInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    projectId: ProjectIdSchema,
    confirmedDiscovery: ConfirmedDiscoveryContextSchema,
  })
  .strict()
export type StartDurableTechStackRecommendationInput = z.infer<
  typeof StartDurableTechStackRecommendationInputSchema
>

/**
 * Trusted worker executable input persisted on the operation row. It stores
 * only server-computed canonical source revisions, never a full project copy or
 * client-supplied prompts/configuration.
 */
export const DurableTechStackRecommendationExecutableInputSchema = z
  .object({
    projectId: ProjectIdSchema,
    expectedDiscoveryRevision: z.string().min(1),
    expectedStackWriteRevision: z.number().int().min(0),
    expectedProjectRevision: z.number().int().min(0),
    expectedStackRevision: z.string().min(1).nullable(),
  })
  .strict()
export type DurableTechStackRecommendationExecutableInput = z.infer<
  typeof DurableTechStackRecommendationExecutableInputSchema
>

export const FeatureGenerationExecutableInputSchema =
  DurableTechStackRecommendationExecutableInputSchema.extend({
    expectedDiscoveryWriteRevision: z.number().int().min(0),
    expectedCanvasWriteRevision: z.number().int().min(0).optional(),
    expectedStackRevision: z.string().min(1),
  })

export const StartFeatureGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  operationId: AiOperationIdSchema,
  expectedStackWriteRevision: z.number().int().min(0),
})

/**
 * Trusted Spec generation worker input. Every value is server-computed from
 * canonical PostgreSQL state; no prompt, provider setting, project snapshot or
 * client document is stored here.
 */
export const SpecGenerationExecutableInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedProjectRevision: z.number().int().min(0),
  expectedDiscoveryRevision: z.string().min(1),
  expectedStackRevision: z.string().min(1),
  expectedHierarchyRevision: z.string().min(1),
  expectedCanvasWriteRevision: z.number().int().min(0),
  expectedHandoffFingerprint: z.string().min(1),
  /** Present only when an existing Spec document is being regenerated. */
  expectedPrdWriteRevision: z.number().int().min(0).optional(),
  /** Bounded, validated user instruction captured at registration. */
  instruction: z.string().trim().min(1).max(2_000).optional(),
})
export type SpecGenerationExecutableInput = z.infer<typeof SpecGenerationExecutableInputSchema>

/** Trusted AC generation worker input, bound to the canonical accepted Spec. */
export const AcGenerationExecutableInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedPrdDocumentId: z.string().min(1),
  expectedPrdRevision: z.string().min(1),
  expectedMeaningfulPrdRevision: z.string().min(1),
  expectedPrdWriteRevision: z.number().int().min(0),
  expectedFeatureRevision: z.string().min(1),
  /** Present only when an existing AC artifact is being regenerated. */
  expectedAcWriteRevision: z.number().int().min(0).optional(),
  /** Bounded, validated user instruction captured at registration. */
  instruction: z.string().trim().min(1).max(2_000).optional(),
})
export type AcGenerationExecutableInput = z.infer<typeof AcGenerationExecutableInputSchema>

/**
 * Spec registration input. The server resolves the canonical planning source
 * itself; the browser cannot supply a source revision, because a cached canvas
 * snapshot is not an authority and must never invalidate a valid generation.
 * `expectedPrdWriteRevision` remains a meaningful concurrency guard for an
 * existing Spec document.
 */
export const StartSpecGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  /** Present only when regenerating an existing Spec document. */
  expectedPrdWriteRevision: z.number().int().min(0).optional(),
  instruction: z.string().trim().min(1).max(2_000).optional(),
})
export type StartSpecGenerationInput = z.infer<typeof StartSpecGenerationInputSchema>

export const StartAcGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  operationId: AiOperationIdSchema,
  expectedPrdRevision: z.string().min(1),
  expectedMeaningfulPrdRevision: z.string().min(1),
  expectedPrdWriteRevision: z.number().int().min(0),
  instruction: z.string().trim().min(1).max(2_000).optional(),
})
export type StartAcGenerationInput = z.infer<typeof StartAcGenerationInputSchema>

/**
 * Targeted retry: the plan, instruction and ready screens of the referenced
 * draft are reused, and only these frames are generated.
 */
export const DesignFrameRetrySchema = z.strictObject({
  operationId: AiOperationIdSchema,
  frameIds: z.array(z.string().min(1).max(200)).min(1).max(DESIGN_MAX_SCREENS),
})
export type DesignFrameRetry = z.infer<typeof DesignFrameRetrySchema>

/**
 * Trusted Design generation worker input. Every value is server-computed from
 * canonical PostgreSQL state (current Spec, AC, Feature Canvas and Design
 * Direction) plus bounded preconditions; no project snapshot, prompt,
 * provider setting or generated HTML is stored here.
 */
export const DesignGenerationExecutableInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedProjectRevision: z.number().int().min(0),
  expectedSpecDocumentId: z.string().min(1),
  expectedSpecDocumentRevision: z.string().min(1),
  expectedSpecMeaningfulRevision: z.string().min(1),
  expectedSpecWriteRevision: z.number().int().min(0),
  expectedAcDocumentId: z.string().min(1),
  expectedAcRevision: z.string().min(1),
  expectedAcWriteRevision: z.number().int().min(0),
  expectedAcSourcePrdRevision: z.string(),
  expectedAcSourceMeaningfulPrdRevision: z.string(),
  expectedFeatureHierarchyRevision: z.string().min(1),
  designDirectionId: z.string().min(1).max(200),
  designDirectionRevision: z.string().min(1),
  /** Present only when an existing Design artifact is being regenerated. */
  expectedDesignWriteRevision: z.number().int().min(0).optional(),
  /** Bounded, validated user instruction captured at registration. */
  instruction: z.string().trim().min(1).max(DESIGN_MAX_INSTRUCTION_LENGTH).optional(),
  /** Present only when frames of a retained draft are generated again. */
  retry: DesignFrameRetrySchema.optional(),
})
export type DesignGenerationExecutableInput = z.infer<typeof DesignGenerationExecutableInputSchema>

export const StartDesignGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  operationId: AiOperationIdSchema,
  expectedProjectRevision: z.number().int().min(0),
  expectedSpecDocumentRevision: z.string().min(1),
  expectedSpecMeaningfulRevision: z.string().min(1),
  expectedSpecWriteRevision: z.number().int().min(0),
  expectedAcRevision: z.string().min(1),
  expectedAcWriteRevision: z.number().int().min(0),
  /** Present only when regenerating an existing Design artifact. */
  expectedDesignWriteRevision: z.number().int().min(0).optional(),
  instruction: z.string().trim().min(1).max(DESIGN_MAX_INSTRUCTION_LENGTH).optional(),
  retry: DesignFrameRetrySchema.optional(),
})
export type StartDesignGenerationInput = z.infer<typeof StartDesignGenerationInputSchema>

/**
 * Targeted retry: the valid tasks and instruction of the referenced draft are
 * kept, and tasks are generated for these features only.
 */
export const BuildFeatureRetrySchema = z.strictObject({
  operationId: AiOperationIdSchema,
  featureIds: z.array(z.string().min(1).max(200)).min(1).max(BUILD_PROGRESS_LIMITS.maxUnits),
})
export type BuildFeatureRetry = z.infer<typeof BuildFeatureRetrySchema>

/**
 * Trusted Build generation worker input. Every value is server-computed from
 * canonical PostgreSQL state (committed Spec, AC, Feature Canvas, accepted
 * Tech Stack and applicable Design) plus bounded preconditions; no project
 * snapshot, prompt, provider setting or generated task is stored here.
 */
export const BuildGenerationExecutableInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedProjectRevision: z.number().int().min(0),
  expectedSpecDocumentId: z.string().min(1),
  expectedSpecDocumentRevision: z.string().min(1),
  expectedSpecMeaningfulRevision: z.string().min(1),
  expectedSpecWriteRevision: z.number().int().min(0),
  expectedAcDocumentId: z.string().min(1),
  expectedAcRevision: z.string().min(1),
  expectedAcWriteRevision: z.number().int().min(0),
  expectedAcSourcePrdRevision: z.string(),
  expectedAcSourceMeaningfulPrdRevision: z.string(),
  expectedFeatureHierarchyRevision: z.string().min(1),
  expectedStackRevision: z.string(),
  expectedDesignArtifactId: z.string().min(1).optional(),
  expectedDesignVersionId: z.string().min(1).optional(),
  expectedDesignContentRevision: z.string().min(1).optional(),
  expectedDesignDirectionRevision: z.string().min(1).optional(),
  /** Bounded, validated user instruction captured at registration. */
  instruction: z.string().trim().min(1).max(BUILD_MAX_INSTRUCTION_LENGTH).optional(),
  /** Present only when features of a retained draft are generated again. */
  retry: BuildFeatureRetrySchema.optional(),
})
export type BuildGenerationExecutableInput = z.infer<typeof BuildGenerationExecutableInputSchema>

export const StartBuildGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  operationId: AiOperationIdSchema,
  expectedProjectRevision: z.number().int().min(0),
  expectedSpecDocumentRevision: z.string().min(1),
  expectedSpecMeaningfulRevision: z.string().min(1),
  expectedSpecWriteRevision: z.number().int().min(0),
  expectedAcRevision: z.string().min(1),
  expectedAcWriteRevision: z.number().int().min(0),
  instruction: z.string().trim().min(1).max(BUILD_MAX_INSTRUCTION_LENGTH).optional(),
  retry: BuildFeatureRetrySchema.optional(),
})
export type StartBuildGenerationInput = z.infer<typeof StartBuildGenerationInputSchema>

export const RecoverWorkspaceGenerationInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
})
export type RecoverWorkspaceGenerationInput = z.infer<typeof RecoverWorkspaceGenerationInputSchema>

export type RecoverWorkspaceGenerationResult =
  | {
      ok: true
      operationId: string | null
      /** Failed or cancelled operation to retry, preferably one that kept a draft. */
      partialOperationId?: string
    }
  | AiOperationFailure

export const GetAiOperationStatusInputSchema = z
  .object({
    operationId: AiOperationIdSchema,
  })
  .strict()
export type GetAiOperationStatusInput = z.infer<typeof GetAiOperationStatusInputSchema>

export const CancelAiOperationInputSchema = z
  .object({
    operationId: AiOperationIdSchema,
  })
  .strict()
export type CancelAiOperationInput = z.infer<typeof CancelAiOperationInputSchema>

// ── Operation result unions (server transport -> client adapter) ────────

export type AnalyzeIdeaAiResult =
  | { ok: true; operationId: string; result: AnalyzeIdeaResultPayload }
  | AiOperationFailure

export type GenerateFollowUpQuestionsAiResult =
  | { ok: true; operationId: string; result: z.infer<typeof DiscoveryQuestionSchema>[] }
  | AiOperationFailure

export type RecommendDiscoveryAnswerAiResult =
  | { ok: true; operationId: string; result: z.infer<typeof DiscoveryAnswerSchema> }
  | AiOperationFailure

export type RecommendAllDiscoveryAnswersAiResult =
  | { ok: true; operationId: string; result: RecommendAllDiscoveryAnswersResultPayload }
  | AiOperationFailure

export type RecommendTechStackAiResult =
  | { ok: true; operationId: string; result: z.infer<typeof TechStackBaselineSchema> }
  | AiOperationFailure

export type RetryTechStackCategoryAiResult =
  | { ok: true; operationId: string; result: z.infer<typeof StackSelectionItemSchema> }
  | AiOperationFailure

export type StartDurableTechStackRecommendationResult =
  | {
      ok: true
      operationId: string
      /** True when a canonical artifact or existing operation was reused. */
      reused?: boolean
    }
  | AiOperationFailure

export type GetAiOperationStatusResult =
  | { ok: true; operation: AiOperationPublicRecord }
  | AiOperationFailure

export type CancelAiOperationResult =
  | { ok: true; operation: AiOperationPublicRecord }
  | AiOperationFailure
