import { z } from 'zod'
import {
  ConfirmedDiscoveryContextSchema,
  DiscoveryAnswerSchema,
  DiscoveryCategoryKeySchema,
  DiscoveryQuestionSchema,
} from './discovery'
import { ProjectIdSchema } from './project'
import {
  FeatureGenerationHandoffSchema,
  StackSelectionItemSchema,
  TechStackBaselineSchema,
} from './tech-stack'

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
  'unavailable',
] as const
export const AiFailureReasonSchema = z.enum(AI_FAILURE_REASON_VALUES)
export type AiFailureReason = z.infer<typeof AiFailureReasonSchema>

export interface AiOperationFailure {
  ok: false
  reason: AiFailureReason
  message: string
  operationId?: string
}

/** Analysis result contract preserved from the existing Discovery service. */
export const AnalyzeIdeaResultSchema = z.object({
  categoryKey: DiscoveryCategoryKeySchema,
  inferredName: z.string().min(1).max(200),
  analysisSummary: z.string().min(1).max(2_000),
  questions: z.array(DiscoveryQuestionSchema),
})
export type AnalyzeIdeaResultPayload = z.infer<typeof AnalyzeIdeaResultSchema>

export const RecommendAllDiscoveryAnswersResultSchema = z.object({
  questions: z.array(DiscoveryQuestionSchema),
  answers: z.record(z.string(), DiscoveryAnswerSchema),
  recommendedQuestionIds: z.array(z.string().min(1)),
})
export type RecommendAllDiscoveryAnswersResultPayload = z.infer<
  typeof RecommendAllDiscoveryAnswersResultSchema
>

/** Discriminated validated result payload persisted per operation type. */
export const AiOperationResultPayloadSchema = z.discriminatedUnion('operationType', [
  z.object({
    operationType: z.literal('tech-stack.generate-features'),
    result: FeatureGenerationHandoffSchema,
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

export const AiOperationPublicRecordSchema = z.object({
  id: AiOperationIdSchema,
  projectId: ProjectIdSchema.nullable(),
  operationType: AiOperationTypeSchema,
  executionMode: AiOperationExecutionModeSchema,
  status: AiOperationStatusSchema,
  modelId: z.string().min(1),
  attemptCount: z.number().int().min(0),
  result: AiOperationResultPayloadSchema.nullable(),
  errorCode: AiFailureReasonSchema.nullable(),
  errorMessage: z.string().nullable(),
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
const BoundedCategoryKeySchema = DiscoveryCategoryKeySchema

export const AnalyzeIdeaAiInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    ideaText: BoundedIdeaTextSchema,
  })
  .strict()
export type AnalyzeIdeaAiInput = z.infer<typeof AnalyzeIdeaAiInputSchema>

export const GenerateAdaptiveQuestionsAiInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    projectId: ProjectIdSchema,
    ideaText: BoundedIdeaTextSchema,
    categoryKey: BoundedCategoryKeySchema,
    projectName: z.string().min(1).max(200),
    baselineAnswers: BoundedDiscoveryAnswersSchema,
    existingQuestions: BoundedDiscoveryQuestionsSchema.optional(),
    expectedWriteRevision: z.number().int().min(0).optional(),
  })
  .strict()
export type GenerateAdaptiveQuestionsAiInput = z.infer<
  typeof GenerateAdaptiveQuestionsAiInputSchema
>

export const GenerateFollowUpQuestionsAiInputSchema = z
  .object({
    operationId: AiOperationIdSchema.optional(),
    projectId: ProjectIdSchema,
    ideaText: BoundedIdeaTextSchema,
    questions: BoundedDiscoveryQuestionsSchema,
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
    questions: BoundedDiscoveryQuestionsSchema,
    baselineQuestions: z.array(DiscoveryQuestionSchema).max(20),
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

export type GenerateAdaptiveQuestionsAiResult =
  | { ok: true; operationId: string; result: z.infer<typeof DiscoveryQuestionSchema>[] }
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
  | { ok: true; operationId: string }
  | AiOperationFailure

export type GetAiOperationStatusResult =
  | { ok: true; operation: AiOperationPublicRecord }
  | AiOperationFailure

export type CancelAiOperationResult =
  | { ok: true; operation: AiOperationPublicRecord }
  | AiOperationFailure
