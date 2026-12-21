import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase } from '@/db'
import { stopAiOperationQueueProducer } from '@/server/ai/queue'
import { getOperationById, listUsageRecordsForOperation } from '@/server/ai/operations-store'
import { startAiWorker, type AiWorkerRuntimeHandle } from '@/server/ai/worker-runtime'
import { startSpecGenerationForAccount } from '@/server/ai/spec-operations'
import { startAcGenerationForAccount } from '@/server/ai/ac-operations'
import { acceptAcGeneration, acceptSpecGeneration } from '@/server/projects/workspace-operations'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP08PlanningProject } from './p08-project-fixture'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)
const live = process.env.RUN_P08_LIVE_TEST === '1'

/**
 * Opt-in bounded live verification against the configured 9Router model.
 * Exactly one real Spec generation and one real AC generation are requested.
 */
describe.runIf(databaseConfigured && live)('P08 live 9Router Spec and AC generation', () => {
  let actor: ProjectIntegrationActor
  let worker: AiWorkerRuntimeHandle

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('p08-live')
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

  it('generates and accepts a real Spec and real AC through the durable worker', async () => {
    const fixture = await createP08PlanningProject(actor, 'live')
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
    const specUsage = await listUsageRecordsForOperation(specOperationId)
    expect(specUsage.length).toBeGreaterThan(0)
    const acceptedSpec = await acceptSpecGeneration(
      { projectId: fixture.projectId, operationId: specOperationId },
      actor.request,
    )
    if (!acceptedSpec.ok) throw new Error(acceptedSpec.reason)
    expect(acceptedSpec.project.prdWorkspaceState?.versions).toHaveLength(1)
    const document = acceptedSpec.project.prdWorkspaceState!.document

    const acOperationId = globalThis.crypto.randomUUID()
    const startedAc = await startAcGenerationForAccount(actor.accountId, {
      projectId: fixture.projectId,
      operationId: acOperationId,
      expectedPrdRevision: document.documentRevision,
      expectedMeaningfulPrdRevision: document.meaningfulRevision,
      expectedPrdWriteRevision: acceptedSpec.project.prdWriteRevision!,
    })
    expect(startedAc).toEqual({ ok: true, operationId: acOperationId })
    await vi.waitFor(
      async () => {
        const row = await getOperationById(acOperationId)
        if (row?.status === 'failed') throw new Error(`AC worker failed: ${row.errorCode}`)
        expect(row?.status).toBe('succeeded')
      },
      { interval: 1_000, timeout: 220_000 },
    )
    const acUsage = await listUsageRecordsForOperation(acOperationId)
    expect(acUsage.length).toBeGreaterThan(0)
    const acceptedAc = await acceptAcGeneration(
      { projectId: fixture.projectId, operationId: acOperationId },
      actor.request,
    )
    if (!acceptedAc.ok) throw new Error(acceptedAc.reason)
    expect(acceptedAc.project.acWorkspaceState?.criteria.length).toBeGreaterThan(0)
    expect(acceptedAc.project.acWorkspaceState?.versions).toHaveLength(1)
    // eslint-disable-next-line no-console -- live verification evidence
    console.log(
      `P08 live provider requests: Spec attempts ${specUsage.length}, AC attempts ${acUsage.length}`,
    )
  }, 600_000)
})
