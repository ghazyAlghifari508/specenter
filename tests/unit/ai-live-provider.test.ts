// @vitest-environment node
/**
 * Opt-in bounded live verification against the configured 9Router provider.
 * Runs only when RUN_AI_LIVE_TESTS=1 and provider credentials are configured.
 * Normal unit runs never call the provider.
 */
import { Output, generateText } from 'ai'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { buildContextualDefaultQuestions } from '@/features/discovery/content/discovery-fixtures'
import { createEmptyAnswer, type DiscoveryQuestion } from '@/schemas/discovery'
import {
  executeAnalyzeIdeaForAccount,
  executeGenerateAdaptiveQuestionsForAccount,
  executeGenerateFollowUpQuestionsForAccount,
  executeRecommendAllDiscoveryAnswersForAccount,
  executeRecommendDiscoveryAnswerForAccount,
} from '@/server/ai/discovery-operations'
import { startDurableTechStackRecommendationForAccount } from '@/server/ai/durable-operations'
import { classifyProviderError } from '@/server/ai/errors'
import { executeTextStream } from '@/server/ai/execution'
import { loadNineRouterConfig } from '@/server/ai/config'
import { resolveNineRouterModel } from '@/server/ai/provider'
import { getOperationById, listAttemptsForOperation } from '@/server/ai/operations-store'
import { createAiStreamResponse } from '@/server/ai/streaming-transport'
import { stopAiOperationQueueProducer } from '@/server/ai/queue'
import {
  executeRecommendTechStackForAccount,
  executeRetryTechStackCategoryForAccount,
} from '@/server/ai/tech-stack-operations'
import { startAiWorker, type AiWorkerRuntimeHandle } from '@/server/ai/worker-runtime'
import { completeDiscovery, createDraftProject } from '@/server/project-lifecycle'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeCompletableIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const HAS_LIVE_ENV =
  process.env.RUN_AI_LIVE_TESTS === '1' &&
  Boolean(process.env.NINE_ROUTER_BASE_URL && process.env.NINE_ROUTER_API_KEY)

const LIVE_TIMEOUT_MS = 120_000

function safeProbeError(error: unknown): Error {
  return new Error(`Live probe failed: ${classifyProviderError(error).reason}`)
}

