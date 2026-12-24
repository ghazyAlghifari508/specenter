import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase } from '@/db'
import { BUILD_GENERATION_SYSTEM_PROMPT } from '@/server/ai/build-generation'
import { startBuildGenerationForAccount } from '@/server/ai/build-operations'
import type { StructuredGenerator, StructuredStreamGenerator } from '@/server/ai/execution'
import { getAiOperationStatusOperation } from '@/server/ai/operation-control'
import { getOperationById, listUsageRecordsForOperation } from '@/server/ai/operations-store'
import { OperationProgressSchema } from '@/schemas/ai'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import { getProject } from '@/server/project-lifecycle'
import {
  acceptBuildGeneration,
  applyBuildProposal,
  createBuildVersion,
  getBuildVersionOperation,
  listBuildVersionsOperation,
  mutateBuildPlan,
  mutateBuildProgress,
  restoreBuildVersion,
  saveBuildLayout,
  saveSpecDocument,
} from '@/server/projects/workspace-operations'
import type { BuildModelPlan } from '@/features/tasks/domain/generation/model-plan'
import type { ProjectRecord } from '@/schemas/project'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP10BuildProject, type P10BuildFixture } from './p10-project-fixture'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

function response(output: unknown) {
  return {
    output,
    usage: { inputTokens: 120, outputTokens: 90, totalTokens: 210 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

function buildModel(fixture: P10BuildFixture): BuildModelPlan {
  return {
    summary: 'Implement the garden planning workflow.',
    phases: [
      { key: 'foundation', title: 'Foundation' },
      { key: 'plots', title: 'Plot management' },
      { key: 'verification', title: 'Integration & Verification' },
    ],
    tasks: [
      {
        key: 'setup',
        phaseKey: 'foundation',
        title: 'Initialize the garden application',
        objective: 'Create the application shell and baseline configuration.',
        implementationScope: ['Configure the application shell and routing.'],
        verificationRequirements: ['Verify the application starts.'],
        featureIds: [],
        subfeatureIds: [],
        requirementIds: [],
        criterionIds: [],
        designScreenIds: [],
        dependsOn: [],
      },
      {
        key: 'plot-form',
        phaseKey: 'plots',
        title: 'Implement the plot form',
        objective: 'Add and validate a garden plot from the workspace.',
        implementationScope: ['Render the plot form.', 'Validate the plot size.'],
        verificationRequirements: ['Verify an invalid plot is rejected.'],
        featureIds: [fixture.featureId],
        subfeatureIds: [],
        requirementIds: [fixture.requirementId].filter(Boolean),
        criterionIds: [fixture.criterionId],
        designScreenIds: [fixture.screenId],
        dependsOn: ['setup'],
      },
      {
        key: 'verify',
        phaseKey: 'verification',
        title: 'Verify the garden workflow',
        objective: 'Check the implemented workflow against the accepted criteria.',
        implementationScope: ['Exercise the plot workflow end to end.'],
        verificationRequirements: ['Verify the accepted criteria pass.'],
        featureIds: [],
        subfeatureIds: [],
        requirementIds: [],
        criterionIds: [fixture.criterionId],
        designScreenIds: [],
        dependsOn: ['plot-form'],
      },
    ],
  }
}

/** Deep-copies the Spec document and changes one paragraph text meaningfully. */
function changedSpecContent(project: ProjectRecord) {
  const document = project.prdWorkspaceState!.document
  const content = JSON.parse(JSON.stringify(document.content)) as typeof document.content
  const walk = (node: typeof content): boolean => {
    if (node.type === 'paragraph') {
      for (const child of node.content ?? []) {
        if (typeof child.text === 'string' && child.text.trim().length > 0) {
          child.text = `${child.text} (revised)`
          return true
        }
      }
    }
    for (const child of node.content ?? []) {
      if (walk(child)) return true
    }
    return false
  }
  if (!walk(content)) throw new Error('Spec fixture has no paragraph text to change')
  return { content, sectionMappings: document.sectionMappings }
}

describe.runIf(databaseConfigured)('P10 durable Build workflow on real PostgreSQL', () => {
  let actor: ProjectIntegrationActor
  let other: ProjectIntegrationActor

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('p10-owner')
    other = await createProjectIntegrationActor('p10-other')
  })

  afterAll(async () => {
    await cleanupProjectIntegrationActors([actor, other].filter(Boolean))
    await closeDatabase()
  })

  const fakeEnqueue = async () => globalThis.crypto.randomUUID()

  function deferred() {
    let resolve: () => void = () => undefined
    const promise = new Promise<void>((done) => {
      resolve = done
    })
    return { promise, resolve }
  }

  async function runJob(
    operationId: string,
    overrides: {
      structuredGenerator: StructuredGenerator
      limits: { timeoutMs: number; backoffBaseMs: number }
    },
  ) {
    const outcome = await runDurableAiOperationJob({ operationId }, { overrides })
    if (outcome.status === 'failed') throw new Error(`Worker failed: ${outcome.reason}`)
    return outcome
  }

  async function reload(projectId: string) {
    const result = await getProject({ projectId }, actor.request)
    if (!result.ok) throw new Error(result.reason)
    return result.project
  }

  it('generates, accepts, mutates, versions, restores and acknowledges Build', async () => {
    const fixture = await createP10BuildProject(actor, 'workflow')
    const { projectId } = fixture
    const provider = vi.fn<StructuredGenerator>(async (request) => {
      if (request.system === BUILD_GENERATION_SYSTEM_PROMPT) {
        return response(buildModel(fixture))
      }
      throw new Error(`Unexpected provider prompt: ${request.system.slice(0, 60)}`)
    })
    const overrides = {
      structuredGenerator: provider,
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const current = fixture.project
    const request = {
      projectId,
      operationId: globalThis.crypto.randomUUID(),
      expectedProjectRevision: current.revision ?? 0,
      expectedSpecDocumentRevision: current.prdWorkspaceState!.document.documentRevision,
      expectedSpecMeaningfulRevision: current.prdWorkspaceState!.document.meaningfulRevision,
      expectedSpecWriteRevision: current.prdWriteRevision!,
      expectedAcRevision: current.acWorkspaceState!.revision,
      expectedAcWriteRevision: current.acWriteRevision!,
    }

    // Cross-account registration is indistinguishable from a missing project.
    expect(
      await startBuildGenerationForAccount(other.accountId, request, overrides, fakeEnqueue),
    ).toMatchObject({ ok: false, reason: 'not-found' })
    expect(
      await startBuildGenerationForAccount(actor.accountId, request, overrides, fakeEnqueue),
    ).toEqual({ ok: true, operationId: request.operationId })
    // Idempotent registration of the same source fingerprint.
    expect(
      await startBuildGenerationForAccount(
        actor.accountId,
        { ...request, operationId: globalThis.crypto.randomUUID() },
        overrides,
        fakeEnqueue,
      ),
    ).toEqual({ ok: true, operationId: request.operationId })

    await runJob(request.operationId, overrides)
    expect(
      await runDurableAiOperationJob({ operationId: request.operationId }, { overrides }),
    ).toMatchObject({ status: 'skipped', reason: 'not-queued' })
    const providerCalls = provider.mock.calls.length
    expect(providerCalls).toBe(1)

    const status = await getAiOperationStatusOperation(
      { operationId: request.operationId },
      actor.request,
    )
    expect(status).toMatchObject({ ok: true, operation: { status: 'succeeded' } })
    if (!status.ok || !status.operation.result) throw new Error('Missing Build result')
    expect(status.operation.result.operationType).toBe('build.generate-plan')
    expect(
      await getAiOperationStatusOperation({ operationId: request.operationId }, other.request),
    ).toMatchObject({ ok: false, reason: 'not-found' })

    // Forged / foreign / wrong-project acceptance is rejected before any write.
    expect(
      await acceptBuildGeneration(
        { projectId, operationId: globalThis.crypto.randomUUID() },
        actor.request,
      ),
    ).toMatchObject({ ok: false, reason: 'invalid' })
    expect(
      await acceptBuildGeneration({ projectId, operationId: request.operationId }, other.request),
    ).toMatchObject({ ok: false })
    expect(
      await acceptBuildGeneration(
        {
          projectId: makeIntegrationProjectId('p10-wrong-project'),
          operationId: request.operationId,
        },
        actor.request,
      ),
    ).toMatchObject({ ok: false })
    expect((await reload(projectId)).taskWorkspaceState).toBeUndefined()

    const accepted = await acceptBuildGeneration(
      { projectId, operationId: request.operationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    const workspace = accepted.project.taskWorkspaceState!
    expect(workspace.tasks).toHaveLength(3)
    expect(workspace.phases?.map((phase) => phase.title)).toEqual([
      'Foundation',
      'Plot management',
      'Integration & Verification',
    ])
    expect(workspace.versions).toHaveLength(1)
    expect(workspace.planWriteRevision).toBe(1)
    expect(workspace.progressWriteRevision).toBe(1)
    expect(workspace.layoutRevision).toBe(1)
    expect(workspace.tasks.every((task) => task.status === 'To do')).toBe(true)
    expect(workspace.tasks[1]?.designReferences?.[0]?.screenId).toBe(fixture.screenId)
    expect(accepted.project.downstreamArtifactStatus?.tasksNeedsReview).toBe(false)
    expect(accepted.project.downstreamArtifactStatus?.lastTasksSyncedAcRevision).toBe(
      workspace.source.acRevision,
    )
    const usageBefore = await listUsageRecordsForOperation(request.operationId)

    // Duplicate acceptance is idempotent: no new provider call, usage or version.
    const repeated = await acceptBuildGeneration(
      { projectId, operationId: request.operationId },
      actor.request,
    )
    if (!repeated.ok) throw new Error(repeated.reason)
    expect(repeated.project.taskWorkspaceState?.versions).toHaveLength(1)
    expect(repeated.project.taskWorkspaceState?.planWriteRevision).toBe(1)
    expect(await listUsageRecordsForOperation(request.operationId)).toHaveLength(usageBefore.length)
    expect(provider.mock.calls.length).toBe(providerCalls)

    // ── Plan mutation with plan write revision ──────────────────────────
    const target = workspace.tasks[0]!
    const edited = await mutateBuildPlan(
      {
        kind: 'update-task',
        projectId,
        taskId: target.id,
        patch: { title: 'Initialize the garden workspace', priority: 'high' },
        expectedPlanWriteRevision: 1,
      },
      actor.request,
    )
    if (!edited.ok) throw new Error(edited.reason)
    const editedWorkspace = edited.project.taskWorkspaceState!
    expect(editedWorkspace.planWriteRevision).toBe(2)
    expect(editedWorkspace.progressWriteRevision).toBe(1)
    expect(editedWorkspace.tasks[0]?.title).toBe('Initialize the garden workspace')
    expect(editedWorkspace.tasks[0]?.priority).toBe('high')
    expect(
      await mutateBuildPlan(
        {
          kind: 'update-task',
          projectId,
          taskId: target.id,
          patch: { title: 'Stale edit' },
          expectedPlanWriteRevision: 1,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })

    // ── Progress mutation with an independent revision ──────────────────
    const progress = await mutateBuildProgress(
      {
        kind: 'set-status',
        projectId,
        taskId: target.id,
        status: 'In progress',
        expectedProgressWriteRevision: 1,
      },
      actor.request,
    )
    if (!progress.ok) throw new Error(progress.reason)
    const progressedWorkspace = progress.project.taskWorkspaceState!
    expect(progressedWorkspace.progressWriteRevision).toBe(2)
    expect(progressedWorkspace.progressRevision).not.toBe(workspace.progressRevision)
    expect(progressedWorkspace.planWriteRevision).toBe(2)
    expect(progressedWorkspace.tasks[0]?.status).toBe('In progress')
    expect(progressedWorkspace.tasks[0]?.lastStatusUpdate?.source).toBe('manual')
    expect(progressedWorkspace.kanbanOrder['In progress']).toContain(target.id)
    expect(progressedWorkspace.kanbanOrder['To do']).not.toContain(target.id)
    expect(
      await mutateBuildProgress(
        {
          kind: 'set-status',
          projectId,
          taskId: target.id,
          status: 'Done',
          expectedProgressWriteRevision: 1,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })

    // A plan edit never overwrites newer progress.
    const planAfterProgress = await mutateBuildPlan(
      {
        kind: 'update-task',
        projectId,
        taskId: target.id,
        patch: { description: 'Revised objective.' },
        expectedPlanWriteRevision: 2,
      },
      actor.request,
    )
    if (!planAfterProgress.ok) throw new Error(planAfterProgress.reason)
    expect(planAfterProgress.project.taskWorkspaceState?.tasks[0]?.status).toBe('In progress')
    expect(planAfterProgress.project.taskWorkspaceState?.progressWriteRevision).toBe(2)

    // ── Layout mutation with an independent revision ────────────────────
    const layout = await saveBuildLayout(
      {
        projectId,
        positions: { [target.id]: { x: 240, y: 120 } },
        viewport: { x: 10, y: -10, zoom: 1.1 },
        viewportInitialized: true,
        activeView: 'canvas',
        selectedTaskId: target.id,
        expectedLayoutRevision: 1,
      },
      actor.request,
    )
    if (!layout.ok) throw new Error(layout.reason)
    expect(layout.project.taskWorkspaceState?.layoutRevision).toBe(2)
    expect(layout.project.taskWorkspaceState?.planWriteRevision).toBe(3)
    expect(layout.project.taskWorkspaceState?.progressWriteRevision).toBe(2)
    expect(layout.project.taskWorkspaceState?.tasks[0]?.title).toBe(
      'Initialize the garden workspace',
    )
    expect(layout.project.taskWorkspaceState?.positions[target.id]).toEqual({ x: 240, y: 120 })
    expect(layout.project.taskWorkspaceState?.viewport).toEqual({ x: 10, y: -10, zoom: 1.1 })
    expect(layout.project.taskWorkspaceState?.activeView).toBe('canvas')
    expect(
      await saveBuildLayout(
        {
          projectId,
          viewport: { x: 0, y: 0, zoom: 1 },
          expectedLayoutRevision: 1,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })
    // Unsupported zoom and unknown node references are rejected.
    expect(
      await saveBuildLayout(
        { projectId, viewport: { x: 0, y: 0, zoom: 99 }, expectedLayoutRevision: 2 },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(
      await saveBuildLayout(
        {
          projectId,
          positions: { task_invented: { x: 0, y: 0 } },
          expectedLayoutRevision: 2,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })

    // ── Checkpoint and restoration ─────────────────────────────────────
    const checkpoint = await createBuildVersion(
      { projectId, expectedPlanWriteRevision: 3, source: 'manual', title: 'Reviewed plan' },
      actor.request,
    )
    if (!checkpoint.ok) throw new Error(checkpoint.reason)
    const versions = await listBuildVersionsOperation({ projectId }, actor.request)
    if (!versions.ok) throw new Error(versions.reason)
    expect(versions.versions.length).toBeGreaterThanOrEqual(2)
    const initialVersionId = versions.versions[0]!.id
    expect(
      await getBuildVersionOperation({ projectId, versionId: initialVersionId }, other.request),
    ).toMatchObject({ ok: false, reason: 'not-found' })

    const beforeRestore = await reload(projectId)
    const restored = await restoreBuildVersion(
      {
        projectId,
        versionId: initialVersionId,
        expectedPlanWriteRevision: beforeRestore.taskWorkspaceState!.planWriteRevision!,
      },
      actor.request,
    )
    if (!restored.ok) throw new Error(restored.reason)
    const restoredWorkspace = restored.project.taskWorkspaceState!
    expect(restoredWorkspace.versions.at(-1)?.source).toBe('restored')
    expect(restoredWorkspace.versions.at(-1)?.restoredFromVersionId).toBe(initialVersionId)
    expect(restoredWorkspace.tasks[0]?.title).toBe('Initialize the garden application')
    // Documented prototype restore semantics: a task whose scope changed is
    // reset to To do with a review requirement, while newer layout by stable id
    // is preserved.
    expect(restoredWorkspace.tasks[0]?.status).toBe('To do')
    expect(restoredWorkspace.tasks[0]?.reviewState.required).toBe(true)
    expect(restoredWorkspace.positions[target.id]).toEqual({ x: 240, y: 120 })
    expect(restoredWorkspace.viewport).toEqual({ x: 10, y: -10, zoom: 1.1 })
    expect(
      await restoreBuildVersion(
        {
          projectId,
          versionId: initialVersionId,
          expectedPlanWriteRevision: beforeRestore.taskWorkspaceState!.planWriteRevision!,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })

    // ── Existing Assistant proposal through the canonical boundary ─────
    const beforeProposal = await reload(projectId)
    const proposalWorkspace = beforeProposal.taskWorkspaceState!
    const proposalTarget = proposalWorkspace.tasks[0]!
    const proposal = await applyBuildProposal(
      {
        projectId,
        proposalId: 'proposal_p10_workflow',
        basePlanRevision: proposalWorkspace.planRevision,
        sourceRevisionFingerprint: `${proposalWorkspace.source.prdRevision}|${proposalWorkspace.source.acRevision}|${proposalWorkspace.source.featureRevision}|${proposalWorkspace.source.stackRevision}`,
        instruction: 'Rename the setup task',
        changes: [
          {
            id: 'chg_p10_1',
            kind: 'modify',
            targetTaskId: proposalTarget.id,
            task: { ...proposalTarget, title: 'Set up the garden application' },
            description: 'Rename the setup task.',
          },
        ],
        expectedPlanWriteRevision: proposalWorkspace.planWriteRevision!,
      },
      actor.request,
    )
    if (!proposal.ok) throw new Error(proposal.reason)
    expect(proposal.project.taskWorkspaceState?.tasks[0]?.title).toBe(
      'Set up the garden application',
    )
    expect(proposal.project.taskWorkspaceState?.tasks[0]?.status).toBe('To do')
    expect(proposal.project.taskWorkspaceState?.versions.at(-1)?.source).toBe('ai-assisted')
    // Duplicate proposal application is idempotent.
    const duplicateProposal = await applyBuildProposal(
      {
        projectId,
        proposalId: 'proposal_p10_workflow',
        basePlanRevision: proposalWorkspace.planRevision,
        sourceRevisionFingerprint: `${proposalWorkspace.source.prdRevision}|${proposalWorkspace.source.acRevision}|${proposalWorkspace.source.featureRevision}|${proposalWorkspace.source.stackRevision}`,
        instruction: 'Rename the setup task',
        changes: [
          {
            id: 'chg_p10_1',
            kind: 'modify',
            targetTaskId: proposalTarget.id,
            task: { ...proposalTarget, title: 'Set up the garden application' },
            description: 'Rename the setup task.',
          },
        ],
        expectedPlanWriteRevision: proposalWorkspace.planWriteRevision!,
      },
      actor.request,
    )
    expect(duplicateProposal).toMatchObject({ ok: true })

    // ── Source drift is honest, acknowledgeable and non-destructive ─────
    await new Promise((resolve) => setTimeout(resolve, 5))
    const editedSpec = await saveSpecDocument(
      {
        projectId,
        document: changedSpecContent(await reload(projectId)),
        expectedWriteRevision: (await reload(projectId)).prdWriteRevision!,
      },
      actor.request,
    )
    if (!editedSpec.ok) throw new Error(editedSpec.reason)
    const drifted = await reload(projectId)
    expect(drifted.downstreamArtifactStatus?.tasksNeedsReview).toBe(true)
    expect(drifted.taskWorkspaceState?.tasks).toHaveLength(3)
    expect(drifted.taskWorkspaceState?.tasks[0]?.title).toBe('Set up the garden application')
    expect(drifted.taskWorkspaceState?.positions[target.id]).toEqual({ x: 240, y: 120 })

    const acknowledged = await mutateBuildPlan(
      {
        kind: 'acknowledge-review',
        projectId,
        expectedPlanWriteRevision: drifted.taskWorkspaceState!.planWriteRevision!,
      },
      actor.request,
    )
    if (!acknowledged.ok) throw new Error(acknowledged.reason)
    expect(acknowledged.project.downstreamArtifactStatus?.tasksNeedsReview).toBe(false)
    // Acknowledgment is not synchronization: captured provenance is unchanged.
    expect(acknowledged.project.taskWorkspaceState?.source.prdRevision).toBe(
      drifted.taskWorkspaceState?.source.prdRevision,
    )
    const secondSpecEdit = await saveSpecDocument(
      {
        projectId,
        document: changedSpecContent(await reload(projectId)),
        expectedWriteRevision: (await reload(projectId)).prdWriteRevision!,
      },
      actor.request,
    )
    if (!secondSpecEdit.ok) throw new Error(secondSpecEdit.reason)
    expect((await reload(projectId)).downstreamArtifactStatus?.tasksNeedsReview).toBe(true)
  })

  it('streams validated Build phases and tasks without touching canonical progress', async () => {
    const fixture = await createP10BuildProject(actor, 'build-progress')
    const { projectId } = fixture
    const current = fixture.project
    const model = buildModel(fixture)
    const request = {
      projectId,
      operationId: globalThis.crypto.randomUUID(),
      expectedProjectRevision: current.revision ?? 0,
      expectedSpecDocumentRevision: current.prdWorkspaceState!.document.documentRevision,
      expectedSpecMeaningfulRevision: current.prdWorkspaceState!.document.meaningfulRevision,
      expectedSpecWriteRevision: current.prdWriteRevision!,
      expectedAcRevision: current.acWorkspaceState!.revision,
      expectedAcWriteRevision: current.acWriteRevision!,
    }
    const invalidTask = {
      ...model.tasks[0]!,
      key: 'invalid-reference',
      title: 'Invalid reference task',
      featureIds: ['invented_feature'],
    }
    const gate = deferred()
    const stream: StructuredStreamGenerator = () => ({
      partials: (async function* () {
        yield {
          summary: model.summary,
          phases: [model.phases[0]],
          tasks: [model.tasks[0]],
        }
        await gate.promise
        yield {
          summary: model.summary,
          phases: model.phases,
          tasks: [...model.tasks, invalidTask],
        }
      })(),
      completed: Promise.resolve({
        output: model,
        usage: { inputTokens: 80, outputTokens: 60, totalTokens: 140 },
        finishReason: 'stop',
      }),
    })
    const overrides = {
      structuredStreamGenerator: stream,
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const started = await startBuildGenerationForAccount(
      actor.accountId,
      request,
      overrides,
      fakeEnqueue,
    )
    if (!started.ok) throw new Error(started.reason)
    const operationId = started.operationId
    const job = runDurableAiOperationJob({ operationId }, { overrides })

    await vi.waitFor(
      async () => {
        const row = await getOperationById(operationId)
        expect(OperationProgressSchema.parse(row?.progress).build?.tasks).toHaveLength(1)
      },
      { interval: 50, timeout: 10_000 },
    )
    const running = await getOperationById(operationId)
    expect(running?.status).toBe('running')
    const runningProgress = OperationProgressSchema.parse(running?.progress)
    expect(runningProgress.build?.summary).toBe(model.summary)
    expect(runningProgress.build?.tasks[0]?.displayId).toBe('T-001')
    // Provisional tasks never initialize canonical Build state.
    expect((await reload(projectId)).taskWorkspaceState ?? null).toBeNull()

    gate.resolve()
    const outcome = await job
    expect(outcome.status).toBe('completed')
    const finished = await getOperationById(operationId)
    expect(finished?.status).toBe('succeeded')
    expect(finished?.progress).toBeNull()

    const accepted = await acceptBuildGeneration({ projectId, operationId }, actor.request)
    if (!accepted.ok) throw new Error(accepted.reason)
    expect(accepted.project.taskWorkspaceState?.tasks.length).toBe(model.tasks.length)
  }, 300_000)

  it('rejects acceptance after the Spec changes and never initializes an artifact', async () => {
    const fixture = await createP10BuildProject(actor, 'stale-accept')
    const provider = vi.fn<StructuredGenerator>(async (request) => {
      if (request.system === BUILD_GENERATION_SYSTEM_PROMPT) {
        return response(buildModel(fixture))
      }
      throw new Error('Unexpected provider prompt')
    })
    const overrides = {
      structuredGenerator: provider,
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const current = fixture.project
    const operationId = globalThis.crypto.randomUUID()
    const started = await startBuildGenerationForAccount(
      actor.accountId,
      {
        projectId: fixture.projectId,
        operationId,
        expectedProjectRevision: current.revision ?? 0,
        expectedSpecDocumentRevision: current.prdWorkspaceState!.document.documentRevision,
        expectedSpecMeaningfulRevision: current.prdWorkspaceState!.document.meaningfulRevision,
        expectedSpecWriteRevision: current.prdWriteRevision!,
        expectedAcRevision: current.acWorkspaceState!.revision,
        expectedAcWriteRevision: current.acWriteRevision!,
      },
      overrides,
      fakeEnqueue,
    )
    if (!started.ok) throw new Error(started.reason)
    await runJob(operationId, overrides)

    const latest = await reload(fixture.projectId)
    const saved = await saveSpecDocument(
      {
        projectId: fixture.projectId,
        document: changedSpecContent(latest),
        expectedWriteRevision: latest.prdWriteRevision!,
      },
      actor.request,
    )
    if (!saved.ok) throw new Error(saved.reason)

    const rejected = await acceptBuildGeneration(
      { projectId: fixture.projectId, operationId },
      actor.request,
    )
    expect(rejected).toMatchObject({ ok: false, reason: 'stale' })
    if (rejected.ok) throw new Error('Expected acceptance rejection.')
    expect(rejected.detail).toContain('specDocumentRevision')
    expect((await reload(fixture.projectId)).taskWorkspaceState).toBeUndefined()
  })

  it('fails honestly when a canonical source changes during execution', async () => {
    const fixture = await createP10BuildProject(actor, 'source-race')
    let changed = false
    const provider = vi.fn<StructuredGenerator>(async (request) => {
      if (request.system !== BUILD_GENERATION_SYSTEM_PROMPT) {
        throw new Error('Unexpected provider prompt')
      }
      if (!changed) {
        changed = true
        const latest = await reload(fixture.projectId)
        const saved = await saveSpecDocument(
          {
            projectId: fixture.projectId,
            document: changedSpecContent(latest),
            expectedWriteRevision: latest.prdWriteRevision!,
          },
          actor.request,
        )
        if (!saved.ok) throw new Error(`Spec change failed: ${saved.reason}`)
      }
      return response(buildModel(fixture))
    })
    const overrides = {
      structuredGenerator: provider,
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const current = fixture.project
    const operationId = globalThis.crypto.randomUUID()
    const started = await startBuildGenerationForAccount(
      actor.accountId,
      {
        projectId: fixture.projectId,
        operationId,
        expectedProjectRevision: current.revision ?? 0,
        expectedSpecDocumentRevision: current.prdWorkspaceState!.document.documentRevision,
        expectedSpecMeaningfulRevision: current.prdWorkspaceState!.document.meaningfulRevision,
        expectedSpecWriteRevision: current.prdWriteRevision!,
        expectedAcRevision: current.acWorkspaceState!.revision,
        expectedAcWriteRevision: current.acWriteRevision!,
      },
      overrides,
      fakeEnqueue,
    )
    if (!started.ok) throw new Error(started.reason)
    const outcome = await runDurableAiOperationJob({ operationId }, { overrides })
    expect(outcome.status).toBe('failed')
    const status = await getAiOperationStatusOperation({ operationId }, actor.request)
    expect(status).toMatchObject({ ok: true, operation: { status: 'failed' } })
    expect((await reload(fixture.projectId)).taskWorkspaceState).toBeUndefined()
  })
})
