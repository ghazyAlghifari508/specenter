// @vitest-environment node
/** Real PostgreSQL integration coverage for P06 Tech Stack AI operations. */
import { eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  archiveProject,
  completeDiscovery,
  createDraftProject,
  deleteProject,
  getProject,
} from '@/server/project-lifecycle'
import { CATALOG_BY_ID } from '@/features/tech-stack/content/technology-catalog'
import {
  detectRecommendationTemplate,
  getTemplateCategoryIds,
} from '@/features/tech-stack/content/recommendation-fixtures'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { StructuredGenerator } from '@/server/ai/execution'
import {
  executeRecommendTechStackForAccount,
  executeRetryTechStackCategoryForAccount,
} from '@/server/ai/tech-stack-operations'
import {
  getOperationById,
  listAttemptsForOperation,
  listUsageRecordsForOperation,
} from '@/server/ai/operations-store'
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
  if (!technology) {
    throw new Error(`Missing catalog fixture for ${categoryId}`)
  }
  return technology.id
}

function modelOutputFor(confirmed: ConfirmedDiscoveryContext) {
  const templateKey = detectRecommendationTemplate(confirmed)
  const categories = getTemplateCategoryIds(templateKey)
  return {
    templateKey,
    categories,
    output: {
      selections: categories.map((categoryId) => ({
        categoryId,
        technologyId: catalogTechnologyFor(categoryId),
        rationale: `Grounded rationale for ${categoryId}.`,
      })),
      summary: 'Focused stack grounded in the confirmed project requirements.',
    },
  }
}