describe.runIf(HAS_LIVE_ENV)('P06 bounded live 9Router verification', () => {
  const actors: ProjectIntegrationActor[] = []
  let actor: ProjectIntegrationActor
  let worker: AiWorkerRuntimeHandle | null = null

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('ai-live')
    actors.push(actor)
  })

  afterAll(async () => {
    await worker?.stop().catch(() => undefined)
    await stopAiOperationQueueProducer()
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

  async function seedConfirmedProject(label: string) {
    const ideaText =
      'A personal finance web application where individuals track daily expenses, set monthly budgets, and review spending reports.'
    const draft = makeCompletableIntegrationDiscoveryDraft({
      ideaText,
      inferredName: `${label} App`,
      analysisSummary: `Live verification project ${label}.`,
      categoryKey: 'finance-fintrack',
    })
    const created = await createDraftProject(
      {
        projectId: makeIntegrationProjectId(label),
        name: `${label} App`,
        description: ideaText,
        discoveryDraft: draft,
      },
      actor.request,
    )
    if (!created.ok) throw new Error(`Could not seed live project: ${created.reason}`)
    const completed = await completeDiscovery(
      {
        projectId: created.project.id,
        draft,
        expectedRevision: created.project.revision ?? 0,
        expectedWriteRevision: created.project.discoveryWriteRevision ?? 0,
      },
      actor.request,
    )
    if (!completed.ok) throw new Error(`Could not complete live discovery: ${completed.reason}`)
    const confirmed = completed.project.confirmedDiscovery
    if (!confirmed) throw new Error('Expected confirmed discovery')
    return { project: completed.project, confirmed }
  }

  it(
    'verifies configured model, text, structured output, streaming chunks, and usage metadata',
    async () => {
      const config = loadNineRouterConfig()
      expect(config.modelId.length).toBeGreaterThan(0)
      const resolved = resolveNineRouterModel()

      const textResult = await generateText({
        model: resolved.model,
        prompt: 'Reply with exactly one word: pong',
        maxOutputTokens: 300,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(30_000),
      }).catch((error: unknown) => {
        throw safeProbeError(error)
      })
      expect(textResult.text.trim().length).toBeGreaterThan(0)
      expect(
        typeof textResult.usage.inputTokens === 'number' ||
          typeof textResult.usage.outputTokens === 'number',
      ).toBe(true)

      const structuredResult = await generateText({
        model: resolved.model,
        prompt: 'Return JSON with fields answer set to "ok" and count set to 2.',
        output: Output.object({
          schema: z.object({ answer: z.literal('ok'), count: z.number().int() }),
        }),
        maxOutputTokens: 1024,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(30_000),
      }).catch((error: unknown) => {
        throw safeProbeError(error)
      })
      expect(structuredResult.output).toEqual({ answer: 'ok', count: 2 })

      const deltas: string[] = []
      let completedText = ''
      let streamedUsageStatus: string | null = null
      const streamResponse = createAiStreamResponse({
        run: async ({ send, signal }) => {
          const streamResult = await executeTextStream({
            operationId: globalThis.crypto.randomUUID(),
            operationType: 'discovery.analyze-idea',
            model: resolved.model,
            modelId: config.modelId,
            system: 'You are a concise test responder. Return only plain text.',
            prompt: 'Count from 1 to 5 separated by single spaces.',
            onTextDelta: (delta) => {
              deltas.push(delta)
              send('chunk', { text: delta })
            },
            signal,
            limits: { timeoutMs: 30_000, maxOutputTokens: 512, maxAttempts: 1, backoffBaseMs: 0 },
          })
          completedText = streamResult.text
          streamedUsageStatus = streamResult.usage.usageStatus
          send('usage', { usageStatus: streamResult.usage.usageStatus })
        },
      })
      const sseBody = await streamResponse.text()
      const events = sseBody.split('\n\n').filter((event) => event.trim().length > 0)
      const chunkEvents = events.filter((event) => event.startsWith('event: chunk'))
      const reconstructed = chunkEvents
        .map((event) => event.split('\ndata: ')[1] ?? '')
        .map((payload) => JSON.parse(payload) as { text?: string })
        .map((payload) => payload.text ?? '')
        .join('')
      expect(chunkEvents.length).toBeGreaterThan(1)
      expect(reconstructed.length).toBeGreaterThan(0)
      expect(reconstructed).toBe(completedText)
      expect(events.some((event) => event.startsWith('event: done'))).toBe(true)
      expect(streamedUsageStatus).toBe('reported')
      expect(deltas.length).toBeGreaterThan(1)
      expect(streamResponse.headers.get('content-type')).toContain('text/event-stream')
    },
    LIVE_TIMEOUT_MS,
  )

  it(
    'executes real Discovery idea analysis, adaptive questions, follow-ups, single and recommend-all paths',
    async () => {
      const ideaText =
        'A personal finance web application where individuals track daily expenses, set monthly budgets, and review spending reports.'
      const analysis = await executeAnalyzeIdeaForAccount(actor.accountId, { ideaText })
      if (!analysis.ok) throw new Error(`Idea analysis failed: ${analysis.reason}`)
      expect(analysis.result.categoryKey).toBeTruthy()
      expect(analysis.result.inferredName.length).toBeGreaterThan(0)

      const draft = makeCompletableIntegrationDiscoveryDraft({
        ideaText,
        inferredName: 'Live Discovery App',
        analysisSummary: analysis.result.analysisSummary,
        categoryKey: 'finance-fintrack',
      })
      const created = await createDraftProject(
        {
          projectId: makeIntegrationProjectId('live-discovery'),
          name: 'Live Discovery App',
          description: ideaText,
          discoveryDraft: draft,
        },
        actor.request,
      )
      if (!created.ok) throw new Error(`Could not seed Discovery project: ${created.reason}`)
      const projectId = created.project.id

      const adaptive = await executeGenerateAdaptiveQuestionsForAccount(actor.accountId, {
        projectId,
        ideaText,
        categoryKey: draft.categoryKey,
        projectName: created.project.name,
        baselineAnswers: {},
        expectedWriteRevision: created.project.discoveryWriteRevision ?? 0,
      })
      if (!adaptive.ok) throw new Error(`Adaptive question generation failed: ${adaptive.reason}`)
      expect(adaptive.result.length).toBeGreaterThan(0)
      const target = adaptive.result[0]
      if (!target) throw new Error('Missing adaptive target question')

      const followUps = await executeGenerateFollowUpQuestionsForAccount(actor.accountId, {
        projectId,
        ideaText,
        questions: adaptive.result,
        answers: {},
        expectedWriteRevision: created.project.discoveryWriteRevision ?? 0,
      })
      if (!followUps.ok) throw new Error(`Follow-up generation failed: ${followUps.reason}`)
      expect(Array.isArray(followUps.result)).toBe(true)

      const baselineQuestions = buildContextualDefaultQuestions({ ideaText, answers: {} })
      const singleTarget = baselineQuestions.find((question) => question.id === 'BL02')
      if (!singleTarget) throw new Error('Missing baseline BL02 question fixture')
      const single = await executeRecommendDiscoveryAnswerForAccount(actor.accountId, {
        projectId,
        ideaText,
        question: singleTarget,
        questions: adaptive.result,
        answers: {},
        expectedWriteRevision: created.project.discoveryWriteRevision ?? 0,
      })
      if (!single.ok) throw new Error(`Single recommendation failed: ${single.reason}`)
      expect(single.result.questionId).toBe(singleTarget.id)
      expect(single.result.provenance).toBe('recommended')

      const manualQuestion: DiscoveryQuestion = {
        id: 'AQ-live-manual',
        code: 'AQ-live-manual',
        sectionTitle: 'Project details',
        prompt: 'What is the single most important reporting metric?',
        helperText: '',
        type: 'short-text',
        presentation: 'rows',
        required: true,
        allowOther: false,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [],
      }
      const recommendAll = await executeRecommendAllDiscoveryAnswersForAccount(actor.accountId, {
        projectId,
        ideaText,
        questions: [...adaptive.result, manualQuestion],
        baselineQuestions,
        answers: {
          [manualQuestion.id]: {
            ...createEmptyAnswer(manualQuestion.id),
            freeText: 'Monthly spending by category',
            provenance: 'manual',
          },
        },
        expectedWriteRevision: created.project.discoveryWriteRevision ?? 0,
      })
      if (!recommendAll.ok) {
        throw new Error(`Recommend-all generation failed: ${recommendAll.reason}`)
      }
      expect(recommendAll.result.questions.length).toBeGreaterThanOrEqual(
        baselineQuestions.length + adaptive.result.length,
      )
      expect(recommendAll.result.answers[manualQuestion.id]?.provenance).toBe('manual')
      expect(recommendAll.result.recommendedQuestionIds.length).toBeGreaterThan(0)
      expect(target.id.length).toBeGreaterThan(0)
    },
    LIVE_TIMEOUT_MS,
  )

  it(
    'executes real interactive and worker-backed Tech Stack recommendations plus category retry',
    async () => {
      const { project, confirmed } = await seedConfirmedProject('live-tech-stack')

      const interactive = await executeRecommendTechStackForAccount(actor.accountId, {
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery: confirmed,
      })
      if (!interactive.ok) {
        throw new Error(`Tech Stack recommendation failed: ${interactive.reason}`)
      }
      expect(interactive.result.items.length).toBeGreaterThan(0)
      expect(interactive.result.discoveryRevision.length).toBeGreaterThan(0)

      const retry = await executeRetryTechStackCategoryForAccount(actor.accountId, {
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery: confirmed,
        categoryId: 'database',
      })
      if (!retry.ok) throw new Error(`Category retry failed: ${retry.reason}`)
      expect(retry.result.categoryId).toBe('database')

      worker = await startAiWorker({
        concurrency: 1,
        pollingIntervalSeconds: 0.5,
        supervise: false,
        stopTimeoutMs: 30_000,
      })
      const durable = await startDurableTechStackRecommendationForAccount(actor.accountId, {
        projectId: project.id,
        confirmedDiscovery: confirmed,
      })
      if (!durable.ok) throw new Error(`Durable start failed: ${durable.reason}`)

      await vi.waitFor(
        async () => {
          const row = await getOperationById(durable.operationId)
          expect(row?.status === 'succeeded' || row?.status === 'failed').toBe(true)
        },
        { timeout: 90_000 },
      )
      const finished = await getOperationById(durable.operationId)
      if (finished?.status !== 'succeeded') {
        throw new Error(`Durable worker operation failed: ${finished?.errorCode ?? 'unknown'}`)
      }
      expect(finished.result).toMatchObject({
        operationType: 'tech-stack.recommend-stack',
        result: expect.objectContaining({ templateKey: expect.any(String) }),
      })
      const attempts = await listAttemptsForOperation(durable.operationId)
      expect(attempts.length).toBeGreaterThanOrEqual(1)
      expect(attempts.some((attempt) => attempt.usageStatus === 'reported')).toBe(true)
      const usageRows = await getDatabase()
        .select({ id: schema.usageRecords.id })
        .from(schema.usageRecords)
        .where(eq(schema.usageRecords.operationId, durable.operationId))
      expect(usageRows.length).toBeGreaterThanOrEqual(1)
      await worker.stop()
      worker = null
    },
    LIVE_TIMEOUT_MS,
  )
})
