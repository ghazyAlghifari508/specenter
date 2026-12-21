import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase } from '@/db'
import { collectDependencyIssues } from '@/features/tasks/domain/dependency-validation'
import { stopAiOperationQueueProducer } from '@/server/ai/queue'
import { getOperationById, listUsageRecordsForOperation } from '@/server/ai/operations-store'
import { startAiWorker, type AiWorkerRuntimeHandle } from '@/server/ai/worker-runtime'
import { startBuildGenerationForAccount } from '@/server/ai/build-operations'
import { acceptBuildGeneration } from '@/server/projects/workspace-operations'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP10BuildProject, type P10BuildFixture } from './p10-project-fixture'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)
const live = process.env.RUN_P10_LIVE_TEST === '1'

/**
 * Opt-in bounded live verification against the configured 9Router model.
 * Exactly one real Build operation is requested through the real pg-boss
 * worker. Spec/AC/Design prerequisites come from deterministic provider
 * doubles.
 */
describe.runIf(databaseConfigured && live)('P10 live 9Router Build generation', () => {
  let actor: ProjectIntegrationActor
  let worker: AiWorkerRuntimeHandle
  let fixture: P10BuildFixture

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('p10-live')
    fixture = await createP10BuildProject(actor, 'live')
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

  it('generates and accepts a real Build plan through the durable worker', async () => {
    const operationId = globalThis.crypto.randomUUID()
    const project = fixture.project
    const started = await startBuildGenerationForAccount(actor.accountId, {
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
        if (row?.status === 'failed') throw new Error(`Build worker failed: ${row.errorCode}`)
        expect(row?.status).toBe('succeeded')
      },
      { interval: 1_000, timeout: 500_000 },
    )
    const usage = await listUsageRecordsForOperation(operationId)
    expect(usage.length).toBeGreaterThan(0)
    const operation = await getOperationById(operationId)
    expect(operation?.attemptCount).toBeGreaterThanOrEqual(1)

    const accepted = await acceptBuildGeneration(
      { projectId: fixture.projectId, operationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    const workspace = accepted.project.taskWorkspaceState!
    expect(workspace.tasks.length).toBeGreaterThan(0)
    expect((workspace.phases ?? []).length).toBeGreaterThan(0)
    expect(workspace.versions).toHaveLength(1)
    expect(workspace.versions[0]?.source).toBe('generated')
    expect(workspace.planWriteRevision).toBe(1)
    expect(workspace.progressWriteRevision).toBe(1)
    expect(workspace.layoutRevision).toBe(1)
    expect(collectDependencyIssues(workspace.tasks, fixture.projectId)).toEqual([])
    const featureIds = new Set(
      fixture.project.featureCanvasState?.nodes
        .filter((node) => node.kind === 'feature')
        .map((node) => node.id) ?? [],
    )
    const criterionIds = new Set(
      fixture.project.acWorkspaceState?.criteria.map((criterion) => criterion.id) ?? [],
    )
    const screenIds = new Set(
      fixture.project.designGenerationResult?.screens.map((screen) => screen.id) ?? [],
    )
    for (const task of workspace.tasks) {
      for (const featureId of task.featureIds) expect(featureIds.has(featureId)).toBe(true)
      for (const criterionId of task.sourceCriterionIds) {
        expect(criterionIds.has(criterionId)).toBe(true)
      }
      for (const reference of task.designReferences ?? []) {
        expect(screenIds.has(reference.screenId)).toBe(true)
        expect(reference.designVersionId).toBe(fixture.designVersionId)
      }
    }
    const references = workspace.source
    expect(references.prdRevision).toBe(
      fixture.project.prdWorkspaceState!.document.documentRevision,
    )
    expect(references.acRevision).toBe(fixture.project.acWorkspaceState!.revision)
    expect(references.designRevision).toBe(fixture.designVersionId)

    // Idempotent acceptance retry: no additional provider usage.
    const retry = await acceptBuildGeneration(
      { projectId: fixture.projectId, operationId },
      actor.request,
    )
    if (!retry.ok) throw new Error(retry.reason)
    expect(retry.project.taskWorkspaceState?.planWriteRevision).toBe(1)
    expect(await listUsageRecordsForOperation(operationId)).toHaveLength(usage.length)
    // eslint-disable-next-line no-console -- live verification evidence
    console.log(
      `P10 live provider evidence: attempts ${operation?.attemptCount ?? 0}, usage records ${usage.length}, tasks ${workspace.tasks.length}, phases ${(workspace.phases ?? []).length}`,
    )
  }, 600_000)
})
