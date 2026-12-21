import '@tanstack/react-start/server-only'
import { z } from 'zod'
import { buildContextualDefaultQuestions } from '@/features/discovery/content/discovery-fixtures'
import { buildDiscoverySequence } from '@/features/discovery/domain/discovery-sequence'
import { stableJson } from '@/lib/stable-json'
import {
  AnalyzeIdeaAiInputSchema,
  AnalyzeIdeaResultSchema,
  GenerateAdaptiveQuestionsAiInputSchema,
  GenerateFollowUpQuestionsAiInputSchema,
  RecommendAllDiscoveryAnswersAiInputSchema,
  RecommendAllDiscoveryAnswersResultSchema,
  RecommendDiscoveryAnswerAiInputSchema,
  type AnalyzeIdeaAiInput,
  type AnalyzeIdeaAiResult,
  type AnalyzeIdeaResultPayload,
  type GenerateAdaptiveQuestionsAiInput,
  type GenerateAdaptiveQuestionsAiResult,
  type GenerateFollowUpQuestionsAiInput,
  type GenerateFollowUpQuestionsAiResult,
  type RecommendAllDiscoveryAnswersAiInput,
  type RecommendAllDiscoveryAnswersAiResult,
  type RecommendAllDiscoveryAnswersResultPayload,
  type RecommendDiscoveryAnswerAiInput,
  type RecommendDiscoveryAnswerAiResult,
} from '@/schemas/ai'
import {
  DiscoveryAnswerSchema,
  DiscoveryCategoryKeySchema,
  DiscoveryQuestionSchema,
  isAnswerProvided,
  repairQuestionDeclineCoherence,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { computeDiscoveryRevision } from '@/schemas/tech-stack'
import {
  assertTransientPayloadWithinLimit,
  discoverySourceRevisions,
  requireDiscoveryPlanningStage,
  resolveAuthorizedAiProject,
  sha256Fingerprint,
  validatedExpectedWriteRevision,
  verifyDiscoverySourceFresh,
  type AuthorizedAiProjectContext,
} from './context'
import {
  AdaptiveQuestionsModelOutputSchema,
  AnalyzeIdeaModelOutputSchema,
  FollowUpQuestionsModelOutputSchema,
  FollowUpRecommendationsModelOutputSchema,
  RecommendationAnswerModelSchema,
  RecommendAllModelOutputSchema,
  validateAnswersAgainstQuestions,
  validateBaselineAnswersSnapshot,
  validateQuestionList,
  validateRecommendedAnswer,
} from './discovery-schemas'
import {
  buildAdaptiveQuestionsPrompt,
  buildAnalyzeIdeaPrompt,
  buildFollowUpQuestionsPrompt,
  buildFollowUpRecommendationsPrompt,
  buildRecommendAnswerPrompt,
  buildRecommendAllPrompt,
} from './discovery-prompts'
import { AiOperationError, toAiFailure } from './errors'
import { executeStructured, type DomainValidationResult } from './execution'
import { resolveExecutionLimits } from './operation-definitions'
import { runInteractiveOperation } from './operation-runner'
import { resolveAiRuntime, type AiExecutionOverrides } from './runtime'
import { authenticateAiInput } from './transport-helpers'

function invalidResult<T>(errors: string[]): DomainValidationResult<T> {
  return { ok: false, errors }
}

function firstValidationError(errors: string[]): string {
  return errors[0] ?? 'Invalid input.'
}

function shouldPreserveExistingAnswer(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
): boolean {
  if (!answer || !isAnswerProvided(question, answer)) {
    return false
  }
  if (answer.provenance !== 'recommended') {
    return true
  }
  return answer.recommendationConfirmed === true
}

interface DiscoveryQuestionPartition {
  adaptive: DiscoveryQuestion[]
  sequence: DiscoveryQuestion[]
}

/**
 * Validates the transient adaptive-question snapshot against the canonical
 * persisted Discovery draft.
 *
 * The client sends the sequence it is currently showing, which includes the
 * questions already persisted for this project. Those persisted definitions
 * are canonical: an existing draft may legitimately carry older question
 * definitions that stricter current generation rules would reject. Applying
 * generation-time rules to already-persisted questions made every
 * follow-up/recommendation request fail on such drafts, so persisted
 * questions keep their stored definition and only genuinely new questions are
 * held to the generation rules.
 */
function partitionQuestionsAgainstBaseline(
  questions: readonly DiscoveryQuestion[],
  baselineQuestions: readonly DiscoveryQuestion[],
  persistedQuestions: readonly DiscoveryQuestion[] = [],
): DomainValidationResult<DiscoveryQuestionPartition> {
  const baselineIds = new Set(baselineQuestions.map((question) => question.id))
  const persistedById = new Map(persistedQuestions.map((question) => [question.id, question]))
  const adaptiveCandidates = questions
    .filter((question) => !baselineIds.has(question.id))
    .map(repairQuestionDeclineCoherence)
  const persistedCandidates: DiscoveryQuestion[] = []
  const newCandidates: DiscoveryQuestion[] = []
  for (const question of adaptiveCandidates) {
    const persisted = persistedById.get(question.id)
    if (persisted) {
      if (stableJson(persisted) !== stableJson(question)) {
        return invalidResult([
          `Existing adaptive question "${question.id}" does not match the persisted Discovery draft.`,
        ])
      }
      persistedCandidates.push(persisted)
      continue
    }
    newCandidates.push(question)
  }
  const validatedNew = validateQuestionList(newCandidates, { min: 0, max: 100 })
  if (!validatedNew.ok) {
    return validatedNew
  }
  const adaptive = [...persistedCandidates, ...validatedNew.value]
  const sequence = buildDiscoverySequence({
    baselineQuestions,
    adaptiveQuestions: adaptive,
  })
  return { ok: true, value: { adaptive, sequence } }
}

function validateSequenceAnswers(
  sequence: readonly DiscoveryQuestion[],
  answers: Record<string, DiscoveryAnswer>,
): DomainValidationResult<Record<string, DiscoveryAnswer>> {
  return validateAnswersAgainstQuestions(sequence, answers, { tolerateOrphanAnswers: true })
}

function expectedConfirmedRevision(context: AuthorizedAiProjectContext): string | null {
  return context.confirmedDiscovery ? computeDiscoveryRevision(context.confirmedDiscovery) : null
}

function resolveValidatedTargetQuestion(
  inputQuestion: DiscoveryQuestion,
  baselineQuestions: readonly DiscoveryQuestion[],
  adaptiveQuestions: readonly DiscoveryQuestion[],
): DomainValidationResult<DiscoveryQuestion> {
  const baselineMatch = baselineQuestions.find((question) => question.id === inputQuestion.id)
  if (baselineMatch) {
    if (stableJson(inputQuestion) !== stableJson(baselineMatch)) {
      return invalidResult([
        'The target question definition does not match the deterministic baseline question.',
      ])
    }
    return { ok: true, value: baselineMatch }
  }

  const matchingExisting = adaptiveQuestions.find((question) => question.id === inputQuestion.id)
  if (matchingExisting) {
    if (
      stableJson(matchingExisting) !== stableJson(repairQuestionDeclineCoherence(inputQuestion))
    ) {
      return invalidResult(['The target question does not match the sequence question definition.'])
    }
    // Existing adaptive questions keep their canonical persisted definition;
    // generation-time question rules apply only to newly introduced questions.
    return { ok: true, value: matchingExisting }
  }

  const forbiddenIds = new Set(baselineQuestions.map((question) => question.id))
  const validated = validateQuestionList([inputQuestion], {
    min: 1,
    max: 1,
    forbiddenIds,
  })
  if (!validated.ok) {
    return validated
  }
  const target = validated.value[0]
  if (!target) {
    return invalidResult(['The target question is missing.'])
  }
  return { ok: true, value: target }
}

export function validateRecommendationBatch(
  output: z.infer<typeof RecommendAllModelOutputSchema>,
  applicableQuestions: readonly DiscoveryQuestion[],
  sequence: readonly DiscoveryQuestion[],
): DomainValidationResult<{
  recommendations: Array<{ questionId: string; answer: DiscoveryAnswer }>
  followUpQuestions: DiscoveryQuestion[]
}> {
  const questionById = new Map(applicableQuestions.map((question) => [question.id, question]))
  const errors: string[] = []
  const seenIds = new Set<string>()
  const recommendations: Array<{ questionId: string; answer: DiscoveryAnswer }> = []

  for (const recommendation of output.recommendations) {
    if (seenIds.has(recommendation.questionId)) {
      errors.push(`Duplicate recommendation for question "${recommendation.questionId}".`)
      continue
    }
    seenIds.add(recommendation.questionId)
    const question = questionById.get(recommendation.questionId)
    if (!question) {
      errors.push(
        `Recommendation references question "${recommendation.questionId}" which was not requested.`,
      )
      continue
    }
    const validated = validateRecommendedAnswer(question, recommendation.answer)
    if (!validated.ok) {
      errors.push(...validated.errors.map((message) => `${question.id}: ${message}`))
      continue
    }
    recommendations.push({ questionId: question.id, answer: validated.value })
  }
  for (const question of applicableQuestions) {
    if (!seenIds.has(question.id)) {
      errors.push(`Missing recommendation for question "${question.id}".`)
    }
  }

  const existingIds = new Set(sequence.map((question) => question.id))
  const followUps = validateQuestionList(output.followUpQuestions, {
    min: 0,
    max: 3,
    forbiddenIds: existingIds,
  })
  if (!followUps.ok) {
    errors.push(...followUps.errors)
  }

  if (errors.length > 0) {
    return invalidResult(errors)
  }
  return {
    ok: true,
    value: {
      recommendations,
      followUpQuestions: followUps.ok ? followUps.value : [],
    },
  }
}

export function validateFollowUpRecommendationBatch(
  output: z.infer<typeof FollowUpRecommendationsModelOutputSchema>,
  followUpQuestions: readonly DiscoveryQuestion[],
): DomainValidationResult<{
  recommendations: Array<{ questionId: string; answer: DiscoveryAnswer }>
}> {
  const questionById = new Map(followUpQuestions.map((question) => [question.id, question]))
  const errors: string[] = []
  const seenIds = new Set<string>()
  const recommendations: Array<{ questionId: string; answer: DiscoveryAnswer }> = []
  for (const recommendation of output.recommendations) {
    if (seenIds.has(recommendation.questionId)) {
      errors.push(`Duplicate recommendation for question "${recommendation.questionId}".`)
      continue
    }
    seenIds.add(recommendation.questionId)
    const question = questionById.get(recommendation.questionId)
    if (!question) {
      errors.push(
        `Recommendation references question "${recommendation.questionId}" which was not requested.`,
      )
      continue
    }
    const validated = validateRecommendedAnswer(question, recommendation.answer)
    if (!validated.ok) {
      errors.push(...validated.errors.map((message) => `${question.id}: ${message}`))
      continue
    }
    recommendations.push({ questionId: question.id, answer: validated.value })
  }
  for (const question of followUpQuestions) {
    if (!seenIds.has(question.id)) {
      errors.push(`Missing recommendation for question "${question.id}".`)
    }
  }
  if (errors.length > 0) {
    return invalidResult(errors)
  }
  return { ok: true, value: { recommendations } }
}

// ── Account-scoped idea analysis ─────────────────────────────────────────

export async function executeAnalyzeIdeaForAccount(
  accountId: string,
  input: AnalyzeIdeaAiInput,
  overrides?: AiExecutionOverrides,
  signal?: AbortSignal,
): Promise<AnalyzeIdeaAiResult> {
  const operationId = input.operationId ?? globalThis.crypto.randomUUID()
  try {
    assertTransientPayloadWithinLimit(input.ideaText)
    const runtime = resolveAiRuntime(overrides)
    const prompt = buildAnalyzeIdeaPrompt({ ideaText: input.ideaText })
    const fingerprint = sha256Fingerprint({
      operationType: 'discovery.analyze-idea',
      ideaText: input.ideaText,
    })

    const outcome = await runInteractiveOperation<AnalyzeIdeaResultPayload>({
      accountId,
      projectId: null,
      operationType: 'discovery.analyze-idea',
      operationId,
      requestFingerprint: fingerprint,
      sourceRevisions: {},
      modelId: runtime.modelId,
      provider: runtime.provider,
      resultSchema: AnalyzeIdeaResultSchema,
      signal,
      execute: async ({ operationId, hooks, signal }) => {
        const execution = await executeStructured<
          z.infer<typeof AnalyzeIdeaModelOutputSchema>,
          AnalyzeIdeaResultPayload
        >({
          operationId,
          operationType: 'discovery.analyze-idea',
          model: runtime.model,
          modelId: runtime.modelId,
          system: prompt.system,
          prompt: prompt.prompt,
          outputSchema: AnalyzeIdeaModelOutputSchema,
          validate: (value) => {
            const inferredName = value.inferredName.trim()
            const analysisSummary = value.analysisSummary.trim()
            if (inferredName.length === 0 || inferredName.length > 80) {
              return invalidResult(['inferredName must be 1-80 characters.'])
            }
            if (analysisSummary.length === 0 || analysisSummary.length > 500) {
              return invalidResult(['analysisSummary must be 1-500 characters.'])
            }
            return {
              ok: true,
              value: {
                categoryKey: DiscoveryCategoryKeySchema.parse(value.categoryKey),
                inferredName,
                analysisSummary,
                questions: [],
              },
            }
          },
          signal,
          hooks,
          generate: overrides?.structuredGenerator,
          limits: overrides?.limits,
        })
        return execution.value
      },
    })

    return outcome.ok
      ? { ok: true, operationId: outcome.operationId, result: outcome.result }
      : outcome
  } catch (error) {
    return toAiFailure(error, operationId)
  }
}

// ── Project-scoped adaptive questions ────────────────────────────────────

export async function executeGenerateAdaptiveQuestionsForAccount(
  accountId: string,
  input: GenerateAdaptiveQuestionsAiInput,
  overrides?: AiExecutionOverrides,
  signal?: AbortSignal,
): Promise<GenerateAdaptiveQuestionsAiResult> {
  const operationId = input.operationId ?? globalThis.crypto.randomUUID()
  try {
    assertTransientPayloadWithinLimit({
      ideaText: input.ideaText,
      baselineAnswers: input.baselineAnswers,
      existingQuestions: input.existingQuestions ?? [],
    })
    const context = await resolveAuthorizedAiProject(accountId, input.projectId)
    requireDiscoveryPlanningStage(context)
    const baseWriteRevision = validatedExpectedWriteRevision(input.expectedWriteRevision, context)
    const baselineResult = validateBaselineAnswersSnapshot({
      ideaText: input.ideaText,
      answers: input.baselineAnswers,
    })
    if (!baselineResult.ok) {
      return {
        ok: false,
        reason: 'invalid',
        message: firstValidationError(baselineResult.errors),
        operationId,
      }
    }

    // Existing questions come from the persisted draft; repair the legacy
    // required/allowNothingElse incoherence before applying generation rules so
    // an already-persisted draft keeps working.
    const suppliedExistingQuestions = (input.existingQuestions ?? []).map(
      repairQuestionDeclineCoherence,
    )
    const existingResult = input.existingQuestions
      ? validateQuestionList(suppliedExistingQuestions, { min: 0, max: 40 })
      : ({ ok: true, value: [] as DiscoveryQuestion[] } as const)
    if (!existingResult.ok) {
      return {
        ok: false,
        reason: 'invalid',
        message: firstValidationError(existingResult.errors),
        operationId,
      }
    }

    const baselineQuestions = baselineResult.value.baselineQuestions
    const baselineIds = new Set(baselineQuestions.map((question) => question.id))
    const existingById = new Map(existingResult.value.map((question) => [question.id, question]))
    const savedAnswers = context.discoveryDraft?.answers ?? {}
    const answeredExisting = existingResult.value.filter((question) =>
      isAnswerProvided(question, savedAnswers[question.id]),
    )
    const answeredIds = new Set(answeredExisting.map((question) => question.id))
    const runtime = resolveAiRuntime(overrides)
    const prompt = buildAdaptiveQuestionsPrompt({
      ideaText: input.ideaText,
      categoryKey: input.categoryKey,
      projectName: context.row.name,
      baselineQuestions: baselineResult.value.baselineQuestions,
      baselineAnswers: baselineResult.value.answers,
      existingQuestions: existingResult.value,
      existingAnswers: savedAnswers,
    })
    const sourceRevisions = discoverySourceRevisions(context)
    const fingerprint = sha256Fingerprint({
      operationType: 'discovery.generate-adaptive-questions',
      projectId: input.projectId,
      ideaText: input.ideaText,
      categoryKey: input.categoryKey,
      baselineAnswers: input.baselineAnswers,
      existingQuestions: input.existingQuestions ?? [],
      discoveryWriteRevision: baseWriteRevision,
    })

    const outcome = await runInteractiveOperation<DiscoveryQuestion[]>({
      accountId,
      projectId: input.projectId,
      operationType: 'discovery.generate-adaptive-questions',
      operationId,
      requestFingerprint: fingerprint,
      sourceRevisions,
      modelId: runtime.modelId,
      provider: runtime.provider,
      resultSchema: z.array(DiscoveryQuestionSchema),
      signal,
      execute: async ({ operationId, hooks, signal }) => {
        const execution = await executeStructured({
          operationId,
          operationType: 'discovery.generate-adaptive-questions',
          model: runtime.model,
          modelId: runtime.modelId,
          system: prompt.system,
          prompt: prompt.prompt,
          outputSchema: AdaptiveQuestionsModelOutputSchema,
          validate: (value) => {
            const validatedModel = validateQuestionList(value.questions, {
              min: 1,
              max: 10,
              forbiddenIds: baselineIds,
            })
            if (!validatedModel.ok) {
              return validatedModel
            }
            const changedExisting = validatedModel.value.filter((question) => {
              const existing = existingById.get(question.id)
              return existing !== undefined && stableJson(existing) !== stableJson(question)
            })
            if (changedExisting.length > 0) {
              return invalidResult(
                changedExisting.map(
                  (question) =>
                    `Existing adaptive question "${question.id}" must keep its original definition.`,
                ),
              )
            }
            const newQuestions = validatedModel.value.filter(
              (question) => !answeredIds.has(question.id),
            )
            const merged = [...answeredExisting, ...newQuestions]
            const finalValidation = validateQuestionList(merged, {
              min: 1,
              max: 12,
              forbiddenIds: baselineIds,
            })
            if (!finalValidation.ok) {
              return finalValidation
            }
            return { ok: true, value: { questions: finalValidation.value } }
          },
          signal,
          hooks,
          generate: overrides?.structuredGenerator,
          limits: overrides?.limits,
        })
        await verifyDiscoverySourceFresh({
          accountId,
          projectId: input.projectId,
          expectedWriteRevision: baseWriteRevision,
          expectedConfirmedRevision: expectedConfirmedRevision(context),
        })
        return execution.value.questions
      },
    })

    return outcome.ok
      ? { ok: true, operationId: outcome.operationId, result: outcome.result }
      : outcome
  } catch (error) {
    return toAiFailure(error, operationId)
  }
}

// ── Project-scoped follow-up generation ──────────────────────────────────

export async function executeGenerateFollowUpQuestionsForAccount(
  accountId: string,
  input: GenerateFollowUpQuestionsAiInput,
  overrides?: AiExecutionOverrides,
  signal?: AbortSignal,
): Promise<GenerateFollowUpQuestionsAiResult> {
  const operationId = input.operationId ?? globalThis.crypto.randomUUID()
  try {
    assertTransientPayloadWithinLimit({
      ideaText: input.ideaText,
      questions: input.questions,
      answers: input.answers,
    })
    const context = await resolveAuthorizedAiProject(accountId, input.projectId)
    requireDiscoveryPlanningStage(context)
    const baseWriteRevision = validatedExpectedWriteRevision(input.expectedWriteRevision, context)
    const baselineQuestions = buildContextualDefaultQuestions({
      ideaText: input.ideaText,
      answers: input.answers,
    })
    const partition = partitionQuestionsAgainstBaseline(
      input.questions,
      baselineQuestions,
      context.discoveryDraft?.questions ?? [],
    )
    if (!partition.ok) {
      return {
        ok: false,
        reason: 'invalid',
        message: firstValidationError(partition.errors),
        operationId,
      }
    }
    const answersResult = validateSequenceAnswers(partition.value.sequence, input.answers)
    if (!answersResult.ok) {
      return {
        ok: false,
        reason: 'invalid',
        message: firstValidationError(answersResult.errors),
        operationId,
      }
    }

    const existingIds = new Set(partition.value.sequence.map((question) => question.id))
    const runtime = resolveAiRuntime(overrides)
    const prompt = buildFollowUpQuestionsPrompt({
      ideaText: input.ideaText,
      questions: partition.value.sequence,
      answers: input.answers,
    })
    const fingerprint = sha256Fingerprint({
      operationType: 'discovery.generate-follow-up-questions',
      projectId: input.projectId,
      ideaText: input.ideaText,
      questions: input.questions,
      answers: input.answers,
      discoveryWriteRevision: baseWriteRevision,
    })

    const outcome = await runInteractiveOperation<DiscoveryQuestion[]>({
      accountId,
      projectId: input.projectId,
      operationType: 'discovery.generate-follow-up-questions',
      operationId,
      requestFingerprint: fingerprint,
      sourceRevisions: discoverySourceRevisions(context),
      modelId: runtime.modelId,
      provider: runtime.provider,
      resultSchema: z.array(DiscoveryQuestionSchema),
      signal,
      execute: async ({ operationId, hooks, signal }) => {
        const execution = await executeStructured({
          operationId,
          operationType: 'discovery.generate-follow-up-questions',
          model: runtime.model,
          modelId: runtime.modelId,
          system: prompt.system,
          prompt: prompt.prompt,
          outputSchema: FollowUpQuestionsModelOutputSchema,
          validate: (value) => {
            const validated = validateQuestionList(value.questions, {
              min: 0,
              max: 3,
              forbiddenIds: existingIds,
            })
            return validated.ok ? { ok: true, value: { questions: validated.value } } : validated
          },
          signal,
          hooks,
          generate: overrides?.structuredGenerator,
          limits: overrides?.limits,
        })
        await verifyDiscoverySourceFresh({
          accountId,
          projectId: input.projectId,
          expectedWriteRevision: baseWriteRevision,
          expectedConfirmedRevision: expectedConfirmedRevision(context),
        })
        return execution.value.questions
      },
    })

    return outcome.ok
      ? { ok: true, operationId: outcome.operationId, result: outcome.result }
      : outcome
  } catch (error) {
    return toAiFailure(error, operationId)
  }
}

// ── Project-scoped single answer recommendation ──────────────────────────

export async function executeRecommendDiscoveryAnswerForAccount(
  accountId: string,
  input: RecommendDiscoveryAnswerAiInput,
  overrides?: AiExecutionOverrides,
  signal?: AbortSignal,
): Promise<RecommendDiscoveryAnswerAiResult> {
  const operationId = input.operationId ?? globalThis.crypto.randomUUID()
  try {
    assertTransientPayloadWithinLimit({
      ideaText: input.ideaText,
      question: input.question,
      questions: input.questions ?? [],
      answers: input.answers,
    })
    const context = await resolveAuthorizedAiProject(accountId, input.projectId)
    requireDiscoveryPlanningStage(context)
    const baseWriteRevision = validatedExpectedWriteRevision(input.expectedWriteRevision, context)
    const baselineQuestions = buildContextualDefaultQuestions({
      ideaText: input.ideaText,
      answers: input.answers,
    })
    let adaptiveQuestions: DiscoveryQuestion[] = []
    if (input.questions) {
      const partition = partitionQuestionsAgainstBaseline(
        input.questions,
        baselineQuestions,
        context.discoveryDraft?.questions ?? [],
      )
      if (!partition.ok) {
        return {
          ok: false,
          reason: 'invalid',
          message: firstValidationError(partition.errors),
          operationId,
        }
      }
      adaptiveQuestions = partition.value.adaptive
    }
    const targetResult = resolveValidatedTargetQuestion(
      input.question,
      baselineQuestions,
      adaptiveQuestions,
    )
    if (!targetResult.ok) {
      return {
        ok: false,
        reason: 'invalid',
        message: firstValidationError(targetResult.errors),
        operationId,
      }
    }
    const target = targetResult.value
    const sequence = buildDiscoverySequence({
      baselineQuestions,
      adaptiveQuestions: adaptiveQuestions.some((question) => question.id === target.id)
        ? adaptiveQuestions
        : [...adaptiveQuestions, target],
    })
    const answersResult = validateSequenceAnswers(sequence, input.answers)
    if (!answersResult.ok) {
      return {
        ok: false,
        reason: 'invalid',
        message: firstValidationError(answersResult.errors),
        operationId,
      }
    }

    const runtime = resolveAiRuntime(overrides)
    const prompt = buildRecommendAnswerPrompt({
      ideaText: input.ideaText,
      question: target,
      questions: sequence,
      answers: input.answers,
    })
    const fingerprint = sha256Fingerprint({
      operationType: 'discovery.recommend-answer',
      projectId: input.projectId,
      ideaText: input.ideaText,
      question: target,
      questions: input.questions ?? [],
      answers: input.answers,
      discoveryWriteRevision: baseWriteRevision,
    })

    const outcome = await runInteractiveOperation<DiscoveryAnswer>({
      accountId,
      projectId: input.projectId,
      operationType: 'discovery.recommend-answer',
      operationId,
      requestFingerprint: fingerprint,
      sourceRevisions: discoverySourceRevisions(context),
      modelId: runtime.modelId,
      provider: runtime.provider,
      resultSchema: DiscoveryAnswerSchema,
      signal,
      execute: async ({ operationId, hooks, signal }) => {
        const execution = await executeStructured({
          operationId,
          operationType: 'discovery.recommend-answer',
          model: runtime.model,
          modelId: runtime.modelId,
          system: prompt.system,
          prompt: prompt.prompt,
          outputSchema: RecommendationAnswerModelSchema,
          validate: (value) => validateRecommendedAnswer(target, value),
          signal,
          hooks,
          generate: overrides?.structuredGenerator,
          limits: overrides?.limits,
        })
        await verifyDiscoverySourceFresh({
          accountId,
          projectId: input.projectId,
          expectedWriteRevision: baseWriteRevision,
          expectedConfirmedRevision: expectedConfirmedRevision(context),
        })
        const validated = validateRecommendedAnswer(target, execution.value)
        if (!validated.ok) {
          throw new AiOperationError(
            'invalid-output',
            'The generated recommendation was not valid for this question.',
            { retryable: false },
          )
        }
        return validated.value
      },
    })

    return outcome.ok
      ? { ok: true, operationId: outcome.operationId, result: outcome.result }
      : outcome
  } catch (error) {
    return toAiFailure(error, operationId)
  }
}

// ── Project-scoped recommend-all ─────────────────────────────────────────

export async function executeRecommendAllDiscoveryAnswersForAccount(
  accountId: string,
  input: RecommendAllDiscoveryAnswersAiInput,
  overrides?: AiExecutionOverrides,
  signal?: AbortSignal,
): Promise<RecommendAllDiscoveryAnswersAiResult> {
  const operationId = input.operationId ?? globalThis.crypto.randomUUID()
  try {
    assertTransientPayloadWithinLimit({
      ideaText: input.ideaText,
      questions: input.questions,
      baselineQuestions: input.baselineQuestions,
      answers: input.answers,
    })
    const context = await resolveAuthorizedAiProject(accountId, input.projectId)
    requireDiscoveryPlanningStage(context)
    const baseWriteRevision = validatedExpectedWriteRevision(input.expectedWriteRevision, context)
    const baselineQuestions = buildContextualDefaultQuestions({
      ideaText: input.ideaText,
      answers: input.answers,
    })
    if (stableJson(input.baselineQuestions) !== stableJson(baselineQuestions)) {
      return {
        ok: false,
        reason: 'invalid',
        message: 'Baseline question definitions do not match the project context.',
        operationId,
      }
    }
    const partition = partitionQuestionsAgainstBaseline(
      input.questions,
      baselineQuestions,
      context.discoveryDraft?.questions ?? [],
    )
    if (!partition.ok) {
      return {
        ok: false,
        reason: 'invalid',
        message: firstValidationError(partition.errors),
        operationId,
      }
    }
    const sequence = partition.value.sequence
    const answersResult = validateSequenceAnswers(sequence, input.answers)
    if (!answersResult.ok) {
      return {
        ok: false,
        reason: 'invalid',
        message: firstValidationError(answersResult.errors),
        operationId,
      }
    }

    const applicableQuestions = sequence.filter(
      (question) => !shouldPreserveExistingAnswer(question, input.answers[question.id]),
    )
    const runtime = resolveAiRuntime(overrides)
    const prompt = buildRecommendAllPrompt({
      ideaText: input.ideaText,
      sequenceQuestions: sequence,
      answers: input.answers,
      applicableQuestionIds: applicableQuestions.map((question) => question.id),
    })
    const fingerprint = sha256Fingerprint({
      operationType: 'discovery.recommend-all-answers',
      projectId: input.projectId,
      ideaText: input.ideaText,
      questions: input.questions,
      baselineQuestions: input.baselineQuestions,
      answers: input.answers,
      discoveryWriteRevision: baseWriteRevision,
    })

    const outcome = await runInteractiveOperation<RecommendAllDiscoveryAnswersResultPayload>({
      accountId,
      projectId: input.projectId,
      operationType: 'discovery.recommend-all-answers',
      operationId,
      requestFingerprint: fingerprint,
      sourceRevisions: discoverySourceRevisions(context),
      modelId: runtime.modelId,
      provider: runtime.provider,
      resultSchema: RecommendAllDiscoveryAnswersResultSchema,
      signal,
      execute: async ({ operationId, hooks, signal }) => {
        // One coordinated operation attempt budget across both recommend-all
        // phases. Reserve one attempt for the follow-up recommendation phase
        // when the model returns follow-up questions.
        const operationLimits = resolveExecutionLimits(
          'discovery.recommend-all-answers',
          overrides?.limits,
        )
        const firstPhaseMaxAttempts = Math.max(1, operationLimits.maxAttempts - 1)
        const firstExecution = await executeStructured({
          operationId,
          operationType: 'discovery.recommend-all-answers',
          model: runtime.model,
          modelId: runtime.modelId,
          system: prompt.system,
          prompt: prompt.prompt,
          outputSchema: RecommendAllModelOutputSchema,
          validate: (value) => validateRecommendationBatch(value, applicableQuestions, sequence),
          signal,
          hooks,
          generate: overrides?.structuredGenerator,
          limits: { ...overrides?.limits, maxAttempts: firstPhaseMaxAttempts },
        })

        const mergedAnswers: Record<string, DiscoveryAnswer> = { ...input.answers }
        const recommendedQuestionIds: string[] = []
        for (const recommendation of firstExecution.value.recommendations) {
          mergedAnswers[recommendation.questionId] = recommendation.answer
          recommendedQuestionIds.push(recommendation.questionId)
        }
        let finalQuestions = sequence
        const followUps = firstExecution.value.followUpQuestions
        if (followUps.length > 0) {
          const remainingAttempts = operationLimits.maxAttempts - firstExecution.attempts
          if (remainingAttempts < 1) {
            throw new AiOperationError(
              'invalid-output',
              'No attempt budget remains for follow-up recommendations.',
              { retryable: false },
            )
          }
          finalQuestions = [...sequence, ...followUps]
          const priorContext = sequence
            .map((question) => ({
              questionId: question.id,
              prompt: question.prompt,
              answer:
                mergedAnswers[question.id] && !mergedAnswers[question.id]?.uncertain
                  ? serializeAnswerSummary(question, mergedAnswers[question.id])
                  : '',
            }))
            .filter((item) => item.answer.length > 0)
          const followUpPrompt = buildFollowUpRecommendationsPrompt({
            ideaText: input.ideaText,
            followUpQuestions: followUps,
            priorContext,
          })
          const secondExecution = await executeStructured({
            operationId,
            operationType: 'discovery.recommend-all-answers',
            model: runtime.model,
            modelId: runtime.modelId,
            system: followUpPrompt.system,
            prompt: followUpPrompt.prompt,
            outputSchema: FollowUpRecommendationsModelOutputSchema,
            validate: (value) => validateFollowUpRecommendationBatch(value, followUps),
            signal,
            hooks,
            generate: overrides?.structuredGenerator,
            limits: { ...overrides?.limits, maxAttempts: remainingAttempts },
          })
          for (const recommendation of secondExecution.value.recommendations) {
            mergedAnswers[recommendation.questionId] = recommendation.answer
            recommendedQuestionIds.push(recommendation.questionId)
          }
        }

        await verifyDiscoverySourceFresh({
          accountId,
          projectId: input.projectId,
          expectedWriteRevision: baseWriteRevision,
          expectedConfirmedRevision: expectedConfirmedRevision(context),
        })

        const resultPayload: RecommendAllDiscoveryAnswersResultPayload = {
          questions: finalQuestions,
          answers: mergedAnswers,
          recommendedQuestionIds,
        }
        const parsed = RecommendAllDiscoveryAnswersResultSchema.safeParse(resultPayload)
        if (!parsed.success) {
          throw new AiOperationError(
            'invalid-output',
            'The generated recommendations were incomplete.',
            { retryable: false },
          )
        }
        return parsed.data
      },
    })

    return outcome.ok
      ? { ok: true, operationId: outcome.operationId, result: outcome.result }
      : outcome
  } catch (error) {
    return toAiFailure(error, operationId)
  }
}

function serializeAnswerSummary(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
): string {
  if (!answer) return ''
  if (answer.uncertain) return 'Not decided yet'
  const optionLabels = new Map(question.options.map((option) => [option.id, option.label]))
  const parts: string[] = []
  for (const id of answer.selectedIds) {
    const label = optionLabels.get(id)
    if (label) parts.push(label)
  }
  for (const item of answer.customItems) {
    if (item.trim()) parts.push(item.trim())
  }
  if (answer.otherText.trim()) parts.push(answer.otherText.trim())
  if (answer.freeText.trim()) parts.push(answer.freeText.trim())
  if (answer.optionalDeclined) parts.push('Nothing else for now')
  return parts.join(', ')
}

// ── Authenticated server boundary handlers ───────────────────────────────

export async function analyzeIdeaOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<AnalyzeIdeaAiResult> {
  const authenticated = await authenticateAiInput(input, request, AnalyzeIdeaAiInputSchema)
  if (!authenticated.ok) return authenticated
  return executeAnalyzeIdeaForAccount(
    authenticated.accountId,
    authenticated.data,
    overrides,
    request?.signal,
  )
}

export async function generateAdaptiveQuestionsOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<GenerateAdaptiveQuestionsAiResult> {
  const authenticated = await authenticateAiInput(
    input,
    request,
    GenerateAdaptiveQuestionsAiInputSchema,
  )
  if (!authenticated.ok) return authenticated
  return executeGenerateAdaptiveQuestionsForAccount(
    authenticated.accountId,
    authenticated.data,
    overrides,
    request?.signal,
  )
}

export async function generateFollowUpQuestionsOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<GenerateFollowUpQuestionsAiResult> {
  const authenticated = await authenticateAiInput(
    input,
    request,
    GenerateFollowUpQuestionsAiInputSchema,
  )
  if (!authenticated.ok) return authenticated
  return executeGenerateFollowUpQuestionsForAccount(
    authenticated.accountId,
    authenticated.data,
    overrides,
    request?.signal,
  )
}

export async function recommendDiscoveryAnswerOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<RecommendDiscoveryAnswerAiResult> {
  const authenticated = await authenticateAiInput(
    input,
    request,
    RecommendDiscoveryAnswerAiInputSchema,
  )
  if (!authenticated.ok) return authenticated
  return executeRecommendDiscoveryAnswerForAccount(
    authenticated.accountId,
    authenticated.data,
    overrides,
    request?.signal,
  )
}

export async function recommendAllDiscoveryAnswersOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<RecommendAllDiscoveryAnswersAiResult> {
  const authenticated = await authenticateAiInput(
    input,
    request,
    RecommendAllDiscoveryAnswersAiInputSchema,
  )
  if (!authenticated.ok) return authenticated
  return executeRecommendAllDiscoveryAnswersForAccount(
    authenticated.accountId,
    authenticated.data,
    overrides,
    request?.signal,
  )
}
