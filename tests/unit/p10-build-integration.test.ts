import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { closeDatabase, getDatabase } from '@/db'
import { executionOperations, projects } from '@/db/schema'
import { BUILD_GENERATION_SYSTEM_PROMPT } from '@/server/ai/build-generation'
import {
  recoverBuildGenerationOperation,
  startBuildGenerationForAccount,
} from '@/server/ai/build-operations'
import type { StructuredGenerator } from '@/server/ai/execution'
import {
  cancelAiOperationOperation,
  getAiOperationStatusOperation,
} from '@/server/ai/operation-control'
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
import type { ProjectRecord } from '@/schemas/project'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP10BuildProject, p10FeatureTasks } from './p10-project-fixture'
import { normalizeTaskWorkspace } from '@/features/tasks/domain/task-commands'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

function response(output: unknown) {
  return {
    output,
    usage: { inputTokens: 120, outputTokens: 90, totalTokens: 210 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

const EXTRA_FEATURES = [
  { id: 'feat_harvest', title: 'Log harvests' },
  { id: 'feat_report', title: 'Season report' },
]

const PromptDataSchema = z.object({
  project: z.object({
    project: z.object({ platform: z.string() }),
    techStack: z.unknown(),
    spec: z.string(),
  }),
  feature: z.object({
    feature: z.object({ id: z.string() }),
    spec: z.string(),
    criteria: z.array(z.object({ id: z.string(), title: z.string() })),
    designScreens: z.array(
      z.object({ id: z.string(), name: z.string(), purpose: z.string().optional() }),
    ),
  }),
})

/** The project and feature material one Build request contains. */
function promptData(prompt: string) {
  const block = (tag: string): unknown =>
    JSON.parse(new RegExp(`<${tag}>\\s*([\\s\\S]*?)\\s*</${tag}>`).exec(prompt)?.[1] ?? 'null')
  return PromptDataSchema.parse({
    project: block('project_data'),
    feature: block('feature_data'),
  })
}

/** The feature one Build request plans tasks for. */
function requestedFeature(prompt: string): string {
  return promptData(prompt).feature.feature.id
}

/** Replaces the confirmed Scope the way a new revision of it would be stored. */
async function reviseScope(project: ProjectRecord): Promise<void> {
  const canvas = project.featureCanvasState!
  const nodes = canvas.nodes.map((node) =>
    node.id === 'feat_harvest' ? { ...node, title: 'Track harvest yields' } : node,
  )
  await getDatabase()
    .update(projects)
    .set({
      featureCanvasState: {
        ...canvas,
        nodes,
        hierarchyRevision: `${canvas.hierarchyRevision}_next`,
      },
    })
    .where(eq(projects.id, project.id))
}

function singleTask(featureId: string, parentId = `${featureId}_view`) {
  return {
    tasks: [
      {
        key: 'screen',
        parentId,
        title: `Build ${featureId}`,
        objective: `Deliver ${featureId} in the garden workspace.`,
        implementationScope: ['Render the saved records.'],
        verificationRequirements: ['Verify the saved records are listed.'],
        requirementIds: [],
        criterionIds: [],
        designScreenIds: [],
        dependsOn: [],
      },
    ],
  }
}

function buildRequest(project: ProjectRecord) {
  return {
    projectId: project.id,
    operationId: globalThis.crypto.randomUUID(),
    expectedProjectRevision: project.revision ?? 0,
    expectedSpecDocumentRevision: project.prdWorkspaceState!.document.documentRevision,
    expectedSpecMeaningfulRevision: project.prdWorkspaceState!.document.meaningfulRevision,
    expectedSpecWriteRevision: project.prdWriteRevision!,
    expectedAcRevision: project.acWorkspaceState!.revision,
    expectedAcWriteRevision: project.acWriteRevision!,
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
        return response(p10FeatureTasks(fixture))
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
    expect(workspace.phases?.map((phase) => phase.title)).toEqual(['Plot management'])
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
    // Opening the saved plan again keeps the view the user left it in.
    const reopened = normalizeTaskWorkspace(
      layout.project.taskWorkspaceState!,
      projectId,
      new Date().toISOString(),
    )
    expect(reopened.viewport).toEqual({ x: 10, y: -10, zoom: 1.1 })
    expect(reopened.viewportInitialized).toBe(true)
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

  it('publishes each feature as soon as its tasks are valid, in any order', async () => {
    const fixture = await createP10BuildProject(actor, 'build-progress', EXTRA_FEATURES)
    const { projectId } = fixture
    const gate = deferred()
    const prompts = new Map<string, string>()
    const overrides = {
      structuredGenerator: async (request: Parameters<StructuredGenerator>[0]) => {
        const featureId = requestedFeature(request.prompt)
        prompts.set(featureId, request.prompt)
        if (featureId !== fixture.featureId) return response(singleTask(featureId))
        await gate.promise
        return response(p10FeatureTasks(fixture))
      },
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const request = buildRequest(fixture.project)
    const { operationId } = request
    expect(
      await startBuildGenerationForAccount(actor.accountId, request, overrides, fakeEnqueue),
    ).toEqual({ ok: true, operationId })
    const job = runDurableAiOperationJob({ operationId }, { overrides })

    const running = await vi.waitFor(
      async () => {
        const row = await getOperationById(operationId)
        const draft = OperationProgressSchema.parse(row?.progress).build
        expect(draft?.tasks).toHaveLength(2)
        return { row, draft }
      },
      { interval: 50, timeout: 10_000 },
    )
    expect(running.row?.status).toBe('running')
    expect(running.draft?.units.map((unit) => [unit.featureId, unit.status])).toEqual([
      ['feat_plant', 'generating'],
      ['feat_harvest', 'ready'],
      ['feat_report', 'ready'],
    ])
    // Every feature is planned from the project's own material and its own part of it.
    const planting = promptData(prompts.get('feat_plant') ?? '')
    const harvest = promptData(prompts.get('feat_harvest') ?? '')
    expect(harvest.project.project.platform).toBe('web')
    expect(JSON.stringify(harvest.project.techStack)).toContain('React')
    expect(harvest.project.spec).toContain('Garden Plot Manager helps gardeners')
    expect(harvest.project.spec).not.toContain('Record a planting with a plot')
    expect(planting.feature.spec).toContain('Record a planting with a plot and quantity.')
    expect(harvest.feature.spec).not.toContain('Record a planting with a plot')
    expect(harvest.feature.criteria.map((criterion) => criterion.title)).toEqual([
      'Log harvests works',
    ])
    expect(planting.feature.designScreens).toEqual([
      {
        id: fixture.screenId,
        name: 'Garden dashboard',
        purpose: 'See plots, plantings and harvests at a glance.',
      },
    ])
    // A draft never initializes the canonical Build plan.
    expect((await reload(projectId)).taskWorkspaceState ?? null).toBeNull()

    gate.resolve()
    expect((await job).status).toBe('completed')
    const finished = await getOperationById(operationId)
    expect(finished?.status).toBe('succeeded')
    expect(finished?.progress).toBeNull()

    const accepted = await acceptBuildGeneration({ projectId, operationId }, actor.request)
    if (!accepted.ok) throw new Error(accepted.reason)
    const tasks = accepted.project.taskWorkspaceState?.tasks ?? []
    // Tasks that were already visible keep their identity and number, although a
    // feature that comes before them in the hierarchy finished later.
    for (const visible of running.draft?.tasks ?? []) {
      expect(tasks.find((task) => task.id === visible.id)?.displayId).toBe(visible.displayId)
    }
    expect(tasks.map((task) => [task.featureIds, task.subfeatureIds])).toEqual([
      [['feat_plant'], ['sub_validate']],
      [['feat_plant'], ['sub_validate']],
      [['feat_plant'], ['sub_validate']],
      [['feat_harvest'], ['feat_harvest_view']],
      [['feat_report'], ['feat_report_view']],
    ])
  }, 300_000)

  it('asks once more when a feature leaves its acceptance criteria without a task', async () => {
    const fixture = await createP10BuildProject(actor, 'criterion-links', EXTRA_FEATURES)
    const { projectId } = fixture
    const calls = new Map<string, number>()
    let harvestCriterionIds: string[] = []
    const overrides = {
      structuredGenerator: async (request: Parameters<StructuredGenerator>[0]) => {
        const { feature, criteria } = promptData(request.prompt).feature
        const call = (calls.get(feature.id) ?? 0) + 1
        calls.set(feature.id, call)
        if (feature.id === fixture.featureId) return response(p10FeatureTasks(fixture))
        const plan = singleTask(feature.id)
        // Harvest links its criterion when asked again; the report never does.
        if (feature.id !== 'feat_harvest' || call === 1) return response(plan)
        harvestCriterionIds = criteria.map((criterion) => criterion.id)
        return response({
          tasks: plan.tasks.map((task) => ({ ...task, criterionIds: harvestCriterionIds })),
        })
      },
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const request = buildRequest(fixture.project)
    const { operationId } = request
    await startBuildGenerationForAccount(actor.accountId, request, overrides, fakeEnqueue)
    await runJob(operationId, overrides)
    const accepted = await acceptBuildGeneration({ projectId, operationId }, actor.request)
    if (!accepted.ok) throw new Error(accepted.reason)

    const linksOf = (featureId: string) =>
      (accepted.project.taskWorkspaceState?.tasks ?? [])
        .filter((task) => task.featureIds.includes(featureId))
        .flatMap((task) => task.sourceCriterionIds)
    expect(harvestCriterionIds).toHaveLength(1)
    expect(linksOf('feat_harvest')).toEqual(harvestCriterionIds)
    // A plan that still links nothing is kept, after one repeated request only.
    expect(linksOf('feat_report')).toEqual([])
    expect(calls.get('feat_report')).toBe(2)
    expect(calls.get(fixture.featureId)).toBe(1)
  }, 300_000)

  it('keeps finished features when one fails and retries only that feature', async () => {
    const fixture = await createP10BuildProject(actor, 'feature-retry', EXTRA_FEATURES)
    const { projectId } = fixture
    let failing = true
    const requested: string[] = []
    const overrides = {
      structuredGenerator: async (request: Parameters<StructuredGenerator>[0]) => {
        const featureId = requestedFeature(request.prompt)
        requested.push(featureId)
        if (featureId === fixture.featureId) return response(p10FeatureTasks(fixture))
        // A real node of another branch is still not a parent of this feature.
        return response(
          failing && featureId === 'feat_harvest'
            ? singleTask(featureId, 'feat_report_view')
            : singleTask(featureId),
        )
      },
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const request = buildRequest(fixture.project)
    const start = (
      accountId: string,
      operationId: string,
      retry?: { operationId: string; featureIds: string[] },
    ) =>
      startBuildGenerationForAccount(
        accountId,
        { ...request, operationId, ...(retry ? { retry } : {}) },
        overrides,
        fakeEnqueue,
      )

    const firstId = request.operationId
    await start(actor.accountId, firstId)
    expect((await runDurableAiOperationJob({ operationId: firstId }, { overrides })).status).toBe(
      'failed',
    )
    const draft = OperationProgressSchema.parse((await getOperationById(firstId))?.progress).build
    expect(draft?.units.map((unit) => [unit.featureId, unit.status, unit.failure])).toEqual([
      ['feat_plant', 'ready', undefined],
      ['feat_harvest', 'failed', 'invalid-output'],
      ['feat_report', 'ready', undefined],
    ])
    expect(draft?.tasks).toHaveLength(4)
    expect(
      await acceptBuildGeneration({ projectId, operationId: firstId }, actor.request),
    ).toMatchObject({ ok: false })
    // This is what a reloaded page finds.
    expect(await recoverBuildGenerationOperation({ projectId }, actor.request)).toMatchObject({
      ok: true,
      operationId: null,
      partialOperationId: firstId,
    })

    const retry = { operationId: firstId, featureIds: ['feat_harvest'] }
    expect(
      await start(actor.accountId, globalThis.crypto.randomUUID(), {
        operationId: firstId,
        featureIds: ['feat_plant'],
      }),
    ).toMatchObject({ ok: false })
    expect(await start(other.accountId, globalThis.crypto.randomUUID(), retry)).toMatchObject({
      ok: false,
    })

    failing = false
    requested.length = 0
    const retryId = globalThis.crypto.randomUUID()
    expect(await start(actor.accountId, retryId, retry)).toEqual({ ok: true, operationId: retryId })
    // A second request while the retry is active joins it.
    expect(await start(actor.accountId, globalThis.crypto.randomUUID(), retry)).toEqual({
      ok: true,
      operationId: retryId,
    })
    await runJob(retryId, overrides)
    // Only the failed feature is planned: once, and once more for the criterion it left unlinked.
    expect(requested).toEqual(['feat_harvest', 'feat_harvest'])

    const accepted = await acceptBuildGeneration({ projectId, operationId: retryId }, actor.request)
    if (!accepted.ok) throw new Error(accepted.reason)
    const workspace = accepted.project.taskWorkspaceState!
    expect(workspace.tasks.map((task) => task.featureIds[0])).toEqual([
      'feat_plant',
      'feat_plant',
      'feat_plant',
      'feat_harvest',
      'feat_report',
    ])
    expect(
      workspace.tasks.filter((task) => draft?.tasks.some((kept) => kept.id === task.id)),
    ).toHaveLength(4)

    // Completing a task ahead of its prerequisites needs an acknowledgement.
    const done = {
      kind: 'set-status' as const,
      projectId,
      taskId: workspace.tasks[1]!.id,
      status: 'Done' as const,
      expectedProgressWriteRevision: workspace.progressWriteRevision!,
    }
    expect(await mutateBuildProgress(done, actor.request)).toMatchObject({ ok: false })
    expect(
      await mutateBuildProgress({ ...done, acknowledgeWarning: true }, actor.request),
    ).toMatchObject({ ok: true })
    expect((await reload(projectId)).taskWorkspaceState?.tasks[1]?.status).toBe('Done')
  }, 300_000)

  it('keeps finished features when the user cancels and never initializes a plan', async () => {
    const fixture = await createP10BuildProject(actor, 'feature-cancel', EXTRA_FEATURES)
    const { projectId } = fixture
    const gate = deferred()
    const requested: string[] = []
    const overrides = {
      structuredGenerator: async (request: Parameters<StructuredGenerator>[0]) => {
        const featureId = requestedFeature(request.prompt)
        requested.push(featureId)
        if (featureId === fixture.featureId) return response(p10FeatureTasks(fixture))
        await gate.promise
        return response(singleTask(featureId))
      },
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const request = buildRequest(fixture.project)
    const { operationId } = request
    await startBuildGenerationForAccount(actor.accountId, request, overrides, fakeEnqueue)
    const job = runDurableAiOperationJob({ operationId }, { overrides })
    await vi.waitFor(
      async () => {
        const row = await getOperationById(operationId)
        expect(OperationProgressSchema.parse(row?.progress).build?.tasks).toHaveLength(3)
      },
      { interval: 50, timeout: 10_000 },
    )
    expect(await cancelAiOperationOperation({ operationId }, actor.request)).toMatchObject({
      ok: true,
    })
    gate.resolve()
    expect((await job).status).toBe('failed')

    const row = await getOperationById(operationId)
    expect(row?.status).toBe('cancelled')
    // Results that arrive after the cancellation are not added.
    expect(OperationProgressSchema.parse(row?.progress).build?.tasks).toHaveLength(3)
    expect(requested).toHaveLength(3)
    expect((await reload(projectId)).taskWorkspaceState).toBeUndefined()
  }, 300_000)

  it('never attaches tasks of one Scope revision to another', async () => {
    const running = await createP10BuildProject(actor, 'scope-race', EXTRA_FEATURES)
    let revised = false
    const overrides = {
      structuredGenerator: async (request: Parameters<StructuredGenerator>[0]) => {
        const featureId = requestedFeature(request.prompt)
        if (featureId === 'feat_harvest' && !revised) {
          revised = true
          await reviseScope(running.project)
        }
        return response(
          featureId === running.featureId ? p10FeatureTasks(running) : singleTask(featureId),
        )
      },
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const request = buildRequest(running.project)
    await startBuildGenerationForAccount(actor.accountId, request, overrides, fakeEnqueue)
    await runJob(request.operationId, overrides)
    expect(revised).toBe(true)
    const rejected = await acceptBuildGeneration(
      { projectId: running.projectId, operationId: request.operationId },
      actor.request,
    )
    expect(rejected).toMatchObject({ ok: false, reason: 'stale' })
    expect((await reload(running.projectId)).taskWorkspaceState).toBeUndefined()

    // A draft is not continued against a Scope that replaced its own.
    const interrupted = await createP10BuildProject(actor, 'scope-draft', EXTRA_FEATURES)
    const failing = {
      ...overrides,
      structuredGenerator: async (prompt: Parameters<StructuredGenerator>[0]) => {
        const featureId = requestedFeature(prompt.prompt)
        return response(featureId === 'feat_harvest' ? { tasks: [] } : singleTask(featureId))
      },
    }
    const first = buildRequest(interrupted.project)
    await startBuildGenerationForAccount(actor.accountId, first, failing, fakeEnqueue)
    await runDurableAiOperationJob({ operationId: first.operationId }, { overrides: failing })
    const recover = () =>
      recoverBuildGenerationOperation({ projectId: interrupted.projectId }, actor.request)
    expect(await recover()).toMatchObject({ partialOperationId: first.operationId })
    await reviseScope(interrupted.project)
    expect(await recover()).not.toHaveProperty('partialOperationId', first.operationId)
    expect(
      await startBuildGenerationForAccount(
        actor.accountId,
        {
          ...first,
          operationId: globalThis.crypto.randomUUID(),
          retry: { operationId: first.operationId, featureIds: ['feat_harvest'] },
        },
        failing,
        fakeEnqueue,
      ),
    ).toMatchObject({ ok: false })
  }, 300_000)

  it('never accepts a plan with a task outside the confirmed Scope', async () => {
    const fixture = await createP10BuildProject(actor, 'misplaced-task')
    const { projectId } = fixture
    const overrides = {
      structuredGenerator: async () => response(p10FeatureTasks(fixture)),
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const request = buildRequest(fixture.project)
    const { operationId } = request
    await startBuildGenerationForAccount(actor.accountId, request, overrides, fakeEnqueue)
    await runJob(operationId, overrides)

    const stored = JSON.stringify((await getOperationById(operationId))?.result)
    expect(stored).toContain('sub_validate')
    await getDatabase()
      .update(executionOperations)
      .set({ result: JSON.parse(stored.replaceAll('sub_validate', 'sub_invented')) })
      .where(eq(executionOperations.id, operationId))

    expect(await acceptBuildGeneration({ projectId, operationId }, actor.request)).toMatchObject({
      ok: false,
      reason: 'invalid',
    })
    expect((await reload(projectId)).taskWorkspaceState).toBeUndefined()
  }, 300_000)

  it('rejects acceptance after the Spec changes and never initializes an artifact', async () => {
    const fixture = await createP10BuildProject(actor, 'stale-accept')
    const provider = vi.fn<StructuredGenerator>(async (request) => {
      if (request.system === BUILD_GENERATION_SYSTEM_PROMPT) {
        return response(p10FeatureTasks(fixture))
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

  it('never applies a plan whose canonical source changed during execution', async () => {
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
      return response(p10FeatureTasks(fixture))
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
    expect(
      await acceptBuildGeneration({ projectId: fixture.projectId, operationId }, actor.request),
    ).toMatchObject({ ok: false, reason: 'stale' })
    expect((await reload(fixture.projectId)).taskWorkspaceState).toBeUndefined()
  })
})
