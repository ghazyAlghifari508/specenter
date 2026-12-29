import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDatabase } from '@/db'
import { buildScopeNodeId } from '@/features/feature-canvas/domain/generation/provisional-scope'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { OperationProgressSchema } from '@/schemas/ai'
import {
  recoverFeatureGenerationOperation,
  startFeatureGenerationForAccount,
} from '@/server/ai/durable-operations'
import type { StructuredStreamGenerator } from '@/server/ai/execution'
import { getAiOperationStatusOperation } from '@/server/ai/operation-control'
import { getOperationById } from '@/server/ai/operations-store'
import { createAiOperationQueuePort, stopAiOperationQueueProducer } from '@/server/ai/queue'
import { startAiWorker, type AiWorkerRuntimeHandle } from '@/server/ai/worker-runtime'
import {
  completeDiscovery,
  createDraftProject,
  saveTechStackDraft,
} from '@/server/project-lifecycle'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeCompletableIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

const VALID_OUTPUT = {
  nodes: [
    {
      ref: 'expenses',
      parentRef: null,
      kind: 'module',
      title: 'Expense Tracking',
      description: 'Organize daily expenses.',
    },
    {
      ref: 'record',
      parentRef: 'expenses',
      kind: 'feature',
      title: 'Record Expenses',
      description: 'Save expense entries.',
    },
    {
      ref: 'validate',
      parentRef: 'record',
      kind: 'subfeature',
      title: 'Validate Amount',
      description: 'Require positive numeric amount.',
    },
  ],
}

