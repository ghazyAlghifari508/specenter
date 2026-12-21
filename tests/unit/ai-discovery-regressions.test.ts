// @vitest-environment node
/** Real PostgreSQL regression coverage for P06 Discovery AI execution contracts. */
import { APICallError } from 'ai'
import { eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { buildContextualDefaultQuestions } from '@/features/discovery/content/discovery-fixtures'
import {
  createEmptyAnswer,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import type { StructuredGenerator } from '@/server/ai/execution'
import {
  executeGenerateAdaptiveQuestionsForAccount,
  executeGenerateFollowUpQuestionsForAccount,
  executeRecommendAllDiscoveryAnswersForAccount,
  executeRecommendDiscoveryAnswerForAccount,
} from '@/server/ai/discovery-operations'
import { getOperationById, listAttemptsForOperation } from '@/server/ai/operations-store'
import { createDraftProject } from '@/server/project-lifecycle'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeCompletableIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)
const IDEA_TEXT = 'Personal finance web application for daily expenses and monthly budgets.'

function adaptiveQuestion(
  id: string,
  type: DiscoveryQuestion['type'] = 'short-text',
  overrides: Partial<DiscoveryQuestion> = {},
): DiscoveryQuestion {
  return {
    id,
    code: id,
    sectionTitle: 'Project details',
    prompt: `What should ${id} confirm?`,
    helperText: '',
    type,
    presentation: 'rows',
    required: true,
    allowOther: false,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    options: [],
    ...overrides,
  }
}

function validAnswerForQuestion(question: DiscoveryQuestion): DiscoveryAnswer {
  const base = createEmptyAnswer(question.id)
  if (question.type === 'single-choice' || question.type === 'multiple-choice') {
    const option = question.options[0]
    if (option) {
      return { ...base, selectedIds: [option.id] }
    }
    return { ...base, otherSelected: true, otherText: 'Primary option' }
  }
  if (question.type === 'editable-list') {
    return { ...base, customItems: ['Core workflow'] }
  }
  return { ...base, freeText: 'Focused requirement' }
}

function recommendationFields(question: DiscoveryQuestion, freeText?: string) {
  const answer = validAnswerForQuestion(question)
  return {
    selectedIds: answer.selectedIds,
    otherSelected: answer.otherSelected,
    otherText: answer.otherText,
    customItems: answer.customItems,
    freeText: freeText ?? answer.freeText,
    uncertain: answer.uncertain,
    optionalDeclined: answer.optionalDeclined,
  }
}

function structuredResponse(output: unknown) {
  return {
    output,
    usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

function overridesWith(
  generator: StructuredGenerator,
  limits: Partial<{
    timeoutMs: number
    maxOutputTokens: number
    maxAttempts: number
    backoffBaseMs: number
  }> = {},
) {
  return {
    structuredGenerator: generator,
    limits: {
      timeoutMs: 2_000,
      maxOutputTokens: 1_000,
      maxAttempts: 1,
      backoffBaseMs: 0,
      ...limits,
    },
  }
}

function baselineOnlyAnswers(
  ideaText: string,
  answers: Record<string, DiscoveryAnswer>,
): Record<string, DiscoveryAnswer> {
  const baselineQuestions = buildContextualDefaultQuestions({ ideaText, answers })
  const baselineIds = new Set(baselineQuestions.map((question) => question.id))
  return Object.fromEntries(
    Object.entries(answers).filter(([questionId]) => baselineIds.has(questionId)),
  )
}

describe.runIf(HAS_INTEGRATION_ENV)(
  'P06 Discovery AI deterministic regressions (PostgreSQL)',
  () => {
    const actors: ProjectIntegrationActor[] = []
    let actor: ProjectIntegrationActor

    beforeAll(async () => {
      actor = await createProjectIntegrationActor('ai-disc-a')
      actors.push(actor)
    })

    afterAll(async () => {
      const accountIds = actors.map((item) => item.accountId)
      const db = getDatabase()
      await db.delete(schema.usageRecords).where(inArray(schema.usageRecords.accountId, accountIds))
      await db
        .delete(schema.executionOperationAttempts)
        .where(
          inArray(
            schema.executionOperationAttempts.operationId,
            db
              .select({ id: schema.executionOperations.id })
              .from(schema.executionOperations)
              .where(inArray(schema.executionOperations.accountId, accountIds)),
          ),
        )
      await db
        .delete(schema.executionOperations)
        .where(inArray(schema.executionOperations.accountId, accountIds))
      await cleanupProjectIntegrationActors(actors)
      await closeDatabase()
    })

    async function seedDiscoveryProject(
      label: string,
      questions: DiscoveryQuestion[],
      extraAnswers: Record<string, DiscoveryAnswer>,
    ) {
      const draft = makeCompletableIntegrationDiscoveryDraft({
        ideaText: IDEA_TEXT,
        inferredName: `${label} App`,
        analysisSummary: `Summary for ${label}.`,
        categoryKey: 'finance-fintrack',
        questions,
        answers: {
          ...makeCompletableIntegrationDiscoveryDraft({
            ideaText: IDEA_TEXT,
            inferredName: `${label} App`,
            analysisSummary: `Summary for ${label}.`,
            categoryKey: 'finance-fintrack',
          }).answers,
          ...extraAnswers,
        },
      })
      const created = await createDraftProject(
        {
          projectId: makeIntegrationProjectId(label),
          name: `${label} App`,
          description: IDEA_TEXT,
          discoveryDraft: draft,
        },
        actor.request,
      )
      if (!created.ok) throw new Error(`Could not seed discovery project: ${created.reason}`)
      return { project: created.project, draft }
    }

    async function recommendAllInput(label: string, questions: DiscoveryQuestion[]) {
      const manualQuestion = adaptiveQuestion('AQ-manual', 'short-text')
      const manualAnswer: DiscoveryAnswer = {
        ...validAnswerForQuestion(manualQuestion),
        provenance: 'manual',
      }
      const existingQuestions = [manualQuestion, ...questions]
      const seeded = await seedDiscoveryProject(label, existingQuestions, {
        [manualQuestion.id]: manualAnswer,
      })
      const answers: Record<string, DiscoveryAnswer> = {
        ...seeded.draft.answers,
        [manualQuestion.id]: manualAnswer,
      }
      const baselineQuestions = buildContextualDefaultQuestions({ ideaText: IDEA_TEXT, answers })
      return {
        project: seeded.project,
        draft: seeded.draft,
        manualQuestion,
        manualAnswer,
        baselineQuestions,
        existingQuestions,
        input: {
          projectId: seeded.project.id,
          ideaText: IDEA_TEXT,
          questions: existingQuestions,
          baselineQuestions,
          answers,
          expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
        },
      }
    }

    it('recommends every applicable answer atomically while preserving manual answers', async () => {
      const targetOne = adaptiveQuestion('AQ-target-one')
      const targetTwo = adaptiveQuestion('AQ-target-two', 'free-text')
      const setup = await recommendAllInput('manual-preserve', [targetOne, targetTwo])
      const generator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({
          recommendations: [
            {
              questionId: targetOne.id,
              answer: recommendationFields(targetOne, 'Recommended first requirement.'),
            },
            {
              questionId: targetTwo.id,
              answer: recommendationFields(targetTwo, 'Recommended second requirement.'),
            },
          ],
          followUpQuestions: [],
        }),
      )

      const outcome = await executeRecommendAllDiscoveryAnswersForAccount(
        actor.accountId,
        setup.input,
        overridesWith(generator),
      )

      expect(outcome.ok).toBe(true)
      if (!outcome.ok) return
      expect(generator).toHaveBeenCalledTimes(1)
      expect(outcome.result.answers[setup.manualQuestion.id]).toEqual(setup.manualAnswer)
      for (const [questionId, answer] of Object.entries(setup.draft.answers)) {
        expect(outcome.result.answers[questionId]).toEqual(answer)
      }
      expect(outcome.result.answers[targetOne.id]).toMatchObject({
        provenance: 'recommended',
        recommendationConfirmed: false,
        freeText: 'Recommended first requirement.',
      })
      expect(outcome.result.answers[targetTwo.id]).toMatchObject({
        provenance: 'recommended',
        freeText: 'Recommended second requirement.',
      })
      expect(outcome.result.recommendedQuestionIds).toEqual([targetOne.id, targetTwo.id])
    })

    it('rejects a recommendation that tries to overwrite a manual answer and applies no partial batch', async () => {
      const targetOne = adaptiveQuestion('AQ-atomic-one')
      const targetTwo = adaptiveQuestion('AQ-atomic-two')
      const setup = await recommendAllInput('batch-atomicity', [targetOne, targetTwo])
      const overwriteManualGenerator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({
          recommendations: [
            {
              questionId: setup.manualQuestion.id,
              answer: recommendationFields(setup.manualQuestion, 'Overwrite attempt'),
            },
            {
              questionId: targetOne.id,
              answer: recommendationFields(targetOne, 'Recommended one.'),
            },
            {
              questionId: targetTwo.id,
              answer: recommendationFields(targetTwo, 'Recommended two.'),
            },
          ],
          followUpQuestions: [],
        }),
      )

      const overwrite = await executeRecommendAllDiscoveryAnswersForAccount(
        actor.accountId,
        setup.input,
        overridesWith(overwriteManualGenerator),
      )
      expect(overwrite).toMatchObject({ ok: false, reason: 'invalid-output' })

      const missingRecommendationGenerator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({
          recommendations: [
            {
              questionId: targetOne.id,
              answer: recommendationFields(targetOne, 'Only the first answer.'),
            },
          ],
          followUpQuestions: [],
        }),
      )
      const missing = await executeRecommendAllDiscoveryAnswersForAccount(
        actor.accountId,
        setup.input,
        overridesWith(missingRecommendationGenerator),
      )
      expect(missing).toMatchObject({ ok: false, reason: 'invalid-output' })
      if (!missing.ok && missing.operationId) {
        const stored = await getOperationById(missing.operationId)
        expect(stored).toMatchObject({
          status: 'failed',
          result: null,
          errorCode: 'invalid-output',
        })
      }
    })

    it('validates and applies follow-up question recommendations within the same operation', async () => {
      const target = adaptiveQuestion('AQ-follow-target')
      const setup = await recommendAllInput('follow-up', [target])
      const followUp = adaptiveQuestion('FQ-checkout-refund', 'free-text')
      const generator = vi
        .fn<StructuredGenerator>()
        .mockResolvedValueOnce(
          structuredResponse({
            recommendations: [
              {
                questionId: target.id,
                answer: recommendationFields(target, 'Recommended target answer.'),
              },
            ],
            followUpQuestions: [followUp],
          }),
        )
        .mockResolvedValueOnce(
          structuredResponse({
            recommendations: [
              {
                questionId: followUp.id,
                answer: recommendationFields(followUp, 'Refunds return to the original method.'),
              },
            ],
          }),
        )

      const outcome = await executeRecommendAllDiscoveryAnswersForAccount(
        actor.accountId,
        setup.input,
        overridesWith(generator, { maxAttempts: 3 }),
      )

      expect(outcome.ok).toBe(true)
      if (!outcome.ok) return
      expect(generator).toHaveBeenCalledTimes(2)
      expect(outcome.result.questions.map((question) => question.id)).toContain(followUp.id)
      expect(outcome.result.answers[followUp.id]).toMatchObject({
        questionId: followUp.id,
        provenance: 'recommended',
        freeText: 'Refunds return to the original method.',
      })
      expect(outcome.result.recommendedQuestionIds).toEqual([target.id, followUp.id])
    })

    it('shares one operation attempt budget across recommend-all phases', async () => {
      const target = adaptiveQuestion('AQ-budget-target')
      const setup = await recommendAllInput('shared-budget', [target])
      const followUp = adaptiveQuestion('FQ-budget-follow')
      const retryableError = new APICallError({
        message: 'temporary provider failure',
        url: 'https://provider.invalid/test',
        statusCode: 503,
        isRetryable: true,
        requestBodyValues: undefined,
        data: undefined,
      })
      const generator = vi
        .fn<StructuredGenerator>()
        .mockResolvedValueOnce(
          structuredResponse({
            recommendations: [
              {
                questionId: target.id,
                answer: recommendationFields(target, 'Recommended target answer.'),
              },
            ],
            followUpQuestions: [followUp],
          }),
        )
        .mockRejectedValue(retryableError)

      const outcome = await executeRecommendAllDiscoveryAnswersForAccount(
        actor.accountId,
        setup.input,
        overridesWith(generator, { maxAttempts: 3 }),
      )

      expect(outcome).toMatchObject({ ok: false, reason: 'provider' })
      expect(generator).toHaveBeenCalledTimes(3)
      if (!outcome.ok && outcome.operationId) {
        expect(await listAttemptsForOperation(outcome.operationId)).toHaveLength(3)
      }
    })

    it('rejects a stale single recommendation after Discovery changes during generation', async () => {
      const target = adaptiveQuestion('AQ-stale-target', 'free-text')
      const seeded = await seedDiscoveryProject('stale-single', [target], {})
      const baselineQuestions = buildContextualDefaultQuestions({
        ideaText: IDEA_TEXT,
        answers: seeded.draft.answers,
      })
      const generator = vi.fn<StructuredGenerator>(async () => {
        await getDatabase()
          .update(schema.projects)
          .set({ discoveryWriteRevision: sql`${schema.projects.discoveryWriteRevision} + 1` })
          .where(eq(schema.projects.id, seeded.project.id))
        return structuredResponse({
          selectedIds: [],
          otherSelected: false,
          otherText: '',
          customItems: [],
          freeText: 'Recommended but stale.',
          uncertain: false,
          optionalDeclined: false,
        })
      })

      const outcome = await executeRecommendDiscoveryAnswerForAccount(
        actor.accountId,
        {
          projectId: seeded.project.id,
          ideaText: IDEA_TEXT,
          question: target,
          questions: [target],
          answers: seeded.draft.answers,
          expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
        },
        overridesWith(generator),
      )

      expect(outcome).toMatchObject({ ok: false, reason: 'stale' })
      expect(generator).toHaveBeenCalledTimes(1)
      if (!outcome.ok && outcome.operationId) {
        const stored = await getOperationById(outcome.operationId)
        expect(stored).toMatchObject({ status: 'failed', errorCode: 'stale', result: null })
      }
      expect(baselineQuestions.length).toBeGreaterThan(0)
    })

    it('preserves existing adaptive questions and rejects changed or colliding definitions', async () => {
      const existing = adaptiveQuestion('AQ-existing')
      const existingAnswer: DiscoveryAnswer = {
        ...validAnswerForQuestion(existing),
        provenance: 'manual',
      }
      const seeded = await seedDiscoveryProject('adaptive-preserve', [existing], {
        [existing.id]: existingAnswer,
      })
      const baselineAnswers = baselineOnlyAnswers(IDEA_TEXT, seeded.draft.answers)
      const newQuestion = adaptiveQuestion('AQ-new-question')
      const baseInput = {
        projectId: seeded.project.id,
        ideaText: IDEA_TEXT,
        categoryKey: 'finance-fintrack' as const,
        projectName: seeded.project.name,
        baselineAnswers,
        existingQuestions: [existing],
        expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
      }

      const preserveGenerator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({ questions: [newQuestion] }),
      )
      const preserved = await executeGenerateAdaptiveQuestionsForAccount(
        actor.accountId,
        baseInput,
        overridesWith(preserveGenerator),
      )
      expect(preserved.ok).toBe(true)
      if (preserved.ok) {
        expect(preserved.result.map((question) => question.id)).toEqual([
          existing.id,
          newQuestion.id,
        ])
        expect(preserved.result[0]).toMatchObject({ id: existing.id, prompt: existing.prompt })
      }

      const changedGenerator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({
          questions: [{ ...existing, prompt: 'Changed existing definition' }, newQuestion],
        }),
      )
      const changed = await executeGenerateAdaptiveQuestionsForAccount(
        actor.accountId,
        baseInput,
        overridesWith(changedGenerator),
      )
      expect(changed).toMatchObject({ ok: false, reason: 'invalid-output' })
    })

    it('accepts a persisted draft whose legacy required question also allowed nothing else', async () => {
      const legacyQuestion = adaptiveQuestion('AQ-legacy-decline', 'single-choice', {
        allowNothingElse: true,
        options: [
          { id: 'legacy-option-a', label: 'Legacy option A' },
          { id: 'legacy-option-b', label: 'Legacy option B' },
        ],
      })
      const legacyAnswer = validAnswerForQuestion(legacyQuestion)
      const seeded = await seedDiscoveryProject('legacy-decline', [legacyQuestion], {
        [legacyQuestion.id]: legacyAnswer,
      })
      const baselineQuestions = buildContextualDefaultQuestions({
        ideaText: IDEA_TEXT,
        answers: seeded.draft.answers,
      })
      const followUp = adaptiveQuestion('AQ-follow-up-new')
      const followUpGenerator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({ questions: [followUp] }),
      )

      const followUps = await executeGenerateFollowUpQuestionsForAccount(
        actor.accountId,
        {
          projectId: seeded.project.id,
          ideaText: IDEA_TEXT,
          questions: [...baselineQuestions, legacyQuestion],
          answers: seeded.draft.answers,
          expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
        },
        overridesWith(followUpGenerator),
      )
      expect(followUps.ok).toBe(true)
      if (followUps.ok) {
        expect(followUps.result.map((question) => question.id)).toEqual([followUp.id])
      }

      const adaptiveGenerator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({ questions: [adaptiveQuestion('AQ-new-question')] }),
      )
      const adaptive = await executeGenerateAdaptiveQuestionsForAccount(
        actor.accountId,
        {
          projectId: seeded.project.id,
          ideaText: IDEA_TEXT,
          categoryKey: 'finance-fintrack',
          projectName: seeded.project.name,
          baselineAnswers: baselineOnlyAnswers(IDEA_TEXT, seeded.draft.answers),
          existingQuestions: [legacyQuestion],
          expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
        },
        overridesWith(adaptiveGenerator),
      )
      expect(adaptive.ok).toBe(true)
      if (adaptive.ok) {
        expect(adaptive.result[0]).toMatchObject({ id: legacyQuestion.id })
      }
    })
  },
)
