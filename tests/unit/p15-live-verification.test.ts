import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase } from '@/db'
import { getOperationById, listUsageRecordsForOperation } from '@/server/ai/operations-store'
import { stopAiOperationQueueProducer } from '@/server/ai/queue'
import { startAiWorker, type AiWorkerRuntimeHandle } from '@/server/ai/worker-runtime'
import { startSpecGenerationForAccount } from '@/server/ai/spec-operations'
import { acceptSpecGeneration } from '@/server/projects/workspace-operations'
import { assistWorkspaceForAccount } from '@/server/ai/workspace-assistant'
import { generateWireframeStructureForAccount } from '@/server/ai/wireframe-generation'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP08PlanningProject, type P08PlanningFixture } from './p08-project-fixture'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)
const live = process.env.RUN_P15_LIVE_TEST === '1'

/**
 * Opt-in bounded live verification for the P15 AI paths:
 * - one durable Spec generation + canonical acceptance
 * - one interactive AI wireframe structure generation
 * - one interactive Workspace Assistant request
 *
 * Each request is bounded by the shared execution budgets and recorded in the
 * operation/usage tables.
 */
describe.runIf(databaseConfigured && live)(
  'P15 live 9Router Spec, wireframe and assistant paths',
  () => {
    let actor: ProjectIntegrationActor
    let fixture: P08PlanningFixture
    let worker: AiWorkerRuntimeHandle

    beforeAll(async () => {
      actor = await createProjectIntegrationActor('p15-live')
      fixture = await createP08PlanningProject(actor, 'live')
      worker = await startAiWorker({
        concurrency: 1,
        pollingIntervalSeconds: 0.5,
        supervise: false,
      })
    })

    afterAll(async () => {
      await worker?.stop()
      await stopAiOperationQueueProducer()
      await cleanupProjectIntegrationActors([actor].filter(Boolean))
      await closeDatabase()
    })

    it('generates a Spec, wireframe structure and contextual assistant response through 9Router', async () => {
      // Scope is still in the features stage, where wireframe generation is allowed.
      const wireframe = await generateWireframeStructureForAccount(actor.accountId, {
        projectId: fixture.projectId,
      })
      if (!wireframe.ok) throw new Error(`Wireframe generation failed: ${wireframe.reason}`)
      expect(wireframe.result.projectId).toBe(fixture.projectId)
      expect(wireframe.result.pages.length).toBeGreaterThan(0)
      const wireframeAttempts = await listUsageRecordsForOperation(wireframe.operationId)
      expect(wireframeAttempts.length).toBeGreaterThan(0)

      const specOperationId = globalThis.crypto.randomUUID()
      const started = await startSpecGenerationForAccount(actor.accountId, {
        projectId: fixture.projectId,
        operationId: specOperationId,
        expectedProjectRevision: fixture.project.revision ?? 0,
        expectedHierarchyRevision: fixture.project.featureCanvasState!.hierarchyRevision,
      })
      expect(started).toEqual({ ok: true, operationId: specOperationId })
      await vi.waitFor(
        async () => {
          const row = await getOperationById(specOperationId)
          if (row?.status === 'failed') throw new Error(`Spec worker failed: ${row.errorCode}`)
          expect(row?.status).toBe('succeeded')
        },
        { interval: 1_000, timeout: 280_000 },
      )
      const specAttempts = await listUsageRecordsForOperation(specOperationId)
      expect(specAttempts.length).toBeGreaterThan(0)
      const accepted = await acceptSpecGeneration(
        { projectId: fixture.projectId, operationId: specOperationId },
        actor.request,
      )
      if (!accepted.ok) throw new Error(accepted.reason)
      const document = accepted.project.prdWorkspaceState?.document
      if (!document) throw new Error('Accepted Spec document is missing.')

      const assistant = await assistWorkspaceForAccount(actor.accountId, {
        projectId: fixture.projectId,
        operationId: globalThis.crypto.randomUUID(),
        target: 'prd',
        instruction: 'Summarize the main sections of this Spec in two sentences.',
        conversationId: 'p15-live-conversation',
        messageId: globalThis.crypto.randomUUID(),
        baseRevision: document.documentRevision,
        selectedContext: null,
        conversationHistory: [],
      })
      if (!assistant.ok) throw new Error(`Workspace assistant failed: ${assistant.reason}`)
      expect(assistant.result.assistantMessage.length).toBeGreaterThan(0)
      const assistantAttempts = await listUsageRecordsForOperation(assistant.operationId)
      expect(assistantAttempts.length).toBeGreaterThan(0)

      // eslint-disable-next-line no-console -- bounded live verification evidence
      console.log(
        `P15 live provider requests: Spec attempts ${specAttempts.length} (${specOperationId}); wireframe attempts ${wireframeAttempts.length} (${wireframe.operationId}); assistant attempts ${assistantAttempts.length} (${assistant.operationId})`,
      )
    }, 600_000)
  },
)
