import '@tanstack/react-start/server-only'
import { z } from 'zod'
import { buildContextualDefaultQuestions } from '@/features/discovery/content/discovery-fixtures'
import { buildDiscoverySequence } from '@/features/discovery/domain/discovery-sequence'
import { stableJson } from '@/lib/stable-json'
import {
  AnalyzeIdeaAiInputSchema,
  AnalyzeIdeaResultSchema,
  RecommendAllDiscoveryAnswersResultSchema,
  RecommendDiscoveryAnswerAiInputSchema,
  type AnalyzeIdeaAiInput,
  type AnalyzeIdeaAiResult,
  type AnalyzeIdeaResultPayload,
  type GenerateFollowUpQuestionsAiInput,
  type GenerateFollowUpQuestionsAiResult,
  type RecommendAllDiscoveryAnswersAiInput,
  type RecommendAllDiscoveryAnswersAiResult,
  type RecommendAllDiscoveryAnswersResultPayload,
  type RecommendDiscoveryAnswerAiInput,
  type RecommendDiscoveryAnswerAiResult,
} from '@/schemas/ai'
import {
  canAdvanceQuestion,
  createEmptyAnswer,
  DiscoveryAnswerSchema,
  DiscoveryCategoryKeySchema,
  DiscoveryQuestionSchema,
  isAnswerProvided,
  repairQuestionDeclineCoherence,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import { DEFAULT_PROJECT_PLATFORM, type ProjectPlatform } from '@/schemas/project'
import { computeDiscoveryRevision } from '@/schemas/tech-stack'
import {
  assertTransientPayloadWithinLimit,
  discoverySourceRevisions,
  requireDiscoveryPlanningStage,
  resolveAuthorizedAiProject,
  resolveContextProjectPlatform,
  sha256Fingerprint,
  validatedExpectedWriteRevision,
  verifyDiscoverySourceFresh,
  type AuthorizedAiProjectContext,
} from './context'
import {
  AnalyzeIdeaModelOutputSchema,
  FollowUpQuestionsModelOutputSchema,
  RecommendationAnswerModelSchema,
  RecommendAllModelOutputSchema,
  validateAnswersAgainstQuestions,
  validateQuestionList,
  validateRecommendedAnswer,
} from './discovery-schemas'
import {
  buildAnalyzeIdeaPrompt,
  buildFollowUpQuestionsPrompt,
  buildRecommendAnswerPrompt,
  buildRecommendAllPrompt,
} from './discovery-prompts'
import { AiOperationError, toAiFailure } from './errors'
import { executeStructured, type DomainValidationResult } from './execution'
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
  if (!answer || answer.uncertain) {
    return false
  }
  return isAnswerProvided(question, answer)
}

