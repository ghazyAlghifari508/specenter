// @vitest-environment node
/** Real PostgreSQL + pg-boss integration coverage for the P06 durable worker. */
import { APICallError } from 'ai'
import { eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { CATALOG_BY_ID } from '@/features/tech-stack/content/technology-catalog'
import {
  detectRecommendationTemplate,
  getTemplateCategoryIds,
} from '@/features/tech-stack/content/recommendation-fixtures'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { StructuredGenerator } from '@/server/ai/execution'
import { startDurableTechStackRecommendationForAccount } from '@/server/ai/durable-operations'
import {
  cancelAiOperationOperation,
  getAiOperationStatusOperation,
} from '@/server/ai/operation-control'
import {
  getOperationById,
  listAttemptsForOperation,
  listUsageRecordsForOperation,
} from '@/server/ai/operations-store'
import { stopAiOperationQueueProducer } from '@/server/ai/queue'
import { createAiOperationQueuePort } from '@/server/ai/queue'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import { startAiWorker, type AiWorkerRuntimeHandle } from '@/server/ai/worker-runtime'
import { completeDiscovery, createDraftProject } from '@/server/project-lifecycle'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeCompletableIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

function catalogTechnologyFor(categoryId: string): string {
  const technology = Object.values(CATALOG_BY_ID).find(
    (candidate) => candidate.categoryId === categoryId,
  )
  if (!technology) throw new Error(`Missing catalog fixture for ${categoryId}`)
  return technology.id
}

function modelOutputFor(confirmed: ConfirmedDiscoveryContext) {
  const templateKey = detectRecommendationTemplate(confirmed)
  const categories = getTemplateCategoryIds(templateKey)
  return {
    templateKey,
    output: {
      selections: categories.map((categoryId) => ({
        categoryId,
        technologyId: catalogTechnologyFor(categoryId),
        rationale: `Worker rationale for ${categoryId}.`,
      })),
      summary: 'Worker-recommended stack for the confirmed project.',
    },
  }
}

function structuredResponse(output: unknown) {
  return {
    output,
    usage: { inputTokens: 15, outputTokens: 9, totalTokens: 24 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

describe.runIf(HAS_INTEGRATION_ENV)('P06 pg-boss durable AI worker (PostgreSQL)', () => {
  const actors: ProjectIntegrationActor[] = []
  const structuredGenerator = vi.fn<StructuredGenerator>()
  const queueName = `ai-operation-execute-p06-${globalThis.crypto.randomUUID().slice(0, 8)}`
  let owner: ProjectIntegrationActor
  let other: ProjectIntegrationActor
  let worker: AiWorkerRuntimeHandle | null = null

  const workerOverrides = {
    structuredGenerator,
    limits: { timeoutMs: 2_000, maxOutputTokens: 500, maxAttempts: 1, backoffBaseMs: 0 },
  }

  /** Sends into this suite's private queue so no other suite can consume the job. */
  async function enqueueIsolated(operationId: string): Promise<string | null> {
    if (!worker) throw new Error('Worker is not running')
    return createAiOperationQueuePort(worker.boss, queueName).send(operationId)
  }

  beforeAll(async () => {
    owner = await createProjectIntegrationActor('ai-worker-a')
    other = await createProjectIntegrationActor('ai-worker-b')
    actors.push(owner, other)
    worker = await startAiWorker({
      overrides: { structuredGenerator, limits: workerOverrides.limits },
      concurrency: 1,
      pollingIntervalSeconds: 0.5,
      supervise: false,
      stopTimeoutMs: 5_000,
      queueName,
    })
  })

  beforeEach(() => {
    structuredGenerator.mockReset()
  })

  afterAll(async () => {
    await worker?.stop()
    await stopAiOperationQueueProducer()
    const accountIds = actors.map((actor) => actor.accountId)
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

  async function seedConfirmedProject(actor: ProjectIntegrationActor, label: string) {
    const ideaText = 'Personal finance web application for daily expenses and monthly budgets.'
    const draft = makeCompletableIntegrationDiscoveryDraft({
      ideaText,
      inferredName: `${label} App`,
      analysisSummary: `Summary for ${label}.`,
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
    if (!created.ok) throw new Error(`Could not seed project: ${created.reason}`)
    const completed = await completeDiscovery(
      {
        projectId: created.project.id,
        draft,
        expectedRevision: created.project.revision ?? 0,
        expectedWriteRevision: created.project.discoveryWriteRevision ?? 0,
      },
      actor.request,
    )
    if (!completed.ok) throw new Error(`Could not complete discovery: ${completed.reason}`)
    const confirmed = completed.project.confirmedDiscovery
    if (!confirmed) throw new Error('Expected confirmed discovery')
    return { project: completed.project, confirmed }
  }

  it('registers, enqueues, executes with the real worker, persists result/usage, and enforces status authorization', async () => {
    const { project, confirmed } = await seedConfirmedProject(owner, 'worker-e2e')
    const model = modelOutputFor(confirmed)
    structuredGenerator.mockImplementation(async () => structuredResponse(model.output))

    const started = await startDurableTechStackRecommendationForAccount(
      owner.accountId,
      { projectId: project.id, confirmedDiscovery: confirmed },
      { structuredGenerator, limits: workerOverrides.limits },
      enqueueIsolated,
    )
    expect(started.ok).toBe(true)
    if (!started.ok) return

    const registered = await getOperationById(started.operationId)
    expect(registered).toMatchObject({
      executionMode: 'worker',
      operationType: 'tech-stack.recommend-stack',
      modelId: 'test-model',
    })
    expect(registered?.executableInput).toMatchObject({ projectId: project.id })

    await vi.waitFor(
      async () => {
        const row = await getOperationById(started.operationId)
        expect(row?.status).toBe('succeeded')
      },
      { timeout: 8_000 },
    )

    const finished = await getOperationById(started.operationId)
    expect(finished?.result).toMatchObject({
      operationType: 'tech-stack.recommend-stack',
      result: { templateKey: model.templateKey, mode: 'complete' },
    })
    expect(finished?.workerJobId).not.toBeNull()
    expect(structuredGenerator).toHaveBeenCalledTimes(1)

    const attempts = await listAttemptsForOperation(started.operationId)
    expect(attempts).toHaveLength(1)
    expect(attempts[0]).toMatchObject({ status: 'succeeded', usageStatus: 'reported' })
    expect(await listUsageRecordsForOperation(started.operationId)).toHaveLength(1)

    const statusResult = await getAiOperationStatusOperation(
      { operationId: started.operationId },
      owner.request,
    )
    expect(statusResult.ok).toBe(true)
    if (statusResult.ok) {
      expect(statusResult.operation.status).toBe('succeeded')
      expect(statusResult.operation.result?.operationType).toBe('tech-stack.recommend-stack')
    }
    const foreignStatus = await getAiOperationStatusOperation(
      { operationId: started.operationId },
      other.request,
    )
    expect(foreignStatus).toMatchObject({ ok: false, reason: 'not-found' })
    const foreignCancel = await cancelAiOperationOperation(
      { operationId: started.operationId },
      other.request,
    )
    expect(foreignCancel).toMatchObject({ ok: false, reason: 'not-found' })
  })

  it('cancels a queued operation before execution and never invokes the provider', async () => {
    const { project, confirmed } = await seedConfirmedProject(owner, 'queued-cancel')
    const started = await startDurableTechStackRecommendationForAccount(
      owner.accountId,
      { projectId: project.id, confirmedDiscovery: confirmed },
      { structuredGenerator, limits: workerOverrides.limits },
      async () => 'stub-job-id',
    )
    expect(started.ok).toBe(true)
    if (!started.ok) return

    const cancelled = await cancelAiOperationOperation(
      { operationId: started.operationId },
      owner.request,
    )
    expect(cancelled).toMatchObject({ ok: true, operation: { status: 'cancelled' } })

    const outcome = await runDurableAiOperationJob(
      { operationId: started.operationId },
      { overrides: { structuredGenerator, limits: workerOverrides.limits } },
    )
    expect(outcome).toMatchObject({ status: 'skipped', reason: 'not-queued' })
    expect(structuredGenerator).not.toHaveBeenCalled()
    expect((await getOperationById(started.operationId))?.status).toBe('cancelled')
  })

  it('observes persisted cancellation while running and reconciles a cancelled terminal state', async () => {
    const { project, confirmed } = await seedConfirmedProject(owner, 'running-cancel')
    let providerStarted = false
    structuredGenerator.mockImplementation((request) => {
      providerStarted = true
      return new Promise((_, reject) => {
        request.abortSignal.addEventListener(
          'abort',
          () => reject(request.abortSignal.reason ?? new Error('aborted')),
          { once: true },
        )
      })
    })

    const started = await startDurableTechStackRecommendationForAccount(
      owner.accountId,
      { projectId: project.id, confirmedDiscovery: confirmed },
      { structuredGenerator, limits: workerOverrides.limits },
      enqueueIsolated,
    )
    expect(started.ok).toBe(true)
    if (!started.ok) return

    await vi.waitFor(() => expect(providerStarted).toBe(true), { timeout: 8_000 })
    const cancelResult = await cancelAiOperationOperation(
      { operationId: started.operationId },
      owner.request,
    )
    expect(cancelResult.ok).toBe(true)

    await vi.waitFor(
      async () => {
        const row = await getOperationById(started.operationId)
        expect(row?.status).toBe('cancelled')
      },
      { timeout: 8_000 },
    )
    const attempts = await listAttemptsForOperation(started.operationId)
    expect(attempts).toHaveLength(1)
    expect(attempts[0]?.status).toBe('cancelled')
    expect(structuredGenerator).toHaveBeenCalledTimes(1)
  })

  it('prevents duplicate job delivery from re-running provider execution', async () => {
    const { project, confirmed } = await seedConfirmedProject(owner, 'duplicate-job')
    const model = modelOutputFor(confirmed)
    structuredGenerator.mockImplementation(async () => structuredResponse(model.output))
    const started = await startDurableTechStackRecommendationForAccount(
      owner.accountId,
      { projectId: project.id, confirmedDiscovery: confirmed },
      { structuredGenerator, limits: workerOverrides.limits },
      async () => 'stub-job-id',
    )
    expect(started.ok).toBe(true)
    if (!started.ok) return

    const first = await runDurableAiOperationJob(
      { operationId: started.operationId },
      { overrides: { structuredGenerator, limits: workerOverrides.limits } },
    )
    const second = await runDurableAiOperationJob(
      { operationId: started.operationId },
      { overrides: { structuredGenerator, limits: workerOverrides.limits } },
    )
    expect(first.status).toBe('completed')
    expect(second).toMatchObject({ status: 'skipped', reason: 'not-queued' })
    expect(structuredGenerator).toHaveBeenCalledTimes(1)
  })

  it('rejects stale executable context before claiming and records bounded attempt usage on provider failure', async () => {
    const staleCase = await seedConfirmedProject(owner, 'worker-stale')
    const startedStale = await startDurableTechStackRecommendationForAccount(
      owner.accountId,
      { projectId: staleCase.project.id, confirmedDiscovery: staleCase.confirmed },
      { structuredGenerator, limits: workerOverrides.limits },
      async () => 'stub-job-id',
    )
    expect(startedStale.ok).toBe(true)
    if (!startedStale.ok) return
    await getDatabase()
      .update(schema.projects)
      .set({
        confirmedDiscovery: {
          ...staleCase.confirmed,
          ideaText: 'Changed confirmed scope before worker execution.',
        },
        discoveryWriteRevision: sql`${schema.projects.discoveryWriteRevision} + 1`,
      })
      .where(eq(schema.projects.id, staleCase.project.id))

    const staleOutcome = await runDurableAiOperationJob(
      { operationId: startedStale.operationId },
      { overrides: { structuredGenerator, limits: workerOverrides.limits } },
    )
    expect(staleOutcome).toMatchObject({ status: 'failed', reason: 'stale' })
    expect((await getOperationById(startedStale.operationId))?.status).toBe('failed')
    expect(structuredGenerator).not.toHaveBeenCalled()

    const retryCase = await seedConfirmedProject(owner, 'worker-retries')
    const retryableError = new APICallError({
      message: 'temporary provider failure',
      url: 'https://provider.invalid/test',
      statusCode: 503,
      isRetryable: true,
      requestBodyValues: undefined,
      data: undefined,
    })
    structuredGenerator.mockRejectedValue(retryableError)
    const retryStarted = await startDurableTechStackRecommendationForAccount(
      owner.accountId,
      { projectId: retryCase.project.id, confirmedDiscovery: retryCase.confirmed },
      { structuredGenerator, limits: workerOverrides.limits },
      async () => 'stub-job-id',
    )
    expect(retryStarted.ok).toBe(true)
    if (!retryStarted.ok) return
    const boundedOverrides = {
      structuredGenerator,
      limits: { timeoutMs: 2_000, maxOutputTokens: 500, maxAttempts: 2, backoffBaseMs: 0 },
    }
    const retryOutcome = await runDurableAiOperationJob(
      { operationId: retryStarted.operationId },
      { overrides: boundedOverrides },
    )
    expect(retryOutcome).toMatchObject({ status: 'failed', reason: 'provider' })
    expect(structuredGenerator).toHaveBeenCalledTimes(2)
    const attempts = await listAttemptsForOperation(retryStarted.operationId)
    expect(attempts).toHaveLength(2)
    expect(attempts.every((attempt) => attempt.status === 'failed')).toBe(true)
    expect(await listUsageRecordsForOperation(retryStarted.operationId)).toHaveLength(2)
  })

  it('stops the worker gracefully and idempotently', async () => {
    if (!worker) throw new Error('Worker was not started')
    const handle = worker
    await handle.boss.deleteQueue(queueName).catch(() => undefined)
    await handle.stop()
    await expect(handle.stop()).resolves.toBeUndefined()
    worker = null
  })
})
