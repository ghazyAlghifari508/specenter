// @vitest-environment node
/** Real PostgreSQL regression coverage for P06 Discovery AI execution contracts. */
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
import type { StructuredGenerator, StructuredStreamGenerator } from '@/server/ai/execution'
import {
  executeGenerateFollowUpQuestionsForAccount,
  executeRecommendAllDiscoveryAnswersForAccount,
  executeRecommendDiscoveryAnswerForAccount,
} from '@/server/ai/discovery-operations'
import { getOperationById } from '@/server/ai/operations-store'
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

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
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
      const baselineQuestions = buildContextualDefaultQuestions({
        ideaText: IDEA_TEXT,
        answers,
        platform: 'web',
      })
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
          phase: 'follow-up' as const,
          questions: [...baselineQuestions, ...existingQuestions],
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

    it('rejects a stale single recommendation after Discovery changes during generation', async () => {
      const target = adaptiveQuestion('AQ-stale-target', 'free-text')
      const seeded = await seedDiscoveryProject('stale-single', [target], {})
      const baselineQuestions = buildContextualDefaultQuestions({
        ideaText: IDEA_TEXT,
        answers: seeded.draft.answers,
        platform: 'web',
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

    it('generates one follow-up batch from completed basic answers and allows zero follow-ups', async () => {
      const legacyQuestion = adaptiveQuestion('AQ-legacy-decline', 'single-choice', {
        allowNothingElse: true,
        options: [
          { id: 'legacy-option-a', label: 'Legacy option A' },
          { id: 'legacy-option-b', label: 'Legacy option B' },
        ],
      })
      const seeded = await seedDiscoveryProject('follow-up-batch', [legacyQuestion], {
        [legacyQuestion.id]: validAnswerForQuestion(legacyQuestion),
      })
      const basicQuestions = buildContextualDefaultQuestions({
        ideaText: IDEA_TEXT,
        answers: seeded.draft.answers,
        platform: 'web',
      })
      const followUp = adaptiveQuestion('FQ-checkout-refund', 'free-text')
      const generator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({ questions: [followUp] }),
      )

      const followUps = await executeGenerateFollowUpQuestionsForAccount(
        actor.accountId,
        {
          projectId: seeded.project.id,
          ideaText: IDEA_TEXT,
          basicQuestions,
          answers: seeded.draft.answers,
          expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
        },
        overridesWith(generator),
      )
      expect(followUps.ok).toBe(true)
      if (followUps.ok) {
        expect(followUps.result.map((question) => question.id)).toEqual([followUp.id])
      }
      expect(generator).toHaveBeenCalledTimes(1)

      const zeroGenerator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({ questions: [] }),
      )
      const zero = await executeGenerateFollowUpQuestionsForAccount(
        actor.accountId,
        {
          projectId: seeded.project.id,
          ideaText: IDEA_TEXT,
          basicQuestions,
          answers: seeded.draft.answers,
          expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
        },
        overridesWith(zeroGenerator),
      )
      expect(zero).toMatchObject({ ok: true, result: [] })
    })

    it('emits validated follow-up questions incrementally from streamed partials', async () => {
      const seeded = await seedDiscoveryProject('follow-up-stream', [], {})
      const basicQuestions = buildContextualDefaultQuestions({
        ideaText: IDEA_TEXT,
        answers: seeded.draft.answers,
        platform: 'web',
      })
      const first = adaptiveQuestion('FQ-stream-one', 'short-text')
      const second = adaptiveQuestion('FQ-stream-two', 'short-text')
      const gate = deferred<void>()
      const stream = vi.fn<StructuredStreamGenerator>(() => ({
        partials: (async function* () {
          yield { questions: [first, { id: 'FQ-incomplete' }] }
          await gate.promise
          yield { questions: [first, second] }
        })(),
        completed: Promise.resolve({
          output: { questions: [first, second] },
          usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
          finishReason: 'stop',
        }),
      }))
      const observed: DiscoveryQuestion[] = []
      const stages: string[] = []
      const pending = executeGenerateFollowUpQuestionsForAccount(
        actor.accountId,
        {
          projectId: seeded.project.id,
          ideaText: IDEA_TEXT,
          basicQuestions,
          answers: seeded.draft.answers,
          expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
        },
        {
          structuredStreamGenerator: stream,
          limits: { timeoutMs: 2_000, maxOutputTokens: 1_000, maxAttempts: 1, backoffBaseMs: 0 },
        },
        undefined,
        {
          onQuestion: (question) => observed.push(question),
          onStage: (stage) => stages.push(stage),
        },
      )

      await vi.waitFor(() => {
        expect(observed.map((question) => question.id)).toEqual([first.id])
      })
      gate.resolve()
      const outcome = await pending
      expect(outcome.ok).toBe(true)
      expect(observed.map((question) => question.id)).toEqual([first.id, second.id])
      expect(stages).toContain('reviewing')
    })

    it('emits validated bulk recommendations incrementally before the stream completes', async () => {
      const targetOne = adaptiveQuestion('AQ-stream-one')
      const targetTwo = adaptiveQuestion('AQ-stream-two', 'free-text')
      const setup = await recommendAllInput('stream-recommendations', [targetOne, targetTwo])
      const first = {
        questionId: targetOne.id,
        answer: recommendationFields(targetOne, 'First streamed requirement.'),
      }
      const second = {
        questionId: targetTwo.id,
        answer: recommendationFields(targetTwo, 'Second streamed requirement.'),
      }
      const gate = deferred<void>()
      const stream = vi.fn<StructuredStreamGenerator>(() => ({
        partials: (async function* () {
          yield { recommendations: [first, { questionId: targetTwo.id, answer: {} }] }
          await gate.promise
          yield { recommendations: [first, second] }
        })(),
        completed: Promise.resolve({
          output: { recommendations: [first, second] },
          usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
          finishReason: 'stop',
        }),
      }))
      const observed: Array<{ questionId: string; answer: DiscoveryAnswer }> = []
      const pending = executeRecommendAllDiscoveryAnswersForAccount(
        actor.accountId,
        setup.input,
        {
          structuredStreamGenerator: stream,
          limits: { timeoutMs: 2_000, maxOutputTokens: 1_000, maxAttempts: 1, backoffBaseMs: 0 },
        },
        undefined,
        {
          onRecommendation: (recommendation) => observed.push(recommendation),
        },
      )

      await vi.waitFor(() => {
        expect(observed.map((item) => item.questionId)).toEqual([targetOne.id])
      })
      gate.resolve()
      const outcome = await pending
      expect(outcome.ok).toBe(true)
      expect(observed.map((item) => item.questionId)).toEqual([targetOne.id, targetTwo.id])
    })

    it('rejects incomplete basic answers and follow-up ids that collide with basic questions', async () => {
      const seeded = await seedDiscoveryProject('follow-up-invalid', [], {})
      const basicQuestions = buildContextualDefaultQuestions({
        ideaText: IDEA_TEXT,
        answers: seeded.draft.answers,
        platform: 'web',
      })
      const incompleteAnswers = { ...seeded.draft.answers }
      delete incompleteAnswers.BL03
      const generator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({ questions: [adaptiveQuestion('FQ-valid')] }),
      )
      const incomplete = await executeGenerateFollowUpQuestionsForAccount(
        actor.accountId,
        {
          projectId: seeded.project.id,
          ideaText: IDEA_TEXT,
          basicQuestions,
          answers: incompleteAnswers,
          expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
        },
        overridesWith(generator),
      )
      expect(incomplete).toMatchObject({ ok: false, reason: 'invalid' })
      expect(generator).not.toHaveBeenCalled()

      const collisionGenerator = vi.fn<StructuredGenerator>(async () =>
        structuredResponse({ questions: [adaptiveQuestion('BL01')] }),
      )
      const collision = await executeGenerateFollowUpQuestionsForAccount(
        actor.accountId,
        {
          projectId: seeded.project.id,
          ideaText: IDEA_TEXT,
          basicQuestions,
          answers: seeded.draft.answers,
          expectedWriteRevision: seeded.project.discoveryWriteRevision ?? 0,
        },
        overridesWith(collisionGenerator),
      )
      expect(collision).toMatchObject({ ok: false, reason: 'invalid-output' })
    })
  },
)