/** Incremental events emitted by streamed Discovery operations. */
export interface DiscoveryGenerationObserver {
  onStage?: (stage: 'preparing' | 'generating' | 'reviewing' | 'recommending') => void
  onQuestion?: (question: DiscoveryQuestion) => void
  onRecommendation?: (recommendation: { questionId: string; answer: DiscoveryAnswer }) => void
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
): DomainValidationResult<{
  recommendations: Array<{ questionId: string; answer: DiscoveryAnswer }>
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
    const platform = input.platform ?? DEFAULT_PROJECT_PLATFORM
    const prompt = buildAnalyzeIdeaPrompt({ ideaText: input.ideaText, platform })
    const fingerprint = sha256Fingerprint({
      operationType: 'discovery.analyze-idea',
      ideaText: input.ideaText,
      platform,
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

// ── Project-scoped follow-up batch generation ────────────────────────────

function validateCompletedBasicAnswers(options: {
  ideaText: string
  basicQuestions: readonly DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  platform: ProjectPlatform
}): DomainValidationResult<{
  baselineQuestions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
}> {
  const baselineQuestions = buildContextualDefaultQuestions({
    ideaText: options.ideaText,
    answers: options.answers,
    platform: options.platform,
  })
  if (stableJson(options.basicQuestions) !== stableJson(baselineQuestions)) {
    return invalidResult(['Basic question definitions do not match the project context.'])
  }
  const baselineIds = new Set(baselineQuestions.map((question) => question.id))
  const basicAnswers = Object.fromEntries(
    baselineQuestions.map((question) => [
      question.id,
      options.answers[question.id] ?? createEmptyAnswer(question.id),
    ]),
  )
  const validated = validateAnswersAgainstQuestions(baselineQuestions, basicAnswers)
  if (!validated.ok) {
    return validated
  }
  const incomplete = baselineQuestions.filter(
    (question) => question.required && !canAdvanceQuestion(question, validated.value[question.id]),
  )
  if (incomplete.length > 0) {
    return invalidResult([
      `Complete the basic questions before generating follow-ups: ${incomplete
        .map((question) => question.id)
        .join(', ')}.`,
    ])
  }
  // Keep only baseline answers as the generation input; orphan answers from a
  // previous follow-up batch stay in the draft but never affect this context.
  const scopedAnswers = Object.fromEntries(
    [...baselineIds].map((questionId) => [
      questionId,
      validated.value[questionId] ?? createEmptyAnswer(questionId),
    ]),
  )
  return { ok: true, value: { baselineQuestions, answers: scopedAnswers } }
}

export async function executeGenerateFollowUpQuestionsForAccount(
  accountId: string,
  input: GenerateFollowUpQuestionsAiInput,
  overrides?: AiExecutionOverrides,
  signal?: AbortSignal,
  observer?: DiscoveryGenerationObserver,
): Promise<GenerateFollowUpQuestionsAiResult> {
  const operationId = input.operationId ?? globalThis.crypto.randomUUID()
  try {
    assertTransientPayloadWithinLimit({
      ideaText: input.ideaText,
      basicQuestions: input.basicQuestions,
      answers: input.answers,
    })
    const context = await resolveAuthorizedAiProject(accountId, input.projectId)
    requireDiscoveryPlanningStage(context)
    const baseWriteRevision = validatedExpectedWriteRevision(input.expectedWriteRevision, context)
    const basicResult = validateCompletedBasicAnswers({
      ideaText: input.ideaText,
      basicQuestions: input.basicQuestions,
      answers: input.answers,
      platform: resolveContextProjectPlatform(context),
    })
    if (!basicResult.ok) {
      return {
        ok: false,
        reason: 'invalid',
        message: firstValidationError(basicResult.errors),
        operationId,
      }
    }
    const baselineQuestions = basicResult.value.baselineQuestions
    const baselineIds = new Set(baselineQuestions.map((question) => question.id))
    const persistedIds = new Set(
      (context.discoveryDraft?.questions ?? []).map((question) => question.id),
    )
    const forbiddenQuestionIds = new Set([...baselineIds, ...persistedIds])
    const emittedQuestionIds = new Set<string>()
    const emitPartialQuestions = (partial: unknown) => {
      const record =
        typeof partial === 'object' && partial !== null
          ? (partial as { questions?: unknown })
          : null
      if (!Array.isArray(record?.questions)) return
      // Every item followed by another item is structurally complete; the
      // last item may still be receiving tokens, so it is emitted on completion.
      for (const candidate of record.questions.slice(0, -1)) {
        const parsed = DiscoveryQuestionSchema.safeParse(candidate)
        if (!parsed.success || emittedQuestionIds.has(parsed.data.id)) continue
        const validated = validateQuestionList([parsed.data], {
          min: 1,
          max: 1,
          forbiddenIds: forbiddenQuestionIds,
        })
        if (!validated.ok) continue
        const question = validated.value[0]
        if (!question) continue
        emittedQuestionIds.add(question.id)
        observer?.onQuestion?.(question)
      }
    }
    const runtime = resolveAiRuntime(overrides)
    const prompt = buildFollowUpQuestionsPrompt({
      platform: resolveContextProjectPlatform(context),
      ideaText: input.ideaText,
      basicQuestions: baselineQuestions,
      answers: basicResult.value.answers,
    })
    const fingerprint = sha256Fingerprint({
      operationType: 'discovery.generate-follow-up-questions',
      projectId: input.projectId,
      ideaText: input.ideaText,
      basicQuestions: baselineQuestions,
      answers: basicResult.value.answers,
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
        observer?.onStage?.('generating')
        const canStream = Boolean(
          observer?.onQuestion && (overrides?.structuredStreamGenerator || runtime.model),
        )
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
              max: 6,
              forbiddenIds: baselineIds,
            })
            if (!validated.ok) {
              return validated
            }
            const duplicatePersisted = validated.value.find(
              (question) =>
                persistedIds.has(question.id) &&
                stableJson(
                  context.discoveryDraft?.questions.find((item) => item.id === question.id),
                ) !== stableJson(question),
            )
            if (duplicatePersisted) {
              return invalidResult([
                `Follow-up question "${duplicatePersisted.id}" collides with a persisted question definition.`,
              ])
            }
            return { ok: true, value: { questions: validated.value } }
          },
          signal,
          hooks,
          generate: overrides?.structuredGenerator,
          ...(canStream
            ? {
                stream: {
                  ...(overrides?.structuredStreamGenerator
                    ? { generate: overrides.structuredStreamGenerator }
                    : {}),
                  onPartial: (partial: unknown) => emitPartialQuestions(partial),
                },
              }
            : {}),
          limits: overrides?.limits,
        })
        await verifyDiscoverySourceFresh({
          accountId,
          projectId: input.projectId,
          expectedWriteRevision: baseWriteRevision,
          expectedConfirmedRevision: expectedConfirmedRevision(context),
        })
        for (const question of execution.value.questions) {
          if (emittedQuestionIds.has(question.id)) continue
          emittedQuestionIds.add(question.id)
          observer?.onQuestion?.(question)
        }
        observer?.onStage?.('reviewing')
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
      platform: resolveContextProjectPlatform(context),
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
      platform: resolveContextProjectPlatform(context),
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
  observer?: DiscoveryGenerationObserver,
): Promise<RecommendAllDiscoveryAnswersAiResult> {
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
      platform: resolveContextProjectPlatform(context),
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

    const phaseQuestions = input.phase === 'basic' ? baselineQuestions : partition.value.adaptive
    const applicableQuestions = phaseQuestions.filter(
      (question) => !shouldPreserveExistingAnswer(question, input.answers[question.id]),
    )
    const applicableById = new Map(applicableQuestions.map((question) => [question.id, question]))
    const emittedRecommendationKeys = new Map<string, string>()
    const emitRecommendation = (questionId: string, candidate: unknown) => {
      const question = applicableById.get(questionId)
      if (!question || !observer?.onRecommendation) return
      const validated = validateRecommendedAnswer(question, candidate)
      if (!validated.ok) return
      const key = stableJson(validated.value)
      if (emittedRecommendationKeys.get(questionId) === key) return
      emittedRecommendationKeys.set(questionId, key)
      observer.onRecommendation({ questionId, answer: validated.value })
    }
    const emitPartialRecommendations = (partial: unknown) => {
      const record =
        typeof partial === 'object' && partial !== null
          ? (partial as { recommendations?: unknown })
          : null
      if (!Array.isArray(record?.recommendations)) return
      // Items followed by another item are structurally complete; the last
      // item may still be receiving tokens and is emitted on completion.
      for (const candidate of record.recommendations.slice(0, -1)) {
        if (typeof candidate !== 'object' || candidate === null) continue
        const questionId =
          'questionId' in candidate && typeof candidate.questionId === 'string'
            ? candidate.questionId
            : null
        const answer = 'answer' in candidate ? candidate.answer : undefined
        if (questionId && answer !== undefined) {
          emitRecommendation(questionId, answer)
        }
      }
    }
    const runtime = resolveAiRuntime(overrides)
    const canStream = Boolean(
      observer?.onRecommendation && (overrides?.structuredStreamGenerator || runtime.model),
    )
    const prompt = buildRecommendAllPrompt({
      platform: resolveContextProjectPlatform(context),
      ideaText: input.ideaText,
      sequenceQuestions: sequence,
      answers: input.answers,
      applicableQuestionIds: applicableQuestions.map((question) => question.id),
    })
    const fingerprint = sha256Fingerprint({
      operationType: 'discovery.recommend-all-answers',
      projectId: input.projectId,
      ideaText: input.ideaText,
      phase: input.phase,
      questions: input.questions,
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
        // One structured batch request for every unanswered question in the
        // current phase. Follow-up question generation is a separate operation.
        if (applicableQuestions.length === 0) {
          return {
            answers: input.answers,
            recommendedQuestionIds: [],
          }
        }
        observer?.onStage?.('recommending')
        const execution = await executeStructured({
          operationId,
          operationType: 'discovery.recommend-all-answers',
          model: runtime.model,
          modelId: runtime.modelId,
          system: prompt.system,
          prompt: prompt.prompt,
          outputSchema: RecommendAllModelOutputSchema,
          validate: (value) => validateRecommendationBatch(value, applicableQuestions),
          signal,
          hooks,
          generate: overrides?.structuredGenerator,
          ...(canStream
            ? {
                stream: {
                  ...(overrides?.structuredStreamGenerator
                    ? { generate: overrides.structuredStreamGenerator }
                    : {}),
                  onPartial: (partial: unknown) => emitPartialRecommendations(partial),
                },
              }
            : {}),
          limits: overrides?.limits,
        })

        const mergedAnswers: Record<string, DiscoveryAnswer> = { ...input.answers }
        const recommendedQuestionIds: string[] = []
        for (const recommendation of execution.value.recommendations) {
          mergedAnswers[recommendation.questionId] = recommendation.answer
        }

        // Contextual options can depend on other answers (for example,
        // capability selections can change constraint options). Re-validate
        // every recommended answer against the final merged context so the
        // client never receives a draft the canonical save rejects. A
        // recommendation that became invalid is dropped, not coerced.
        const finalBaselineQuestions = buildContextualDefaultQuestions({
          ideaText: input.ideaText,
          answers: mergedAnswers,
          platform: resolveContextProjectPlatform(context),
        })
        const finalSequence = buildDiscoverySequence({
          baselineQuestions: finalBaselineQuestions,
          adaptiveQuestions: partition.value.adaptive,
        })
        const finalQuestionById = new Map(finalSequence.map((question) => [question.id, question]))
        for (const recommendation of execution.value.recommendations) {
          const finalQuestion = finalQuestionById.get(recommendation.questionId)
          if (!finalQuestion) {
            delete mergedAnswers[recommendation.questionId]
            continue
          }
          const validated = validateRecommendedAnswer(finalQuestion, recommendation.answer)
          if (!validated.ok) {
            delete mergedAnswers[recommendation.questionId]
            continue
          }
          mergedAnswers[recommendation.questionId] = validated.value
          recommendedQuestionIds.push(recommendation.questionId)
        }
        const finalValidation = validateAnswersAgainstQuestions(finalSequence, mergedAnswers, {
          tolerateOrphanAnswers: true,
        })
        if (!finalValidation.ok) {
          throw new AiOperationError(
            'invalid-output',
            'The generated recommendations were incomplete.',
            { retryable: false },
          )
        }

        await verifyDiscoverySourceFresh({
          accountId,
          projectId: input.projectId,
          expectedWriteRevision: baseWriteRevision,
          expectedConfirmedRevision: expectedConfirmedRevision(context),
        })

        for (const questionId of recommendedQuestionIds) {
          emitRecommendation(questionId, mergedAnswers[questionId])
        }
        const resultPayload: RecommendAllDiscoveryAnswersResultPayload = {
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