describe.runIf(databaseConfigured)(
  'Phase 03 progressive Scope streaming & partial recovery (PostgreSQL)',
  () => {
    let actor: ProjectIntegrationActor
    let other: ProjectIntegrationActor
    let worker: AiWorkerRuntimeHandle
    let enqueueForTest: (operationId: string) => Promise<string | null>
    let mode: 'fail-after-partial' | 'succeed-after-stream' = 'fail-after-partial'

    const streamGenerator: StructuredStreamGenerator = () => {
      if (mode === 'fail-after-partial') {
        async function* partials() {
          yield {
            nodes: [
              VALID_OUTPUT.nodes[0],
              VALID_OUTPUT.nodes[1],
              { ref: 'trailing', title: 'Half' },
            ],
          }
          throw new Error('provider stream dropped')
        }
        return {
          partials: partials(),
          completed: Promise.reject(new Error('provider stream dropped')),
        }
      }
      async function* partials() {
        yield {
          nodes: [VALID_OUTPUT.nodes[0], { ref: 'record', title: 'Rec' }],
        }
        yield {
          nodes: [VALID_OUTPUT.nodes[0], VALID_OUTPUT.nodes[1], { ref: 'val' }],
        }
        yield VALID_OUTPUT
      }
      return {
        partials: partials(),
        completed: Promise.resolve({
          output: VALID_OUTPUT,
          usage: { inputTokens: 30, outputTokens: 20, totalTokens: 50 },
          finishReason: 'stop',
        }),
      }
    }

    const overrides = {
      structuredStreamGenerator: streamGenerator,
      limits: { maxAttempts: 1, timeoutMs: 5_000, backoffBaseMs: 0 },
    }

    beforeAll(async () => {
      actor = await createProjectIntegrationActor('p03-scope-owner')
      other = await createProjectIntegrationActor('p03-scope-other')
      worker = await startAiWorker({
        queueName: 'p03-progressive-scope-integration',
        overrides,
        concurrency: 1,
        pollingIntervalSeconds: 0.5,
        supervise: false,
      })
      const queuePort = createAiOperationQueuePort(worker.boss, worker.queueName)
      enqueueForTest = (operationId) => queuePort.send(operationId)
    })

    afterAll(async () => {
      await worker?.stop()
      await stopAiOperationQueueProducer()
      await cleanupProjectIntegrationActors([actor, other].filter(Boolean))
      await closeDatabase()
    })

    it('retains validated partial Scope progress on failure, exposes partialOperationId to owner only, and clears progress on retry success', async () => {
      const ideaText = 'Personal expense tracker web application with monthly budgets.'
      const name = 'P03 disposable budget app'
      const draft = makeCompletableIntegrationDiscoveryDraft({
        ideaText,
        inferredName: name,
        analysisSummary: ideaText,
        categoryKey: 'finance-fintrack',
      })
      const projectId = makeIntegrationProjectId('p03-scope')
      const created = await createDraftProject(
        { projectId, name, description: ideaText, discoveryDraft: draft },
        actor.request,
      )
      if (!created.ok) throw new Error(created.reason)
      const discovery = await completeDiscovery(
        {
          projectId,
          draft,
          expectedRevision: created.project.revision ?? 0,
          expectedWriteRevision: created.project.discoveryWriteRevision ?? 0,
        },
        actor.request,
      )
      if (!discovery.ok || !discovery.project.confirmedDiscovery) {
        throw new Error('Discovery completion failed')
      }
      const stack = createDraftFromBaseline({
        projectId,
        baseline: buildRecommendedBaseline({
          projectName: name,
          confirmedDiscovery: discovery.project.confirmedDiscovery,
          mode: 'complete',
        }),
      })
      stack.compatibility = evaluateStackCompatibility(stack)
      const saved = await saveTechStackDraft(
        {
          projectId,
          techStackDraft: stack,
          expectedRevision: discovery.project.revision ?? 0,
          expectedWriteRevision: discovery.project.techStackWriteRevision ?? 0,
        },
        actor.request,
      )
      if (!saved.ok) throw new Error(saved.reason)
      const expectedStackWriteRevision = saved.project.techStackWriteRevision ?? 0

      // 1. Failing streamed generation retains validated partial Scope progress.
      mode = 'fail-after-partial'
      const failedStart = await startFeatureGenerationForAccount(
        actor.accountId,
        {
          projectId,
          expectedStackWriteRevision,
          operationId: globalThis.crypto.randomUUID(),
        },
        overrides,
        enqueueForTest,
      )
      if (!failedStart.ok) throw new Error(failedStart.reason)
      const failedOpId = failedStart.operationId

      await waitForOperationStatus(failedOpId, 'failed')

      const failedRow = await getOperationById(failedOpId)
      const failedProgress = OperationProgressSchema.parse(failedRow?.progress)
      expect(failedProgress.features?.nodes.map((node) => node.id)).toEqual([
        `${failedOpId}:root`,
        buildScopeNodeId(failedOpId, 'expenses'),
        buildScopeNodeId(failedOpId, 'record'),
      ])

      expect(await recoverFeatureGenerationOperation({ projectId }, actor.request)).toEqual({
        ok: true,
        operationId: null,
        partialOperationId: failedOpId,
      })
      expect(await recoverFeatureGenerationOperation({ projectId }, other.request)).toMatchObject({
        ok: false,
        reason: 'not-found',
      })

      const failedStatus = await getAiOperationStatusOperation(
        { operationId: failedOpId },
        actor.request,
      )
      expect(failedStatus.ok).toBe(true)
      if (failedStatus.ok) {
        expect(failedStatus.operation.progress?.features?.nodes).toHaveLength(3)
      }

      // 2. Retry starts a new operation id, streams, succeeds, and clears progress.
      mode = 'succeed-after-stream'
      const retryStart = await startFeatureGenerationForAccount(
        actor.accountId,
        {
          projectId,
          expectedStackWriteRevision,
          operationId: globalThis.crypto.randomUUID(),
        },
        overrides,
        enqueueForTest,
      )
      if (!retryStart.ok) throw new Error(retryStart.reason)
      const retryOpId = retryStart.operationId
      expect(retryOpId).not.toBe(failedOpId)

      await waitForOperationStatus(retryOpId, 'succeeded')
      const finishedRow = await getOperationById(retryOpId)
      expect(finishedRow?.progress).toBeNull()
      expect(await recoverFeatureGenerationOperation({ projectId }, actor.request)).toEqual({
        ok: true,
        operationId: retryOpId,
      })
    })
  },
)

async function waitForOperationStatus(operationId: string, target: 'failed' | 'succeeded') {
  const deadline = Date.now() + 8_000
  while (Date.now() < deadline) {
    const row = await getOperationById(operationId)
    if (row?.status === target) return row
    if (row?.status === 'failed' || row?.status === 'succeeded' || row?.status === 'cancelled') {
      throw new Error(`Expected ${target}, received ${row.status} (${row.errorCode})`)
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  throw new Error(`Timed out waiting for operation ${operationId} to reach ${target}`)
}
