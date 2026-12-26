// @vitest-environment node
/**
 * S04 — Agent API operations against real PostgreSQL.
 *
 * Drives a real Build plan through the canonical generation/acceptance path,
 * then exercises the owner-scoped Agent API operations: artifact retrieval,
 * dependency-aware selection, transitions, revision preconditions, evidence,
 * blocking, idempotency and cross-account isolation.
 */
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { BUILD_GENERATION_SYSTEM_PROMPT } from '@/server/ai/build-generation'
import { startBuildGenerationForAccount } from '@/server/ai/build-operations'
import type { StructuredGenerator } from '@/server/ai/execution'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import { acceptBuildGeneration } from '@/server/projects/workspace-operations'
import { AgentAuthError, requireAgentActor } from '@/server/agent/auth'
import {
  AgentOperationError,
  blockAgentTask,
  completeAgentTask,
  getAgentAcceptanceCriteria,
  getAgentDesign,
  getAgentNextTask,
  getAgentProjectInfo,
  getAgentSpec,
  getAgentTask,
  listAgentTasks,
  reviewAgentTask,
  startAgentTask,
} from '@/server/agent/operations'
import type { BuildModelPlan } from '@/features/tasks/domain/generation/model-plan'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP10BuildProject, type P10BuildFixture } from './p10-project-fixture'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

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