function structuredResponse(output: unknown) {
  return {
    output,
    usage: { inputTokens: 12, outputTokens: 8, totalTokens: 20 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

function operationIdFrom(outcome: { ok: boolean; operationId?: string }): string {
  if (!outcome.operationId) throw new Error('Expected operationId on operation outcome')
  return outcome.operationId
}

function overridesWith(
  generator: StructuredGenerator,
  limits: Partial<{
    timeoutMs: number
    maxOutputTokens: number
    maxAttempts: number
    backoffBaseMs: number
  }> = {},
) {
  return {
    structuredGenerator: generator,
    limits: {
      timeoutMs: 2_000,
      maxOutputTokens: 500,
      maxAttempts: 1,
      backoffBaseMs: 0,
      ...limits,
    },
  }
}

describe.runIf(HAS_INTEGRATION_ENV)('P06 Tech Stack AI operations (PostgreSQL)', () => {
  const actors: ProjectIntegrationActor[] = []
  let owner: ProjectIntegrationActor
  let other: ProjectIntegrationActor

  beforeAll(async () => {
    owner = await createProjectIntegrationActor('ai-ts-a')
    other = await createProjectIntegrationActor('ai-ts-b')
    actors.push(owner, other)
  })

  afterAll(async () => {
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

  async function seedConfirmedProject(
    actor: ProjectIntegrationActor,
    label: string,
    ideaText = 'Personal finance web application for daily expenses and monthly budgets.',
  ) {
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

  it('persists a validated recommendation, attempt usage, and does not bypass P05 draft persistence', async () => {
    const { project, confirmed } = await seedConfirmedProject(owner, 'valid')
    const model = modelOutputFor(confirmed)
    const generator = vi.fn<StructuredGenerator>(async () => structuredResponse(model.output))

    const outcome = await executeRecommendTechStackForAccount(
      owner.accountId,
      {
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery: confirmed,
      },
      overridesWith(generator),
    )

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.result.templateKey).toBe(model.templateKey)
    expect(outcome.result.mode).toBe('complete')
    expect(outcome.result.items.map((item) => item.categoryId)).toEqual(model.categories)
    expect(generator).toHaveBeenCalledTimes(1)

    const storedOperation = await getOperationById(outcome.operationId)
    expect(storedOperation).toMatchObject({
      status: 'succeeded',
      operationType: 'tech-stack.recommend-stack',
      executionMode: 'interactive',
      errorCode: null,
    })
    expect(storedOperation?.result).toEqual({
      operationType: 'tech-stack.recommend-stack',
      result: outcome.result,
    })
    const attempts = await listAttemptsForOperation(outcome.operationId)
    expect(attempts).toHaveLength(1)
    expect(attempts[0]).toMatchObject({
      attemptNumber: 1,
      status: 'succeeded',
      inputTokens: 12,
      outputTokens: 8,
      totalTokens: 20,
      usageStatus: 'reported',
    })
    const usage = await listUsageRecordsForOperation(outcome.operationId)
    expect(usage).toHaveLength(1)
    expect(usage[0]).toMatchObject({
      outcome: 'succeeded',
      inputTokens: 12,
      outputTokens: 8,
      totalTokens: 20,
      isEstimated: false,
    })

    const projectAfter = await getProject({ projectId: project.id }, owner.request)
    expect(projectAfter.ok).toBe(true)
    if (projectAfter.ok) {
      expect(projectAfter.project.techStackDraft ?? null).toBeNull()
    }
  })

  it('rejects invalid catalog output atomically and still records the failed attempt usage', async () => {
    const { project, confirmed } = await seedConfirmedProject(owner, 'invalid-tech')
    const model = modelOutputFor(confirmed)
    const invalidOutput = {
      ...model.output,
      selections: model.output.selections.map((selection, index) =>
        index === 0 ? { ...selection, technologyId: 'invented-framework' } : selection,
      ),
    }
    const generator = vi.fn<StructuredGenerator>(async () => structuredResponse(invalidOutput))

    const outcome = await executeRecommendTechStackForAccount(
      owner.accountId,
      { projectId: project.id, projectName: project.name, confirmedDiscovery: confirmed },
      overridesWith(generator),
    )

    expect(outcome).toMatchObject({ ok: false, reason: 'invalid-output' })
    expect(generator).toHaveBeenCalledTimes(1)
    if (outcome.ok) return
    const operationId = operationIdFrom(outcome)
    const stored = await getOperationById(operationId)
    expect(stored).toMatchObject({
      status: 'failed',
      errorCode: 'invalid-output',
      result: null,
    })
    const attempts = await listAttemptsForOperation(operationId)
    expect(attempts).toHaveLength(1)
    expect(attempts[0]).toMatchObject({ status: 'invalid_output', usageStatus: 'reported' })
    expect(await listUsageRecordsForOperation(operationId)).toHaveLength(1)
  })

  it('rejects stale Discovery and stale Stack/project context discovered during generation', async () => {
    const discoveryCase = await seedConfirmedProject(owner, 'stale-discovery')
    const discoveryModel = modelOutputFor(discoveryCase.confirmed)
    const discoveryGenerator = vi.fn<StructuredGenerator>(async () => {
      await getDatabase()
        .update(schema.projects)
        .set({
          confirmedDiscovery: {
            ...discoveryCase.confirmed,
            ideaText: `${discoveryCase.confirmed.ideaText} with newer confirmed scope.`,
          },
          discoveryWriteRevision: sql`${schema.projects.discoveryWriteRevision} + 1`,
        })
        .where(eq(schema.projects.id, discoveryCase.project.id))
      return structuredResponse(discoveryModel.output)
    })

    const discoveryOutcome = await executeRecommendTechStackForAccount(
      owner.accountId,
      {
        projectId: discoveryCase.project.id,
        projectName: discoveryCase.project.name,
        confirmedDiscovery: discoveryCase.confirmed,
      },
      overridesWith(discoveryGenerator),
    )
    expect(discoveryOutcome).toMatchObject({ ok: false, reason: 'stale' })
    if (!discoveryOutcome.ok) {
      expect((await getOperationById(operationIdFrom(discoveryOutcome)))?.errorCode).toBe('stale')
    }

    const stackCase = await seedConfirmedProject(owner, 'stale-stack')
    const stackModel = modelOutputFor(stackCase.confirmed)
    const stackGenerator = vi.fn<StructuredGenerator>(async () => {
      await getDatabase()
        .update(schema.projects)
        .set({ techStackWriteRevision: sql`${schema.projects.techStackWriteRevision} + 1` })
        .where(eq(schema.projects.id, stackCase.project.id))
      return structuredResponse(stackModel.output)
    })

    const stackOutcome = await executeRecommendTechStackForAccount(
      owner.accountId,
      {
        projectId: stackCase.project.id,
        projectName: stackCase.project.name,
        confirmedDiscovery: stackCase.confirmed,
      },
      overridesWith(stackGenerator),
    )
    expect(stackOutcome).toMatchObject({ ok: false, reason: 'stale' })

    const canonicalStaleGenerator = vi.fn<StructuredGenerator>()
    const staleInputOutcome = await executeRecommendTechStackForAccount(
      owner.accountId,
      {
        projectId: stackCase.project.id,
        confirmedDiscovery: {
          ...stackCase.confirmed,
          ideaText: 'A different idea text that does not match canonical context.',
        },
      },
      overridesWith(canonicalStaleGenerator),
    )
    expect(staleInputOutcome).toMatchObject({ ok: false, reason: 'stale' })
    expect(canonicalStaleGenerator).not.toHaveBeenCalled()
  })

  it('enforces account ownership, archived, workspace-locked, and deleted project rules', async () => {
    const { project, confirmed } = await seedConfirmedProject(owner, 'ownership')
    const generator = vi.fn<StructuredGenerator>()
    const input = {
      projectId: project.id,
      projectName: project.name,
      confirmedDiscovery: confirmed,
    }

    const foreign = await executeRecommendTechStackForAccount(
      other.accountId,
      input,
      overridesWith(generator),
    )
    expect(foreign).toMatchObject({ ok: false, reason: 'not-found' })
    expect(generator).not.toHaveBeenCalled()

    const archived = await archiveProject(
      { projectId: project.id, expectedRevision: project.revision ?? 0 },
      owner.request,
    )
    expect(archived.ok).toBe(true)
    const archivedOutcome = await executeRecommendTechStackForAccount(
      owner.accountId,
      input,
      overridesWith(generator),
    )
    expect(archivedOutcome).toMatchObject({ ok: false, reason: 'archived' })

    const workspaceCase = await seedConfirmedProject(owner, 'workspace-locked')
    await getDatabase()
      .update(schema.projects)
      .set({ planningStage: 'workspace' })
      .where(eq(schema.projects.id, workspaceCase.project.id))
    const workspaceOutcome = await executeRecommendTechStackForAccount(
      owner.accountId,
      {
        projectId: workspaceCase.project.id,
        projectName: workspaceCase.project.name,
        confirmedDiscovery: workspaceCase.confirmed,
      },
      overridesWith(generator),
    )
    expect(workspaceOutcome).toMatchObject({ ok: false, reason: 'planning-locked' })

    const deletedCase = await seedConfirmedProject(owner, 'deleted')
    const deleted = await deleteProject(
      { projectId: deletedCase.project.id, expectedRevision: deletedCase.project.revision ?? 0 },
      owner.request,
    )
    expect(deleted.ok).toBe(true)
    const deletedOutcome = await executeRecommendTechStackForAccount(
      owner.accountId,
      {
        projectId: deletedCase.project.id,
        projectName: deletedCase.project.name,
        confirmedDiscovery: deletedCase.confirmed,
      },
      overridesWith(generator),
    )
    expect(deletedOutcome).toMatchObject({ ok: false, reason: 'not-found' })
    expect(generator).not.toHaveBeenCalled()
  })

  it('retries only the requested stack category with catalog validation and manual fallback', async () => {
    const { project, confirmed } = await seedConfirmedProject(owner, 'retry-category')
    const successGenerator = vi.fn<StructuredGenerator>(async () =>
      structuredResponse({
        categoryId: 'database',
        technologyId: 'postgresql',
        rationale: 'Relational integrity for expense and budget records.',
      }),
    )
    const success = await executeRetryTechStackCategoryForAccount(
      owner.accountId,
      {
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery: confirmed,
        categoryId: 'database',
      },
      overridesWith(successGenerator),
    )
    expect(success).toMatchObject({
      ok: true,
      result: {
        categoryId: 'database',
        technologyId: 'postgresql',
        recommendationStatus: 'recommended',
      },
    })
    expect(successGenerator).toHaveBeenCalledTimes(1)

    const manualGenerator = vi.fn<StructuredGenerator>(async () =>
      structuredResponse({
        categoryId: 'database',
        technologyId: null,
        rationale: 'No catalog database fits the confirmed constraint.',
      }),
    )
    const manual = await executeRetryTechStackCategoryForAccount(
      owner.accountId,
      {
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery: confirmed,
        categoryId: 'database',
      },
      overridesWith(manualGenerator),
    )
    expect(manual).toMatchObject({
      ok: true,
      result: { categoryId: 'database', technologyId: null, recommendationStatus: 'manual' },
    })

    const wrongCategoryGenerator = vi.fn<StructuredGenerator>(async () =>
      structuredResponse({
        categoryId: 'database',
        technologyId: 'react',
        rationale: 'Wrong category technology.',
      }),
    )
    const wrongCategory = await executeRetryTechStackCategoryForAccount(
      owner.accountId,
      {
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery: confirmed,
        categoryId: 'database',
      },
      overridesWith(wrongCategoryGenerator),
    )
    expect(wrongCategory).toMatchObject({ ok: false, reason: 'invalid-output' })

    const unusedGenerator = vi.fn<StructuredGenerator>()
    const unknownCategory = await executeRetryTechStackCategoryForAccount(
      owner.accountId,
      {
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery: confirmed,
        categoryId: 'unknown-category',
      },
      overridesWith(unusedGenerator),
    )
    expect(unknownCategory).toMatchObject({ ok: false, reason: 'invalid' })
    expect(unusedGenerator).not.toHaveBeenCalled()

    const staleInput = await executeRetryTechStackCategoryForAccount(
      owner.accountId,
      {
        projectId: project.id,
        confirmedDiscovery: { ...confirmed, ideaText: 'Changed discovery text.' },
        categoryId: 'database',
      },
      overridesWith(unusedGenerator),
    )
    expect(staleInput).toMatchObject({ ok: false, reason: 'stale' })
    expect(unusedGenerator).not.toHaveBeenCalled()
  })
})
