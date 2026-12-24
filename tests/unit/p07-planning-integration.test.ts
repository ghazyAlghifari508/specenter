import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase } from '@/db'
import { resolveProjectWireframe } from '@/features/wireframe/domain/wireframe-migration'
import { computeHierarchyRevision } from '@/features/feature-canvas/domain/hierarchy-schema'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import {
  recoverFeatureGenerationOperation,
  startFeatureGenerationForAccount,
} from '@/server/ai/durable-operations'
import type { StructuredGenerator } from '@/server/ai/execution'
import {
  cancelAiOperationOperation,
  getAiOperationStatusOperation,
} from '@/server/ai/operation-control'
import {
  getOperationById,
  listAttemptsForOperation,
  listUsageRecordsForOperation,
} from '@/server/ai/operations-store'
import { createAiOperationQueuePort, stopAiOperationQueueProducer } from '@/server/ai/queue'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import { startAiWorker, type AiWorkerRuntimeHandle } from '@/server/ai/worker-runtime'
import {
  completeDiscovery,
  completeTechStackAndGenerateFeatures,
  createDraftProject,
  getProject,
  saveTechStackDraft,
} from '@/server/project-lifecycle'
import { mutatePlanningArtifact } from '@/server/projects/planning-artifacts'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeCompletableIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)
const live = process.env.RUN_P07_LIVE_TEST === '1'
const groundedOutput = {
  nodes: [
    {
      ref: 'expenses',
      parentRef: null,
      kind: 'module',
      title: 'Expense tracking',
      description: 'Organize daily expenses.',
    },
    {
      ref: 'record',
      parentRef: 'expenses',
      kind: 'feature',
      title: 'Record expenses',
      description: 'Save the amount and category for each expense.',
    },
    {
      ref: 'validate',
      parentRef: 'record',
      kind: 'subfeature',
      title: 'Validate expense and category',
      description: 'Require an amount and select a budget category.',
    },
  ],
}
function response(output: unknown) {
  return {
    output,
    usage: { inputTokens: 40, outputTokens: 25, totalTokens: 65 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

describe.runIf(databaseConfigured)('P07 canonical planning via real PostgreSQL and pg-boss', () => {
  let actor: ProjectIntegrationActor
  let other: ProjectIntegrationActor
  let worker: AiWorkerRuntimeHandle
  let enqueueForTest: (operationId: string) => Promise<string | null> = () => {
    throw new Error('Test queue is not initialized')
  }
  const provider = vi.fn<StructuredGenerator>()
  const overrides = live
    ? undefined
    : { structuredGenerator: provider, limits: { timeoutMs: 4_000, backoffBaseMs: 0 } }

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('p07-owner')
    other = await createProjectIntegrationActor('p07-other')
    // Private queue namespace: parallel worker suites must never consume this
    // suite's jobs (they would execute them under different runtime overrides).
    worker = await startAiWorker({
      queueName: 'p07-planning-integration',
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

  it('validates generation, accepts only stored output and persists planning changes', async () => {
    if (!live)
      provider
        .mockResolvedValueOnce(response({ nodes: [] }))
        .mockResolvedValueOnce(
          response({
            nodes: groundedOutput.nodes.map((node) =>
              node.kind === 'subfeature' ? { ...node, parentRef: 'missing' } : node,
            ),
          }),
        )
        .mockResolvedValueOnce(response(groundedOutput))
    const ideaText =
      'Personal finance web application for tracking daily expenses and monthly budgets.'
    const name = 'P07 disposable expense planner'
    const draft = makeCompletableIntegrationDiscoveryDraft({
      ideaText,
      inferredName: name,
      analysisSummary: ideaText,
      categoryKey: 'finance-fintrack',
    })
    const projectId = makeIntegrationProjectId('p07-scope')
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
    if (!discovery.ok || !discovery.project.confirmedDiscovery)
      throw new Error('Discovery completion failed')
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
    const expectedWriteRevision = saved.project.techStackWriteRevision ?? 0
    if (!live) {
      const cancelStart = await startFeatureGenerationForAccount(
        actor.accountId,
        {
          projectId,
          expectedStackWriteRevision: expectedWriteRevision,
          operationId: globalThis.crypto.randomUUID(),
        },
        overrides,
        async () => globalThis.crypto.randomUUID(),
      )
      if (!cancelStart.ok) throw new Error(cancelStart.reason)
      const cancelledId = cancelStart.operationId
      expect(
        await cancelAiOperationOperation({ operationId: cancelledId }, actor.request),
      ).toMatchObject({
        ok: true,
        operation: { status: 'cancelled' },
      })
      expect(
        await runDurableAiOperationJob({ operationId: cancelledId }, { overrides }),
      ).toMatchObject({
        status: 'skipped',
        reason: 'not-queued',
      })
      expect(await listAttemptsForOperation(cancelledId)).toEqual([])
      expect(await listUsageRecordsForOperation(cancelledId)).toEqual([])
    }
    const requestedOperationId = globalThis.crypto.randomUUID()
    const request = {
      projectId,
      expectedStackWriteRevision: expectedWriteRevision,
      operationId: requestedOperationId,
    }
    const started = await startFeatureGenerationForAccount(
      actor.accountId,
      request,
      overrides,
      enqueueForTest,
    )
    if (!started.ok) throw new Error(started.reason)
    const operationId = started.operationId
    expect(
      await startFeatureGenerationForAccount(actor.accountId, request, overrides, enqueueForTest),
    ).toEqual({
      ok: true,
      operationId,
    })
    await vi.waitFor(
      async () => {
        const row = await getOperationById(operationId)
        if (row?.status === 'failed') throw new Error(`Worker failed: ${row.errorCode}`)
        expect(row?.status).toBe('succeeded')
      },
      { interval: 500, timeout: live ? 150_000 : 8000 },
    )
    expect(await recoverFeatureGenerationOperation({ projectId }, actor.request)).toEqual({
      ok: true,
      operationId,
    })
    expect(await recoverFeatureGenerationOperation({ projectId }, other.request)).toMatchObject({
      ok: false,
      reason: 'not-found',
    })
    const status = await getAiOperationStatusOperation({ operationId }, actor.request)
    if (!status.ok || status.operation.result?.operationType !== 'tech-stack.generate-features')
      throw new Error('Missing durable result')
    expect(await getAiOperationStatusOperation({ operationId }, other.request)).toMatchObject({
      ok: false,
      reason: 'not-found',
    })
    const handoff = status.operation.result.result
    const acceptance = {
      projectId,
      techStackDraft: stack,
      featureGenerationHandoff: handoff,
      expectedRevision: saved.project.revision ?? 0,
      expectedWriteRevision,
    }
    expect(
      await completeTechStackAndGenerateFeatures(
        {
          ...acceptance,
          featureGenerationHandoff: { ...handoff, operationId: globalThis.crypto.randomUUID() },
        },
        actor.request,
      ),
    ).toMatchObject({ ok: false })
    const accepted = await completeTechStackAndGenerateFeatures(
      {
        ...acceptance,
        featureGenerationHandoff: {
          ...handoff,
          seedNodes: handoff.seedNodes.map((node, index) =>
            index === 0 ? { ...node, title: 'Browser forged title' } : node,
          ),
        },
      },
      actor.request,
    )
    if (!accepted.ok || !accepted.project.featureCanvasState)
      throw new Error(`Acceptance failed: ${accepted.ok ? 'missing canvas' : accepted.reason}`)
    const canvas = accepted.project.featureCanvasState
    expect(canvas.nodes.some((node) => node.title === 'Browser forged title')).toBe(false)
    const nodes = canvas.nodes
    const contentNodes = canvas.nodes.map((node) =>
      node.kind === 'feature' ? { ...node, description: 'A manually revised description.' } : node,
    )
    const changedCanvas = {
      ...canvas,
      positions: Object.fromEntries(
        Object.entries(canvas.positions).map(([id, pos]) => [id, { ...pos, x: pos.x + 1 }]),
      ),
    }
    const mutation = {
      projectId,
      expectedRevision: canvas.writeRevision,
      mutation: { type: 'feature', state: changedCanvas },
    }
    expect(await mutatePlanningArtifact(mutation, other.request)).toMatchObject({
      ok: false,
      reason: 'not-found',
    })
    expect(
      await mutatePlanningArtifact(
        {
          projectId,
          expectedRevision: canvas.writeRevision,
          mutation: {
            type: 'feature',
            state: {
              ...canvas,
              nodes: contentNodes,
              hierarchyRevision: computeHierarchyRevision(contentNodes, canvas.scopeExclusions),
            },
          },
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })
    const invalidNodes = nodes.map((node) =>
      node.kind === 'subfeature' ? { ...node, parentId: 'unknown-node' } : node,
    )
    expect(
      await mutatePlanningArtifact(
        {
          ...mutation,
          mutation: {
            type: 'feature',
            state: {
              ...changedCanvas,
              nodes: invalidNodes,
              hierarchyRevision: computeHierarchyRevision(invalidNodes, canvas.scopeExclusions),
            },
          },
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })
    const concurrent = await Promise.all([
      mutatePlanningArtifact(mutation, actor.request),
      mutatePlanningArtifact(mutation, actor.request),
    ])
    const edited = concurrent.find((result) => result.ok)
    if (!edited) throw new Error('Neither concurrent save succeeded')
    expect(concurrent.filter((result) => !result.ok)).toEqual([{ ok: false, reason: 'stale' }])
    expect(await mutatePlanningArtifact(mutation, actor.request)).toEqual({
      ok: false,
      reason: 'stale',
    })
    const repeated = await completeTechStackAndGenerateFeatures(acceptance, actor.request)
    expect(repeated).toMatchObject({
      ok: true,
      project: { featureCanvasState: { hierarchyRevision: changedCanvas.hierarchyRevision } },
    })
    expect(await getProject({ projectId }, actor.request)).toMatchObject({
      ok: true,
      project: { featureCanvasState: { nodes } },
    })
    const placed = await mutatePlanningArtifact(
      {
        projectId,
        expectedRevision: edited.project.featureCanvasState?.writeRevision,
        mutation: {
          type: 'feature',
          state: {
            ...changedCanvas,
            positions: Object.fromEntries(
              Object.entries(canvas.positions).map(([id, pos]) => [id, { ...pos, x: pos.x + 48 }]),
            ),
          },
        },
      },
      actor.request,
    )
    if (!placed.ok) throw new Error(`Canvas layout: ${placed.reason}`)
    expect(placed.project.featureCanvasState).toMatchObject({
      hierarchyRevision: changedCanvas.hierarchyRevision,
      layoutRevision: (edited.project.featureCanvasState?.layoutRevision ?? 0) + 1,
    })

    const initialWireframe = resolveProjectWireframe({ project: placed.project }).state
    if (!initialWireframe) throw new Error('Expected Wireframe derivation')
    const initialized = await mutatePlanningArtifact(
      {
        projectId,
        expectedRevision: 0,
        mutation: { type: 'wireframe', state: initialWireframe },
      },
      actor.request,
    )
    if (!initialized.ok || !initialized.project.wireframeState)
      throw new Error(
        `Wireframe initialization: ${initialized.ok ? 'missing' : initialized.reason}`,
      )
    const wire = initialized.project.wireframeState
    expect(
      await mutatePlanningArtifact(
        {
          projectId,
          expectedRevision: wire.writeRevision,
          mutation: {
            type: 'wireframe',
            state: {
              ...wire,
              pages: wire.pages.map((page, index) =>
                index === 0 ? { ...page, name: 'Expense entry', manuallyEdited: true } : page,
              ),
            },
          },
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })
    const editedWireframe = wire
    const moved = await mutatePlanningArtifact(
      {
        projectId,
        expectedRevision: editedWireframe.writeRevision,
        mutation: {
          type: 'wireframe',
          state: {
            ...editedWireframe,
            positions: Object.fromEntries(
              Object.entries(editedWireframe.positions).map(([id, pos]) => [
                id,
                { ...pos, y: pos.y + 36 },
              ]),
            ),
          },
        },
      },
      actor.request,
    )
    if (!moved.ok || !moved.project.wireframeState)
      throw new Error('Wireframe frame movement failed')
    expect(moved.project.wireframeState.revision).toBe(editedWireframe.revision)
    expect(moved.project.wireframeState.layoutRevision).toBe(editedWireframe.layoutRevision + 1)
    expect(await getProject({ projectId }, actor.request)).toMatchObject({
      ok: true,
      project: { wireframeState: { positions: moved.project.wireframeState.positions } },
    })
    const layout = await mutatePlanningArtifact(
      {
        projectId,
        expectedRevision: moved.project.wireframeState.writeRevision,
        mutation: { type: 'wireframe-viewport', state: { viewport: { x: 50, y: 100, zoom: 0.8 } } },
      },
      actor.request,
    )
    if (!layout.ok) throw new Error(`Wireframe viewport: ${layout.reason}`)
    expect(layout.project.wireframeState).toMatchObject({
      revision: editedWireframe.revision,
      layoutRevision: moved.project.wireframeState.layoutRevision + 1,
    })
    const savedFeature = layout.project.featureCanvasState
    if (!savedFeature) throw new Error('Expected canonical Feature Canvas')
    const revisedNodes = savedFeature.nodes.map((node) =>
      node.kind === 'feature' ? { ...node, title: node.title + ' revised' } : node,
    )
    expect(
      await mutatePlanningArtifact(
        {
          projectId,
          expectedRevision: savedFeature.writeRevision,
          mutation: {
            type: 'feature',
            state: {
              ...savedFeature,
              nodes: revisedNodes,
              hierarchyRevision: computeHierarchyRevision(
                revisedNodes,
                savedFeature.scopeExclusions,
              ),
            },
          },
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })
    const revised = layout
    expect(revised.project.wireframeState).toEqual(layout.project.wireframeState)
    expect(
      await mutatePlanningArtifact(
        {
          projectId,
          expectedRevision: revised.project.revision,
          mutation: { type: 'complete', expectedHierarchyRevision: 'stale-hierarchy-revision' },
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })
    const restored = await mutatePlanningArtifact(
      {
        projectId,
        expectedRevision: revised.project.featureCanvasState?.writeRevision,
        mutation: { type: 'feature', state: savedFeature },
      },
      actor.request,
    )
    if (!restored.ok) throw new Error(restored.reason)
    const completed = await mutatePlanningArtifact(
      {
        projectId,
        expectedRevision: restored.project.revision,
        mutation: { type: 'complete', expectedHierarchyRevision: changedCanvas.hierarchyRevision },
      },
      actor.request,
    )
    expect(completed).toMatchObject({
      ok: true,
      project: {
        planningStage: 'workspace',
        initialPrdHandoff: {
          hierarchyRevision: changedCanvas.hierarchyRevision,
          wireframeRevision: editedWireframe.revision,
        },
      },
    })
    expect(await mutatePlanningArtifact(mutation, actor.request)).toEqual({
      ok: false,
      reason: 'planning-locked',
    })
    const attempts = await listAttemptsForOperation(operationId)
    if (!live)
      expect(attempts.map(({ status }) => status)).toEqual([
        'invalid_output',
        'invalid_output',
        'succeeded',
      ])
    expect((await listUsageRecordsForOperation(operationId)).length).toBe(attempts.length)
  }, 170_000)
})