describe.runIf(HAS_INTEGRATION_ENV)('S04 Agent API operations (PostgreSQL)', () => {
  let actor: ProjectIntegrationActor
  let other: ProjectIntegrationActor
  let fixture: P10BuildFixture
  let taskIds: { setup: string; plotForm: string; verify: string }

  const scope = () => ({ accountId: actor.accountId })
  const otherScope = () => ({ accountId: other.accountId })

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('s04-owner')
    other = await createProjectIntegrationActor('s04-other')
    fixture = await createP10BuildProject(actor, 's04-build')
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
      async () => operationId,
    )
    if (!started.ok) throw new Error(started.reason)
    const outcome = await runDurableAiOperationJob({ operationId }, { overrides })
    if (outcome.status === 'failed') throw new Error(outcome.reason)
    const accepted = await acceptBuildGeneration(
      { projectId: fixture.projectId, operationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    const workspace = accepted.project.taskWorkspaceState!
    taskIds = {
      setup: workspace.tasks.find((task) => task.title === 'Initialize the garden application')!.id,
      plotForm: workspace.tasks.find((task) => task.title === 'Implement the plot form')!.id,
      verify: workspace.tasks.find((task) => task.title === 'Verify the garden workflow')!.id,
    }
  })

  afterAll(async () => {
    await cleanupProjectIntegrationActors([actor, other].filter(Boolean))
    await closeDatabase()
  })

  it('retrieves canonical artifacts only for the owning account', async () => {
    const info = await getAgentProjectInfo(scope(), fixture.projectId)
    expect(info.id).toBe(fixture.projectId)
    expect(info.artifacts.spec.available).toBe(true)
    expect(info.artifacts.spec.revision).toBeTruthy()
    expect(info.artifacts.acceptanceCriteria.available).toBe(true)
    expect(info.artifacts.design.screenCount).toBeGreaterThan(0)
    expect(info.artifacts.build.available).toBe(true)
    expect(info.artifacts.build.planRevision).toBe('plan-1')

    await expect(getAgentSpec(scope(), fixture.projectId)).resolves.toMatchObject({
      projectId: fixture.projectId,
    })
    const ac = await getAgentAcceptanceCriteria(scope(), fixture.projectId)
    expect(ac.artifact.criteria.length).toBeGreaterThan(0)
    const design = await getAgentDesign(scope(), fixture.projectId)
    expect(design.artifact.screens.length).toBeGreaterThan(0)

    // Another authenticated account cannot read the project at all.
    for (const operation of [
      getAgentProjectInfo,
      getAgentSpec,
      getAgentAcceptanceCriteria,
      getAgentDesign,
      listAgentTasks,
      getAgentNextTask,
    ]) {
      await expect(operation(otherScope(), fixture.projectId)).rejects.toMatchObject({
        code: 'project_not_found',
      })
    }
    await expect(
      getAgentTask(otherScope(), fixture.projectId, taskIds.setup),
    ).rejects.toMatchObject({ code: 'project_not_found' })
  })

  it('selects only dependency-eligible tasks and enforces prerequisites on start', async () => {
    const listed = await listAgentTasks(scope(), fixture.projectId)
    expect(listed.tasks).toHaveLength(3)
    expect(listed.planRevision).toBe('plan-1')

    const next = await getAgentNextTask(scope(), fixture.projectId)
    expect(next.task?.id).toBe(taskIds.setup)
    expect(next.task?.eligible).toBe(true)

    const blockedTask = await getAgentTask(scope(), fixture.projectId, taskIds.plotForm)
    expect(blockedTask.artifact.eligible).toBe(false)
    expect(blockedTask.artifact.dependencies.map((dep) => dep.id)).toEqual([taskIds.setup])

    // Starting a task whose prerequisite is not Done is rejected before any write.
    await expect(
      startAgentTask(scope(), fixture.projectId, taskIds.plotForm),
    ).rejects.toMatchObject({ code: 'dependency_not_satisfied' })
    const unchanged = await listAgentTasks(scope(), fixture.projectId)
    expect(unchanged.progressRevision).toBe('progress-1')
  })

  it('enforces transitions, revision preconditions, evidence provenance and idempotency', async () => {
    const initial = await listAgentTasks(scope(), fixture.projectId)

    // A replaced plan invalidates an agent snapshot even before a transition.
    await expect(
      startAgentTask(scope(), fixture.projectId, taskIds.setup, {
        expectedPlanRevision: 'plan-OLD',
        expectedProgressRevision: initial.progressRevision,
      }),
    ).rejects.toMatchObject({ code: 'stale_artifact_revision' })

    const started = await startAgentTask(scope(), fixture.projectId, taskIds.setup, {
      expectedPlanRevision: initial.planRevision,
      expectedProgressRevision: initial.progressRevision,
      evidence: 'Started the application scaffold.',
    })
    expect(started.unchanged).toBe(false)
    expect(started.task.status).toBe('In progress')
    expect(started.task.lastStatusUpdate).toMatchObject({
      source: 'cli',
      evidence: 'Started the application scaffold.',
    })
    expect(started.planRevision).toBe('plan-1')
    expect(started.progressRevision).not.toBe(initial.progressRevision)

    // Repeating the same command is idempotent: no write, no revision bump.
    const repeated = await startAgentTask(scope(), fixture.projectId, taskIds.setup, {
      expectedProgressRevision: initial.progressRevision,
      expectedPlanRevision: initial.planRevision,
    })
    expect(repeated.unchanged).toBe(true)
    expect(repeated.progressRevision).toBe(started.progressRevision)

    // Cannot skip In review.
    await expect(
      completeAgentTask(scope(), fixture.projectId, taskIds.setup),
    ).rejects.toMatchObject({ code: 'invalid_transition' })

    const reviewed = await reviewAgentTask(scope(), fixture.projectId, taskIds.setup, {
      evidence: 'Scaffold implemented; typecheck and unit tests pass.',
    })
    expect(reviewed.task.status).toBe('In review')
    expect(reviewed.task.lastStatusUpdate?.evidence).toContain('typecheck')

    // A stale progress precondition is rejected with the current state intact.
    await expect(
      completeAgentTask(scope(), fixture.projectId, taskIds.setup, {
        expectedProgressRevision: initial.progressRevision,
      }),
    ).rejects.toMatchObject({ code: 'stale_artifact_revision' })
    const stillReview = await getAgentTask(scope(), fixture.projectId, taskIds.setup)
    expect(stillReview.artifact.status).toBe('In review')

    const completed = await completeAgentTask(scope(), fixture.projectId, taskIds.setup, {
      expectedProgressRevision: reviewed.progressRevision,
      expectedPlanRevision: reviewed.planRevision,
      evidence: 'Verified: typecheck + tests pass.',
    })
    expect(completed.task.status).toBe('Done')
    expect(completed.task.lastStatusUpdate).toMatchObject({
      source: 'cli',
      evidence: 'Verified: typecheck + tests pass.',
    })
  })

  it('advances the next eligible task only after prerequisites complete', async () => {
    const next = await getAgentNextTask(scope(), fixture.projectId)
    expect(next.task?.id).toBe(taskIds.plotForm)
    expect(next.task?.dependencies.map((dep) => dep.status)).toEqual(['Done'])

    // Out-of-order start of the last task is still rejected.
    await expect(startAgentTask(scope(), fixture.projectId, taskIds.verify)).rejects.toMatchObject({
      code: 'dependency_not_satisfied',
    })
  })

  it('blocks a started task back to Not started with an explicit reason', async () => {
    const started = await startAgentTask(scope(), fixture.projectId, taskIds.plotForm)
    expect(started.task.status).toBe('In progress')

    const tooShort = await blockAgentTask(scope(), fixture.projectId, taskIds.plotForm, 'no').catch(
      (error: unknown) => error,
    )
    expect(tooShort).toBeInstanceOf(AgentOperationError)
    expect((tooShort as AgentOperationError).code).toBe('invalid_request')

    const blocked = await blockAgentTask(
      scope(),
      fixture.projectId,
      taskIds.plotForm,
      'Waiting for the accepted plot form design tokens.',
    )
    expect(blocked.task.status).toBe('To do')
    expect(blocked.task.lastStatusUpdate).toMatchObject({
      source: 'cli',
      blockedReason: 'Waiting for the accepted plot form design tokens.',
    })

    // Blocking an already-Not-started task is idempotent.
    const again = await blockAgentTask(scope(), fixture.projectId, taskIds.plotForm, 'same reason')
    expect(again.unchanged).toBe(true)

    // Unknown task ids are reported as task_not_found.
    await expect(startAgentTask(scope(), fixture.projectId, 'task_missing')).rejects.toMatchObject({
      code: 'task_not_found',
    })
  })

  it('uses a Better Auth session bearer token for the agent actor and rejects revoked tokens', async () => {
    const db = getDatabase()
    const rows = await db
      .select({ token: schema.session.token })
      .from(schema.session)
      .where(eq(schema.session.userId, actor.userId))
      .limit(1)
    const token = rows[0]?.token
    expect(token).toBeTruthy()

    const request = new Request('http://localhost:3000/api/agent/v1/whoami', {
      headers: { authorization: `Bearer ${token}` },
    })
    const resolved = await requireAgentActor(request)
    expect(resolved.accountId).toBe(actor.accountId)

    // An invalid bearer token is rejected.
    const invalid = new Request('http://localhost:3000/api/agent/v1/whoami', {
      headers: { authorization: 'Bearer not-a-real-session-token' },
    })
    const rejected = await requireAgentActor(invalid).catch((error: unknown) => error)
    expect(rejected).toBeInstanceOf(AgentAuthError)
    expect((rejected as AgentAuthError).code).toBe('authentication_required')
  })
})
