import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase } from '@/db'
import { validateDesignScreenSet } from '@/features/design/domain/html-safety'
import { stopAiOperationQueueProducer } from '@/server/ai/queue'
import { getOperationById, listUsageRecordsForOperation } from '@/server/ai/operations-store'
import { startAiWorker, type AiWorkerRuntimeHandle } from '@/server/ai/worker-runtime'
import { startDesignGenerationForAccount } from '@/server/ai/design-operations'
import { acceptDesignGeneration } from '@/server/projects/workspace-operations'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP09DesignProject, type P09DesignFixture } from './p09-project-fixture'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)
const live = process.env.RUN_P09_LIVE_TEST === '1'

/**
 * Opt-in bounded live verification against the configured 9Router model.
 * Exactly one real Design operation is requested through the real pg-boss
 * worker. Spec/AC prerequisites come from deterministic provider doubles.
 */
describe.runIf(databaseConfigured && live)('P09 live 9Router Design generation', () => {
  let actor: ProjectIntegrationActor
  let worker: AiWorkerRuntimeHandle
  let fixture: P09DesignFixture

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('p09-live')
    fixture = await createP09DesignProject(actor, 'live')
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

  it('generates and accepts a real Design through the durable worker', async () => {
    const operationId = globalThis.crypto.randomUUID()
    const project = fixture.project
    const started = await startDesignGenerationForAccount(actor.accountId, {
      projectId: fixture.projectId,
      operationId,
      expectedProjectRevision: project.revision ?? 0,
      expectedSpecDocumentRevision: project.prdWorkspaceState!.document.documentRevision,
      expectedSpecMeaningfulRevision: project.prdWorkspaceState!.document.meaningfulRevision,
      expectedSpecWriteRevision: project.prdWriteRevision!,
      expectedAcRevision: project.acWorkspaceState!.revision,
      expectedAcWriteRevision: project.acWriteRevision!,
    })
    expect(started).toEqual({ ok: true, operationId })
    await vi.waitFor(
      async () => {
        const row = await getOperationById(operationId)
        if (row?.status === 'failed') throw new Error(`Design worker failed: ${row.errorCode}`)
        expect(row?.status).toBe('succeeded')
      },
      { interval: 1_000, timeout: 500_000 },
    )
    const usage = await listUsageRecordsForOperation(operationId)
    expect(usage.length).toBeGreaterThan(0)
    const operation = await getOperationById(operationId)
    expect(operation?.attemptCount).toBeGreaterThanOrEqual(2)

    const accepted = await acceptDesignGeneration(
      { projectId: fixture.projectId, operationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    const artifact = accepted.project.designGenerationResult!
    expect(artifact.screens.length).toBeGreaterThan(0)
    expect(artifact.history).toHaveLength(1)
    expect(artifact.history?.[0]?.source).toBe('generated')
    expect(accepted.project.designWriteRevision).toBe(1)
    expect(accepted.project.designLayoutRevision).toBe(1)
    for (const screen of artifact.screens) {
      expect(screen.position).toBeDefined()
      expect(screen.id.startsWith(`screen_${fixture.projectId}_`)).toBe(true)
      for (const featureId of screen.featureIds) {
        expect(
          fixture.project.featureCanvasState?.nodes.some((node) => node.id === featureId),
        ).toBe(true)
      }
      for (const criterionId of screen.acceptanceCriterionIds) {
        expect(
          fixture.project.acWorkspaceState?.criteria.some((item) => item.id === criterionId),
        ).toBe(true)
      }
    }
    expect(validateDesignScreenSet(artifact.screens)).toMatchObject({ ok: true })
    const references = artifact.sourceReferences
    expect(references.specificationDocumentId).toBe(fixture.project.prdWorkspaceState!.document.id)
    expect(references.specificationDocumentRevision).toBe(
      fixture.project.prdWorkspaceState!.document.documentRevision,
    )
    expect(references.acceptanceCriteriaDocumentId).toBeDefined()
    expect(references.acceptanceCriteriaRevision).toBe(fixture.project.acWorkspaceState!.revision)
    expect(references.designDirectionId).toBe(artifact.designDirection.id)
    expect(artifact.designDirection.source).toBe('deterministic-default')
    // eslint-disable-next-line no-console -- live verification evidence
    console.log(
      `P09 live provider evidence: attempts ${operation?.attemptCount ?? 0}, usage records ${usage.length}, screens ${artifact.screens.length}, html bytes ${artifact.screens.reduce((sum, screen) => sum + (screen.html?.length ?? 0), 0)}`,
    )
  }, 600_000)
})
