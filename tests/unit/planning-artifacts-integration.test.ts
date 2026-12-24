// @vitest-environment node
/**
 * Real PostgreSQL integration tests for P05 Discovery and Tech Stack
 * persistence, authorization, concurrency, atomicity, and compatibility.
 *
 * All Better Auth users/accounts/projects are isolated test-owned fixtures and
 * cleaned up after the suite. Existing user data is never read or modified.
 */
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildManualOnlyDraft,
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import {
  archiveProject,
  completeDiscovery,
  completeTechStackAndGenerateFeatures,
  createDraftProject,
  deleteProject,
  getProject,
  listProjects,
  renameProject,
  restoreProject,
  saveDiscoveryDraft,
  saveTechStackDraft,
  transitionProjectWorkspace,
} from '@/server/project-lifecycle'
import {
  buildConfirmedDiscoveryContext,
  createEmptyAnswer,
  type DiscoveryDraft,
} from '@/schemas/discovery'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  type FeatureGenerationHandoff,
  type ProjectTechStackDraft,
} from '@/schemas/tech-stack'
import { mutatePlanningArtifact } from '@/server/projects/planning-artifacts'
import { startFeatureGenerationForAccount } from '@/server/ai/durable-operations'
import { getOperationById } from '@/server/ai/operations-store'
import { mockTechStackService } from '@/services/mock/tech-stack'
import {
  cleanupProjectIntegrationActors,
  storeSuccessfulFeatureOperation,
  createProjectIntegrationActor,
  makeCompletableIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

const HAS_INTEGRATION_ENV = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

function expectOk<T extends { ok: boolean }>(
  result: T,
): asserts result is Extract<T, { ok: true }> {
  if (!result.ok) {
    throw new Error(`Expected ok result, received ${JSON.stringify(result)}`)
  }
}

function expectFailure(result: { ok: boolean; reason?: string }, reason: string): void {
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.reason).toBe(reason)
  }
}

describe.runIf(HAS_INTEGRATION_ENV)('P05 planning persistence (PostgreSQL)', () => {
  let actorA: ProjectIntegrationActor
  let actorB: ProjectIntegrationActor
  const actors: ProjectIntegrationActor[] = []

  beforeAll(async () => {
    actorA = await createProjectIntegrationActor('p05a')
    actorB = await createProjectIntegrationActor('p05b')
    actors.push(actorA, actorB)
  })

  afterAll(async () => {
    await cleanupProjectIntegrationActors(actors)
    await closeDatabase()
  })

  async function createPlanningProject(
    actor: ProjectIntegrationActor,
    label: string,
    draft = makeCompletableIntegrationDiscoveryDraft({
      ideaText: `A focused planning idea for ${label}`,
      inferredName: `${label} Project`,
      analysisSummary: `Planning summary for ${label}.`,
    }),
  ) {
    const projectId = makeIntegrationProjectId(label)
    const created = await createDraftProject(
      {
        projectId,
        name: `${label} Project`,
        description: draft.ideaText,
        discoveryDraft: draft,
      },
      actor.request,
    )
    expectOk(created)
    return created.project
  }

  async function completeProjectDiscovery(
    actor: ProjectIntegrationActor,
    project: Awaited<ReturnType<typeof createPlanningProject>>,
    draft = makeCompletableIntegrationDiscoveryDraft({
      ideaText: project.description,
      inferredName: project.name,
      analysisSummary: 'Planning summary.',
    }),
  ) {
    const result = await completeDiscovery(
      {
        projectId: project.id,
        draft,
        expectedRevision: project.revision ?? 0,
        expectedWriteRevision: project.discoveryWriteRevision ?? 0,
      },
      actor.request,
    )
    expectOk(result)
    return result.project
  }

  function makeRecommendedStackDraft(
    confirmed: NonNullable<
      Awaited<ReturnType<typeof completeProjectDiscovery>>['confirmedDiscovery']
    >,
    projectId: string,
    projectName: string,
  ): ProjectTechStackDraft {
    const baseline = buildRecommendedBaseline({
      projectName,
      confirmedDiscovery: confirmed,
      mode: 'complete',
    })
    const draft = createDraftFromBaseline({ projectId, baseline })
    return { ...draft, compatibility: evaluateStackCompatibility(draft) }
  }

  async function generateHandoff(
    confirmed: NonNullable<
      Awaited<ReturnType<typeof completeProjectDiscovery>>['confirmedDiscovery']
    >,
    projectId: string,
    projectName: string,
    draft: ProjectTechStackDraft,
  ): Promise<FeatureGenerationHandoff> {
    const handoff = await mockTechStackService.generateFeatures({
      projectId,
      projectName,
      confirmedDiscovery: confirmed,
      draft,
      operationId: globalThis.crypto.randomUUID(),
      delayMs: 0,
    })
    await storeSuccessfulFeatureOperation(handoff)
    return handoff
  }

  async function advanceToFeatures(actor: ProjectIntegrationActor, label: string) {
    const created = await createPlanningProject(actor, label)
    const completedDiscovery = await completeProjectDiscovery(actor, created)
    const confirmed = completedDiscovery.confirmedDiscovery
    if (!confirmed) throw new Error('Expected confirmed discovery')
    const stackDraft = makeRecommendedStackDraft(confirmed, created.id, completedDiscovery.name)
    const savedStack = await saveTechStackDraft(
      {
        projectId: created.id,
        techStackDraft: stackDraft,
        expectedRevision: completedDiscovery.revision ?? 0,
        expectedWriteRevision: completedDiscovery.techStackWriteRevision ?? 0,
      },
      actor.request,
    )
    expectOk(savedStack)
    const saved = savedStack.project
    const acceptedStack = saved.techStackDraft
    if (!acceptedStack) throw new Error('Expected saved tech stack')
    const handoff = await generateHandoff(confirmed, created.id, saved.name, acceptedStack)
    const completedStack = await completeTechStackAndGenerateFeatures(
      {
        projectId: created.id,
        techStackDraft: acceptedStack,
        featureGenerationHandoff: handoff,
        expectedRevision: saved.revision ?? 0,
        expectedWriteRevision: saved.techStackWriteRevision ?? 0,
      },
      actor.request,
    )
    expectOk(completedStack)
    return {
      project: completedStack.project,
      confirmed,
      stackDraft: acceptedStack,
      handoff,
    }
  }

  it('persists Discovery and Tech Stack artifacts, preserves all question/answer semantics, completes stages atomically, and supports independent reads', async () => {
    const customQuestions = [
      {
        id: 'Q-SINGLE',
        code: 'Q1',
        sectionTitle: 'Custom',
        prompt: 'Choose one option',
        helperText: '',
        type: 'single-choice' as const,
        presentation: 'rows' as const,
        required: false,
        allowOther: true,
        allowAddFeature: false,
        allowNotSureYet: true,
        allowNothingElse: false,
        options: [{ id: 'opt-a', label: 'Option A' }],
      },
      {
        id: 'Q-MULTI',
        code: 'Q2',
        sectionTitle: 'Custom',
        prompt: 'Choose several options',
        helperText: '',
        type: 'multiple-choice' as const,
        presentation: 'chips' as const,
        required: false,
        allowOther: true,
        allowAddFeature: true,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [{ id: 'opt-b', label: 'Option B' }],
      },
      {
        id: 'Q-FREE',
        code: 'Q3',
        sectionTitle: 'Custom',
        prompt: 'Free text question',
        helperText: '',
        type: 'free-text' as const,
        presentation: 'rows' as const,
        required: false,
        allowOther: false,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [],
      },
      {
        id: 'Q-SHORT',
        code: 'Q4',
        sectionTitle: 'Custom',
        prompt: 'Short text question',
        helperText: '',
        type: 'short-text' as const,
        presentation: 'rows' as const,
        required: false,
        allowOther: false,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [],
      },
      {
        id: 'Q-LONG',
        code: 'Q5',
        sectionTitle: 'Custom',
        prompt: 'Long text question',
        helperText: '',
        type: 'long-text' as const,
        presentation: 'rows' as const,
        required: false,
        allowOther: false,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [],
      },
      {
        id: 'Q-LIST',
        code: 'Q6',
        sectionTitle: 'Custom',
        prompt: 'List question',
        helperText: '',
        type: 'editable-list' as const,
        presentation: 'rows' as const,
        required: false,
        allowOther: false,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [],
      },
    ]
    const baseDraft = makeCompletableIntegrationDiscoveryDraft({
      ideaText: 'A focused planning idea with every supported answer type',
      inferredName: 'Planning Matrix',
      analysisSummary: 'Discovery summary initial.',
      questions: customQuestions,
    })
    const draft = {
      ...baseDraft,
      viewMode: 'questions' as const,
      currentQuestionIndex: 4,
      resolvedConflictIds: ['conflict-legacy'],
      answers: {
        ...baseDraft.answers,
        'Q-SINGLE': {
          questionId: 'Q-SINGLE',
          selectedIds: ['opt-a'],
          otherSelected: false,
          otherText: '',
          customItems: [],
          freeText: '',
          uncertain: false,
          optionalDeclined: false,
          provenance: 'recommended' as const,
          recommendationConfirmed: false,
        },
        'Q-MULTI': {
          questionId: 'Q-MULTI',
          selectedIds: ['opt-b'],
          otherSelected: true,
          otherText: 'Custom multi answer',
          customItems: ['Extra feature'],
          freeText: '',
          uncertain: false,
          optionalDeclined: false,
          provenance: 'manual' as const,
        },
        'Q-FREE': {
          questionId: 'Q-FREE',
          selectedIds: [],
          otherSelected: false,
          otherText: '',
          customItems: [],
          freeText: 'Free-form requirement text',
          uncertain: false,
          optionalDeclined: false,
          provenance: 'manual' as const,
        },
        'Q-SHORT': {
          questionId: 'Q-SHORT',
          selectedIds: [],
          otherSelected: false,
          otherText: '',
          customItems: [],
          freeText: 'Short answer',
          uncertain: false,
          optionalDeclined: false,
          provenance: 'manual' as const,
        },
        'Q-LONG': {
          questionId: 'Q-LONG',
          selectedIds: [],
          otherSelected: false,
          otherText: '',
          customItems: [],
          freeText: 'Long answer with details',
          uncertain: false,
          optionalDeclined: false,
          provenance: 'manual' as const,
        },
        'Q-LIST': {
          questionId: 'Q-LIST',
          selectedIds: [],
          otherSelected: false,
          otherText: '',
          customItems: ['List item one', 'List item two'],
          freeText: '',
          uncertain: false,
          optionalDeclined: false,
          provenance: 'manual' as const,
        },
      },
    }

    const project = await createPlanningProject(actorA, 'matrix', draft)
    const db = getDatabase()

    const saved = await saveDiscoveryDraft(
      {
        projectId: project.id,
        name: 'Planning Matrix Updated',
        description: draft.ideaText,
        discoveryDraft: draft,
        expectedRevision: project.revision ?? 0,
        expectedWriteRevision: project.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(saved)
    expect(saved.project.revision).toBe((project.revision ?? 0) + 1)
    // Metadata-only saves do not advance the meaningful Discovery source revision.
    expect(saved.project.discoveryWriteRevision).toBe(0)
    expect(saved.project.planningStage).toBe('discovery')
    expect(saved.project.discoveryDraft?.answers['Q-LIST']?.customItems).toEqual([
      'List item one',
      'List item two',
    ])
    expect(saved.project.discoveryDraft?.answers['Q-SINGLE']?.recommendationConfirmed).toBe(false)
    expect(saved.project.discoveryDraft?.resolvedConflictIds).toEqual(['conflict-legacy'])

    // Independent database read verifies the canonical row, not an in-memory response.
    const [savedRow] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, project.id))
    expect(savedRow?.name).toBe('Planning Matrix Updated')
    expect(savedRow?.discoveryDraft?.questions.map((question) => question.type)).toEqual([
      'single-choice',
      'multiple-choice',
      'free-text',
      'short-text',
      'long-text',
      'editable-list',
    ])
    expect(savedRow?.discoveryDraft?.answers['Q-MULTI']?.customItems).toEqual(['Extra feature'])

    const completed = await completeDiscovery(
      {
        projectId: project.id,
        draft,
        expectedRevision: saved.project.revision ?? 0,
        expectedWriteRevision: saved.project.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(completed)
    expect(completed.project.planningStage).toBe('tech-stack')
    expect(completed.project.revision).toBe((saved.project.revision ?? 0) + 1)
    expect(completed.project.discoveryWriteRevision).toBe(1)
    expect(completed.project.discoveryDraft?.viewMode).toBe('review')
    const confirmed = completed.project.confirmedDiscovery
    expect(confirmed?.projectId).toBe(project.id)
    expect(confirmed?.projectName).toBe('Planning Matrix Updated')
    expect(confirmed?.items.some((item) => item.questionId === 'Q-LIST')).toBe(true)
    const singleItem = confirmed?.items.find((item) => item.questionId === 'Q-SINGLE')
    expect(singleItem?.rawAnswer.provenance).toBe('recommended')
    expect(singleItem?.rawAnswer.recommendationConfirmed).toBe(false)
    expect(confirmed?.resolvedConflictIds).toEqual(['conflict-legacy'])
    if (!confirmed) throw new Error('Expected confirmed discovery')

    const [completedRow] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, project.id))
    expect(completedRow?.planningStage).toBe('tech-stack')
    expect(completedRow?.confirmedDiscovery?.items.length).toBe(confirmed.items.length)

    // Tech Stack draft save.
    const stackDraft = makeRecommendedStackDraft(confirmed, project.id, completed.project.name)
    const savedStack = await saveTechStackDraft(
      {
        projectId: project.id,
        techStackDraft: stackDraft,
        expectedRevision: completed.project.revision ?? 0,
        expectedWriteRevision: completed.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(savedStack)
    expect(savedStack.project.revision).toBe(completed.project.revision)
    expect(savedStack.project.techStackWriteRevision).toBe(1)
    expect(savedStack.project.planningStage).toBe('tech-stack')
    expect(savedStack.project.techStackDraft?.stackRevision).toBe(stackDraft.stackRevision)
    expect(savedStack.project.mainPreview.documentLabel).toBe('Tech Stack Brief')

    const [stackRow] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, project.id))
    expect(stackRow?.techStackDraft?.selections.length).toBeGreaterThan(0)
    expect(stackRow?.featureGenerationHandoff).toBeNull()

    const acceptedStack = savedStack.project.techStackDraft
    if (!acceptedStack) throw new Error('Expected saved stack draft')
    const handoff = await generateHandoff(
      confirmed,
      project.id,
      savedStack.project.name,
      acceptedStack,
    )
    const completedStack = await completeTechStackAndGenerateFeatures(
      {
        projectId: project.id,
        techStackDraft: acceptedStack,
        featureGenerationHandoff: handoff,
        expectedRevision: savedStack.project.revision ?? 0,
        expectedWriteRevision: savedStack.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(completedStack)
    expect(completedStack.project.planningStage).toBe('features')
    expect(completedStack.project.revision).toBe((savedStack.project.revision ?? 0) + 1)
    expect(completedStack.project.techStackWriteRevision).toBe(2)
    expect(completedStack.project.featureGenerationHandoff?.operationId).toBe(handoff.operationId)
    expect(completedStack.project.featureGenerationHandoff?.seedNodes.length).toBeGreaterThan(0)
    expect(completedStack.project.mainPreview.documentLabel).toBe('Feature Canvas')

    // Idempotent duplicate completion retry with original stale revisions returns
    // the committed state without creating a second handoff or advancing stage.
    const retried = await completeTechStackAndGenerateFeatures(
      {
        projectId: project.id,
        techStackDraft: acceptedStack,
        featureGenerationHandoff: handoff,
        expectedRevision: savedStack.project.revision ?? 0,
        expectedWriteRevision: savedStack.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(retried)
    expect(retried.project.planningStage).toBe('features')
    expect(retried.project.revision).toBe(completedStack.project.revision)
    expect(retried.project.techStackWriteRevision).toBe(
      completedStack.project.techStackWriteRevision,
    )
    expect(retried.project.featureGenerationHandoff?.operationId).toBe(handoff.operationId)

    // Same operationId with different content is rejected as a conflict.
    const conflictingHandoff: FeatureGenerationHandoff = {
      ...handoff,
      seedNodes: handoff.seedNodes.map((node, index) =>
        index === 0 ? { ...node, title: 'Different Root Title' } : node,
      ),
    }
    const conflictRetry = await completeTechStackAndGenerateFeatures(
      {
        projectId: project.id,
        techStackDraft: acceptedStack,
        featureGenerationHandoff: conflictingHandoff,
        expectedRevision: savedStack.project.revision ?? 0,
        expectedWriteRevision: savedStack.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectFailure(conflictRetry, 'conflict')

    // Independent reads expose canonical P05 fields without LocalStorage.
    const fetched = await getProject({ projectId: project.id }, actorA.request)
    expectOk(fetched)
    expect(fetched.project.confirmedDiscovery?.projectId).toBe(project.id)
    expect(fetched.project.techStackDraft?.stackRevision).toBe(acceptedStack.stackRevision)
    expect(fetched.project.featureGenerationHandoff?.operationId).toBe(handoff.operationId)
    const listed = await listProjects(actorA.request)
    expectOk(listed)
    expect(
      listed.projects.find((item) => item.id === project.id)?.featureGenerationHandoff?.operationId,
    ).toBe(handoff.operationId)
  })

  it('validates Discovery drafts, answer references, completion rules, and strict transport fields', async () => {
    const project = await createPlanningProject(actorA, 'validation')
    const base = makeCompletableIntegrationDiscoveryDraft({
      ideaText: project.description,
      inferredName: project.name,
      analysisSummary: 'Validation summary.',
    })

    // Invalid question identifiers: duplicate question id and baseline collision.
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: {
            ...base,
            questions: [
              {
                id: 'DUP',
                code: 'DUP',
                sectionTitle: 'Validation',
                prompt: 'First?',
                helperText: '',
                type: 'short-text',
                presentation: 'rows',
                required: false,
                allowOther: false,
                allowAddFeature: false,
                allowNotSureYet: false,
                allowNothingElse: false,
                options: [],
              },
              {
                id: 'DUP',
                code: 'DUP2',
                sectionTitle: 'Validation',
                prompt: 'Second?',
                helperText: '',
                type: 'short-text',
                presentation: 'rows',
                required: false,
                allowOther: false,
                allowAddFeature: false,
                allowNotSureYet: false,
                allowNothingElse: false,
                options: [],
              },
            ],
          },
          expectedRevision: project.revision ?? 0,
          expectedWriteRevision: project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: {
            ...base,
            questions: [
              {
                id: 'BL01',
                code: 'BL01',
                sectionTitle: 'Project basics',
                prompt: 'Duplicate baseline question',
                helperText: '',
                type: 'single-choice',
                presentation: 'chips',
                required: true,
                allowOther: true,
                allowAddFeature: false,
                allowNotSureYet: false,
                allowNothingElse: false,
                options: [],
              },
            ],
          },
          expectedRevision: project.revision ?? 0,
          expectedWriteRevision: project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )

    // Invalid answer reference (mismatched questionId).
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: {
            ...base,
            answers: {
              ...base.answers,
              BL01: { ...base.answers.BL01!, questionId: 'BL02' },
            },
          },
          expectedRevision: project.revision ?? 0,
          expectedWriteRevision: project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )

    // Invalid option reference.
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: {
            ...base,
            answers: {
              ...base.answers,
              BL02: { ...base.answers.BL02!, selectedIds: ['does-not-exist'] },
            },
          },
          expectedRevision: project.revision ?? 0,
          expectedWriteRevision: project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )

    // Single-choice cardinality.
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: {
            ...base,
            answers: {
              ...base.answers,
              BL02: {
                ...base.answers.BL02!,
                selectedIds: ['existing-application', 'manual-process'],
              },
            },
          },
          expectedRevision: project.revision ?? 0,
          expectedWriteRevision: project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )

    // Invalid project identifiers and strict mass assignment rejection.
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId: 'bad/project',
          discoveryDraft: base,
          expectedRevision: 0,
          expectedWriteRevision: 0,
        },
        actorA.request,
      ),
      'invalid',
    )
    for (const extra of [
      { ownerId: actorA.accountId },
      { lifecycle: 'archived' },
      { planningStage: 'workspace' },
      { revision: 99 },
      { discoveryWriteRevision: 99 },
      { updatedAt: '2030-01-01T00:00:00.000Z' },
    ]) {
      expectFailure(
        await saveDiscoveryDraft(
          {
            projectId: project.id,
            discoveryDraft: base,
            expectedRevision: project.revision ?? 0,
            expectedWriteRevision: project.discoveryWriteRevision ?? 0,
            ...extra,
          },
          actorA.request,
        ),
        'invalid',
      )
    }

    // Completion requires every required question answered.
    const incompleteDraft = {
      ...base,
      answers: Object.fromEntries(Object.entries(base.answers).filter(([id]) => id !== 'BL03')),
    }
    expectFailure(
      await completeDiscovery(
        {
          projectId: project.id,
          draft: incompleteDraft,
          expectedRevision: project.revision ?? 0,
          expectedWriteRevision: project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )

    // Unresolved idea/answer conflicts block completion until explicitly resolved.
    const conflictBaseline = makeCompletableIntegrationDiscoveryDraft({
      ideaText: 'A personal finance app that supports recurring transactions',
      inferredName: 'Recurring Planner',
      analysisSummary: 'Conflict validation.',
      questions: [
        {
          id: 'Q-RECURRING',
          code: 'Q-REC',
          sectionTitle: 'Recurring',
          prompt: 'Do you need recurring transactions?',
          helperText: '',
          type: 'free-text',
          presentation: 'rows',
          required: false,
          allowOther: false,
          allowAddFeature: false,
          allowNotSureYet: false,
          allowNothingElse: false,
          options: [],
        },
      ],
    })
    const conflictedDraft = {
      ...conflictBaseline,
      answers: {
        ...conflictBaseline.answers,
        'Q-RECURRING': {
          ...createEmptyAnswer('Q-RECURRING'),
          freeText: 'No recurring transactions needed',
        },
      },
    }
    expectFailure(
      await completeDiscovery(
        {
          projectId: project.id,
          draft: conflictedDraft,
          expectedRevision: project.revision ?? 0,
          expectedWriteRevision: project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )
    const resolved = await completeDiscovery(
      {
        projectId: project.id,
        draft: { ...conflictedDraft, resolvedConflictIds: ['recurring-transactions-updated'] },
        expectedRevision: project.revision ?? 0,
        expectedWriteRevision: project.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(resolved)
    expect(resolved.project.confirmedDiscovery?.resolvedConflictIds).toEqual([
      'recurring-transactions-updated',
    ])

    const unchanged = await getProject({ projectId: project.id }, actorA.request)
    expectOk(unchanged)
    expect(unchanged.project.planningStage).toBe('tech-stack')
  })

  it('validates Tech Stack categories, selections, custom technologies, revisions, compatibility, and handoff consistency', async () => {
    const project = await createPlanningProject(actorA, 'stack_validation')
    const completed = await completeProjectDiscovery(actorA, project)
    const confirmed = completed.confirmedDiscovery
    if (!confirmed) throw new Error('Expected confirmed discovery')

    const validDraft = makeRecommendedStackDraft(confirmed, project.id, completed.name)
    const failureBase = {
      expectedRevision: completed.revision ?? 0,
      expectedWriteRevision: completed.techStackWriteRevision ?? 0,
    }

    // Invalid project membership inside nested artifact.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: { ...validDraft, projectId: 'proj_other' },
          ...failureBase,
        },
        actorA.request,
      ),
      'invalid',
    )
    // Duplicate categories.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: {
            ...validDraft,
            categories: [...validDraft.categories, validDraft.categories[0]!],
          },
          ...failureBase,
        },
        actorA.request,
      ),
      'invalid',
    )
    // Duplicate category selections.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: {
            ...validDraft,
            selections: [...validDraft.selections, validDraft.selections[0]!],
          },
          ...failureBase,
        },
        actorA.request,
      ),
      'invalid',
    )
    // Selection category reference invalid.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: {
            ...validDraft,
            selections: [
              ...validDraft.selections,
              {
                categoryId: 'unknown-category',
                technologyId: null,
                recommendationStatus: 'manual',
                rationale: '',
              },
            ],
          },
          ...failureBase,
        },
        actorA.request,
      ),
      'invalid',
    )
    // Technology belongs to another category.
    const firstCategory = validDraft.categories[0]!
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: {
            ...validDraft,
            selections: validDraft.selections.map((selection) =>
              selection.categoryId === firstCategory.id
                ? { ...selection, technologyId: 'postgresql' }
                : selection,
            ),
          },
          ...failureBase,
        },
        actorA.request,
      ),
      'invalid',
    )
    // Unknown technology reference.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: {
            ...validDraft,
            selections: validDraft.selections.map((selection) =>
              selection.categoryId === firstCategory.id
                ? { ...selection, technologyId: 'not-a-tech' }
                : selection,
            ),
          },
          ...failureBase,
        },
        actorA.request,
      ),
      'invalid',
    )
    // Invalid custom technology category/reference.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: {
            ...validDraft,
            customTechnologies: {
              bad_custom: {
                id: 'different-id',
                name: 'Bad Custom',
                categoryId: firstCategory.id,
                shortDescription: 'Custom',
                ecosystem: 'custom',
                isCustom: true,
                aliases: [],
              },
            },
          },
          ...failureBase,
        },
        actorA.request,
      ),
      'invalid',
    )
    // Stale Discovery source revision.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: { ...validDraft, discoveryRevision: 'disc_stale' },
          ...failureBase,
        },
        actorA.request,
      ),
      'stale',
    )
    // Stack revision digest mismatch.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: { ...validDraft, stackRevision: 'stk_tampered' },
          ...failureBase,
        },
        actorA.request,
      ),
      'invalid',
    )
    // Compatibility result refers to a stale stack revision.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: {
            ...validDraft,
            compatibility: { ...validDraft.compatibility, stackRevision: 'stk_old' },
          },
          ...failureBase,
        },
        actorA.request,
      ),
      'invalid',
    )

    // Missing required selection blocks completion but still allows saving the draft.
    const manualDraft = buildManualOnlyDraft({
      projectId: project.id,
      projectName: completed.name,
      confirmedDiscovery: confirmed,
    })
    const manualWithMissing = {
      ...manualDraft,
      compatibility: evaluateStackCompatibility(manualDraft),
    }
    expect(
      computeStackRevision({
        categories: manualWithMissing.categories,
        selections: manualWithMissing.selections,
        customTechnologies: manualWithMissing.customTechnologies,
      }),
    ).toBe(manualWithMissing.stackRevision)
    const savedManual = await saveTechStackDraft(
      {
        projectId: project.id,
        techStackDraft: manualWithMissing,
        ...failureBase,
      },
      actorA.request,
    )
    expectOk(savedManual)
    const savedManualDraft = savedManual.project.techStackDraft
    if (!savedManualDraft) throw new Error('Expected manual draft')

    const manualHandoff = await generateHandoff(confirmed, project.id, savedManual.project.name, {
      ...savedManualDraft,
      compatibility: { ...savedManualDraft.compatibility, status: 'compatible' },
    })
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          projectId: project.id,
          techStackDraft: savedManualDraft,
          featureGenerationHandoff: manualHandoff,
          expectedRevision: savedManual.project.revision ?? 0,
          expectedWriteRevision: savedManual.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )

    // A compatibility conflict blocks completion; expired/mismatched statuses are rejected, not converted.
    const conflictingDraftBase = {
      ...savedManualDraft,
      categories: [
        {
          id: 'frontend',
          name: 'Frontend',
          description: '',
          required: true,
          isCustom: false,
        },
        {
          id: 'framework',
          name: 'Framework',
          description: '',
          required: true,
          isCustom: false,
        },
      ],
      selections: [
        {
          categoryId: 'frontend',
          technologyId: 'vuejs',
          recommendationStatus: 'recommended' as const,
          rationale: '',
        },
        {
          categoryId: 'framework',
          technologyId: 'nextjs',
          recommendationStatus: 'recommended' as const,
          rationale: '',
        },
      ],
      customTechnologies: {},
      baseline: null,
    }
    const conflictRevision = computeStackRevision(conflictingDraftBase)
    const conflictDraft: ProjectTechStackDraft = {
      ...conflictingDraftBase,
      stackRevision: conflictRevision,
      compatibility: {
        stackRevision: conflictRevision,
        status: 'conflict',
        issues: [
          {
            id: 'issue_vue_nextjs',
            title: 'Compatibility issue',
            message: 'Vue.js and Next.js conflict.',
            affectedCategoryIds: ['frontend', 'framework'],
          },
        ],
      },
    }
    const savedConflict = await saveTechStackDraft(
      {
        projectId: project.id,
        techStackDraft: conflictDraft,
        expectedRevision: savedManual.project.revision ?? 0,
        expectedWriteRevision: savedManual.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(savedConflict)
    const conflictHandoff = await generateHandoff(
      confirmed,
      project.id,
      savedConflict.project.name,
      savedConflict.project.techStackDraft ?? conflictDraft,
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          projectId: project.id,
          techStackDraft: savedConflict.project.techStackDraft ?? conflictDraft,
          featureGenerationHandoff: conflictHandoff,
          expectedRevision: savedConflict.project.revision ?? 0,
          expectedWriteRevision: savedConflict.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )
    const mismatchedCompatibility: ProjectTechStackDraft = {
      ...conflictDraft,
      compatibility: { stackRevision: conflictRevision, status: 'compatible', issues: [] },
    }
    const savedMismatch = await saveTechStackDraft(
      {
        projectId: project.id,
        techStackDraft: mismatchedCompatibility,
        expectedRevision: savedConflict.project.revision ?? 0,
        expectedWriteRevision: savedConflict.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(savedMismatch)
    const mismatchHandoff = await generateHandoff(
      confirmed,
      project.id,
      savedMismatch.project.name,
      savedMismatch.project.techStackDraft ?? mismatchedCompatibility,
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          projectId: project.id,
          techStackDraft: savedMismatch.project.techStackDraft ?? mismatchedCompatibility,
          featureGenerationHandoff: mismatchHandoff,
          expectedRevision: savedMismatch.project.revision ?? 0,
          expectedWriteRevision: savedMismatch.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )

    // Handoff source context consistency checks.
    const validStack = makeRecommendedStackDraft(confirmed, project.id, completed.name)
    const validSaved = await saveTechStackDraft(
      {
        projectId: project.id,
        techStackDraft: validStack,
        expectedRevision: savedMismatch.project.revision ?? 0,
        expectedWriteRevision: savedMismatch.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(validSaved)
    const accepted = validSaved.project.techStackDraft
    if (!accepted) throw new Error('Expected accepted stack')
    const validHandoff = await generateHandoff(
      confirmed,
      project.id,
      validSaved.project.name,
      accepted,
    )
    const completionBase = {
      projectId: project.id,
      techStackDraft: accepted,
      expectedRevision: validSaved.project.revision ?? 0,
      expectedWriteRevision: validSaved.project.techStackWriteRevision ?? 0,
    }
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          ...completionBase,
          featureGenerationHandoff: { ...validHandoff, projectId: 'proj_forged' },
        },
        actorA.request,
      ),
      'invalid',
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          ...completionBase,
          featureGenerationHandoff: { ...validHandoff, projectName: 'Forged Name' },
        },
        actorA.request,
      ),
      'invalid',
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          ...completionBase,
          featureGenerationHandoff: {
            ...validHandoff,
            confirmedDiscovery: { ...validHandoff.confirmedDiscovery, ideaText: 'Mismatch' },
          },
        },
        actorA.request,
      ),
      'invalid',
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          ...completionBase,
          featureGenerationHandoff: { ...validHandoff, categories: [] },
        },
        actorA.request,
      ),
      'invalid',
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          ...completionBase,
          featureGenerationHandoff: { ...validHandoff, discoveryRevision: 'disc_old' },
        },
        actorA.request,
      ),
      'stale',
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          ...completionBase,
          featureGenerationHandoff: { ...validHandoff, stackRevision: 'stk_old' },
        },
        actorA.request,
      ),
      'stale',
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          ...completionBase,
          featureGenerationHandoff: {
            ...validHandoff,
            seedNodes: validHandoff.seedNodes.filter((node) => node.kind !== 'project'),
          },
        },
        actorA.request,
      ),
      'invalid',
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          ...completionBase,
          featureGenerationHandoff: {
            ...validHandoff,
            seedNodes: validHandoff.seedNodes.map((node) =>
              node.kind === 'feature' ? { ...node, parentId: null } : node,
            ),
          },
        },
        actorA.request,
      ),
      'invalid',
    )

    // Valid recommended stack completes cleanly.
    const completedStack = await completeTechStackAndGenerateFeatures(
      { ...completionBase, featureGenerationHandoff: validHandoff },
      actorA.request,
    )
    expectOk(completedStack)
    expect(completedStack.project.planningStage).toBe('features')
  })

  it('supports valid custom Technologies/custom categories/manual stacks through completion', async () => {
    const project = await createPlanningProject(actorA, 'custom_stack')
    const completed = await completeProjectDiscovery(actorA, project)
    const confirmed = completed.confirmedDiscovery
    if (!confirmed) throw new Error('Expected confirmed discovery')

    const customTech = {
      id: 'custom_own_auth',
      name: 'OwnAuth',
      categoryId: 'custom-auth',
      shortDescription: 'Custom authentication service',
      ecosystem: 'custom' as const,
      isCustom: true,
      aliases: [],
      customContext: 'JWT sessions with SAML federation',
    }
    const customDraftBase = {
      projectId: project.id,
      discoveryRevision: computeDiscoveryRevision(confirmed),
      categories: [
        {
          id: 'custom-auth',
          name: 'Authentication layer',
          description: 'Custom auth stack',
          required: true,
          isCustom: true,
        },
      ],
      baseline: null,
      selections: [
        {
          categoryId: 'custom-auth',
          technologyId: customTech.id,
          recommendationStatus: 'manual' as const,
          rationale: 'JWT sessions with SAML federation',
          customContext: customTech.customContext,
        },
      ],
      customTechnologies: { [customTech.id]: customTech },
    }
    const stackRevision = computeStackRevision(customDraftBase)
    const customDraft: ProjectTechStackDraft = {
      ...customDraftBase,
      stackRevision,
      compatibility: {
        stackRevision,
        status: 'unverified',
        issues: [
          {
            id: 'issue_custom_unverified',
            title: 'Compatibility not verified',
            message: 'Custom technology.',
            affectedCategoryIds: [],
            resolutionKind: 'custom-unverified',
          },
        ],
      },
      updatedAt: new Date().toISOString(),
    }

    const saved = await saveTechStackDraft(
      {
        projectId: project.id,
        techStackDraft: customDraft,
        expectedRevision: completed.revision ?? 0,
        expectedWriteRevision: completed.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(saved)
    expect(saved.project.techStackDraft?.customTechnologies.custom_own_auth?.customContext).toBe(
      'JWT sessions with SAML federation',
    )
    expect(saved.project.techStackDraft?.compatibility.status).toBe('unverified')

    const accepted = saved.project.techStackDraft
    if (!accepted) throw new Error('Expected accepted custom stack')
    const handoff = await generateHandoff(confirmed, project.id, saved.project.name, accepted)
    const finished = await completeTechStackAndGenerateFeatures(
      {
        projectId: project.id,
        techStackDraft: accepted,
        featureGenerationHandoff: handoff,
        expectedRevision: saved.project.revision ?? 0,
        expectedWriteRevision: saved.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(finished)
    expect(finished.project.planningStage).toBe('features')
    expect(
      finished.project.featureGenerationHandoff?.customTechnologies.custom_own_auth?.name,
    ).toBe('OwnAuth')
    expect(finished.project.mainPreview.documentLabel).toBe('Feature Canvas')
  })

  it('keeps failures atomic: discovery, stack, handoff, revision, lifecycle, and invalid-source conflicts leave no partial state', async () => {
    const project = await createPlanningProject(actorA, 'atomicity')
    const db = getDatabase()
    const readRow = async () => {
      const [row] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, project.id))
      return row
    }

    // Discovery completion failure (missing required answer) rolls back everything.
    const before = await readRow()
    const validDraft = makeCompletableIntegrationDiscoveryDraft({
      ideaText: project.description,
      inferredName: project.name,
    })
    expectFailure(
      await completeDiscovery(
        {
          projectId: project.id,
          draft: {
            ...validDraft,
            answers: Object.fromEntries(
              Object.entries(validDraft.answers).filter(([id]) => id !== 'BL03'),
            ),
          },
          expectedRevision: before?.revision ?? 0,
          expectedWriteRevision: before?.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )
    expect(await readRow()).toEqual(before)
    expect(before?.planningStage).toBe('discovery')
    expect(before?.confirmedDiscovery).toBeNull()

    // Revision conflict leaves persisted state untouched.
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: validDraft,
          expectedRevision: 9,
          expectedWriteRevision: 0,
        },
        actorA.request,
      ),
      'stale',
    )
    expect(await readRow()).toEqual(before)

    // Tech Stack completion requires a persisted confirmed Discovery context.
    const stackOnUnconfirmed = makeRecommendedStackDraft(
      {
        projectId: project.id,
        projectName: project.name,
        ideaText: project.description,
        categoryKey: 'generic',
        analysisSummary: 'Summary',
        items: [],
        resolvedConflictIds: [],
        confirmedAt: new Date().toISOString(),
      },
      project.id,
      project.name,
    )
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: stackOnUnconfirmed,
          expectedRevision: before?.revision ?? 0,
          expectedWriteRevision: before?.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid-transition',
    )
    expect(await readRow()).toEqual(before)
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          projectId: project.id,
          techStackDraft: stackOnUnconfirmed,
          featureGenerationHandoff: {
            operationId: 'gen_unconfirmed',
            projectId: project.id,
            projectName: project.name,
            discoveryRevision: 'disc_any',
            stackRevision: 'stk_any',
            status: 'ready',
            confirmedDiscovery: {
              projectId: project.id,
              projectName: project.name,
              ideaText: project.description,
              categoryKey: 'generic',
              analysisSummary: 'Summary',
              items: [],
              confirmedAt: new Date().toISOString(),
            },
            categories: stackOnUnconfirmed.categories,
            selections: stackOnUnconfirmed.selections,
            customTechnologies: {},
            seedNodes: [],
            generatedAt: new Date().toISOString(),
          },
          expectedRevision: before?.revision ?? 0,
          expectedWriteRevision: before?.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )
    expect(await readRow()).toEqual(before)

    // Establish a valid tech-stack stage for handoff atomicity checks.
    const completedDiscovery = await completeDiscovery(
      {
        projectId: project.id,
        draft: validDraft,
        expectedRevision: before?.revision ?? 0,
        expectedWriteRevision: before?.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(completedDiscovery)
    const confirmed = completedDiscovery.project.confirmedDiscovery
    if (!confirmed) throw new Error('Expected confirmed discovery')
    const stackDraft = makeRecommendedStackDraft(
      confirmed,
      project.id,
      completedDiscovery.project.name,
    )
    const savedStack = await saveTechStackDraft(
      {
        projectId: project.id,
        techStackDraft: stackDraft,
        expectedRevision: completedDiscovery.project.revision ?? 0,
        expectedWriteRevision: completedDiscovery.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(savedStack)
    const stackBefore = await readRow()
    const acceptedStack = savedStack.project.techStackDraft
    if (!acceptedStack) throw new Error('Expected saved stack')

    // Handoff validation failure leaves stack/stage untouched.
    const validHandoff = await generateHandoff(
      confirmed,
      project.id,
      savedStack.project.name,
      acceptedStack,
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          projectId: project.id,
          techStackDraft: acceptedStack,
          featureGenerationHandoff: {
            ...validHandoff,
            seedNodes: [],
          },
          expectedRevision: savedStack.project.revision ?? 0,
          expectedWriteRevision: savedStack.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'invalid',
    )
    expect(await readRow()).toEqual(stackBefore)
    expect(stackBefore?.planningStage).toBe('tech-stack')
    expect(stackBefore?.featureGenerationHandoff).toBeNull()

    // Archive lifecycle conflict blocks artifact mutations atomically.
    const archived = await archiveProject(
      {
        projectId: project.id,
        expectedRevision: savedStack.project.revision ?? 0,
      },
      actorA.request,
    )
    expectOk(archived)
    const archivedRow = await readRow()
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: acceptedStack,
          expectedRevision: archived.project.revision ?? 0,
          expectedWriteRevision: archived.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'archived',
    )
    expect(await readRow()).toEqual(archivedRow)

    const restored = await restoreProject(
      {
        projectId: project.id,
        expectedRevision: archived.project.revision ?? 0,
      },
      actorA.request,
    )
    expectOk(restored)

    // Corrupt persisted JSONB is reported as unavailable, never silently replaced.
    await db.execute(
      sql`update projects set confirmed_discovery = ${JSON.stringify({ broken: true })}::jsonb where id = ${project.id}`,
    )
    expectFailure(await getProject({ projectId: project.id }, actorA.request), 'unavailable')
    expectFailure(await listProjects(actorA.request), 'unavailable')
  })

  it('enforces authenticated ownership, cross-account isolation, admin non-bypass, and nested identity validation', async () => {
    const project = await advanceToFeatures(actorA, 'authz')
    const projectId = project.project.id
    const confirmed = project.confirmed
    const stackDraft = project.stackDraft
    const handoff = project.handoff
    const draft = makeCompletableIntegrationDiscoveryDraft({
      ideaText: project.project.description,
      inferredName: project.project.name,
    })

    const anonymous = new Request('http://localhost:3000/api/p05-authz')
    const tampered = new Request('http://localhost:3000/api/p05-authz', {
      headers: { cookie: 'better-auth.session_token=tampered.invalid-signature' },
    })
    for (const request of [anonymous, tampered]) {
      expect(
        await saveDiscoveryDraft(
          {
            projectId,
            discoveryDraft: draft,
            expectedRevision: project.project.revision ?? 0,
            expectedWriteRevision: project.project.discoveryWriteRevision ?? 0,
          },
          request,
        ),
      ).toEqual({ ok: false, reason: 'session' })
      expect(
        await completeDiscovery(
          {
            projectId,
            draft,
            expectedRevision: project.project.revision ?? 0,
            expectedWriteRevision: project.project.discoveryWriteRevision ?? 0,
          },
          request,
        ),
      ).toEqual({ ok: false, reason: 'session' })
      expect(
        await saveTechStackDraft(
          {
            projectId,
            techStackDraft: stackDraft,
            expectedRevision: project.project.revision ?? 0,
            expectedWriteRevision: project.project.techStackWriteRevision ?? 0,
          },
          request,
        ),
      ).toEqual({ ok: false, reason: 'session' })
      expect(
        await completeTechStackAndGenerateFeatures(
          {
            projectId,
            techStackDraft: stackDraft,
            featureGenerationHandoff: handoff,
            expectedRevision: project.project.revision ?? 0,
            expectedWriteRevision: project.project.techStackWriteRevision ?? 0,
          },
          request,
        ),
      ).toEqual({ ok: false, reason: 'session' })
    }

    // Account B cannot see or mutate Account A's P05 artifacts.
    expect(await getProject({ projectId }, actorB.request)).toEqual({
      ok: false,
      reason: 'not-found',
    })
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId,
          discoveryDraft: draft,
          expectedRevision: project.project.revision ?? 0,
          expectedWriteRevision: project.project.discoveryWriteRevision ?? 0,
        },
        actorB.request,
      ),
      'not-found',
    )
    expectFailure(
      await completeDiscovery(
        {
          projectId,
          draft,
          expectedRevision: project.project.revision ?? 0,
          expectedWriteRevision: project.project.discoveryWriteRevision ?? 0,
        },
        actorB.request,
      ),
      'not-found',
    )
    expectFailure(
      await saveTechStackDraft(
        {
          projectId,
          techStackDraft: stackDraft,
          expectedRevision: project.project.revision ?? 0,
          expectedWriteRevision: project.project.techStackWriteRevision ?? 0,
        },
        actorB.request,
      ),
      'not-found',
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          projectId,
          techStackDraft: stackDraft,
          featureGenerationHandoff: handoff,
          expectedRevision: project.project.revision ?? 0,
          expectedWriteRevision: project.project.techStackWriteRevision ?? 0,
        },
        actorB.request,
      ),
      'not-found',
    )

    // Browser-supplied ownership and nested project identifiers cannot grant access.
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId,
          ownerId: actorA.accountId,
          discoveryDraft: draft,
          expectedRevision: project.project.revision ?? 0,
          expectedWriteRevision: project.project.discoveryWriteRevision ?? 0,
        },
        actorB.request,
      ),
      'invalid',
    )
    expectFailure(
      await saveTechStackDraft(
        {
          projectId,
          techStackDraft: { ...stackDraft, projectId: 'proj_forged' },
          expectedRevision: project.project.revision ?? 0,
          expectedWriteRevision: project.project.techStackWriteRevision ?? 0,
        },
        actorB.request,
      ),
      'not-found',
    )

    // Account B listing never includes Account A's project artifacts.
    const otherList = await listProjects(actorB.request)
    expectOk(otherList)
    expect(otherList.projects.some((item) => item.id === projectId)).toBe(false)

    // Admin status does not bypass project ownership.
    const db = getDatabase()
    await db
      .update(schema.accounts)
      .set({ isAdmin: true })
      .where(eq(schema.accounts.id, actorB.accountId))
    expectFailure(
      await saveTechStackDraft(
        {
          projectId,
          techStackDraft: stackDraft,
          expectedRevision: project.project.revision ?? 0,
          expectedWriteRevision: project.project.techStackWriteRevision ?? 0,
        },
        actorB.request,
      ),
      'not-found',
    )
    await db
      .update(schema.accounts)
      .set({ isAdmin: false })
      .where(eq(schema.accounts.id, actorB.accountId))

    // Owner reads still expose the intact canonical artifacts.
    const owned = await getProject({ projectId }, actorA.request)
    expectOk(owned)
    expect(owned.project.featureGenerationHandoff?.operationId).toBe(handoff.operationId)
    expect(owned.project.confirmedDiscovery?.projectId).toBe(confirmed.projectId)
  })

  it('handles concurrent Discovery/Tech Stack saves, stale writes, rename/archive/delete/lock races, and source-revision invalidation', async () => {
    const db = getDatabase()
    const readRow = async (projectId: string) => {
      const [row] = await db.select().from(schema.projects).where(eq(schema.projects.id, projectId))
      return row
    }

    // Concurrent Discovery saves: exactly one wins, one is stale.
    const project = await createPlanningProject(actorA, 'concurrency')
    const draftA = makeCompletableIntegrationDiscoveryDraft({
      ideaText: project.description,
      inferredName: project.name,
      analysisSummary: 'Version A',
      currentQuestionIndex: 1,
    })
    const draftB = makeCompletableIntegrationDiscoveryDraft({
      ideaText: project.description,
      inferredName: project.name,
      analysisSummary: 'Version B',
      currentQuestionIndex: 2,
    })
    const [saveA, saveB] = await Promise.all([
      saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: draftA,
          expectedRevision: 0,
          expectedWriteRevision: 0,
        },
        actorA.request,
      ),
      saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: draftB,
          expectedRevision: 0,
          expectedWriteRevision: 0,
        },
        actorA.request,
      ),
    ])
    expect([saveA.ok, saveB.ok].filter(Boolean)).toHaveLength(1)
    const loser = [saveA, saveB].find((result) => !result.ok)
    expect(loser).toEqual({ ok: false, reason: 'stale' })
    const winner = saveA.ok ? saveA.project : saveB.ok ? saveB.project : null
    if (!winner) throw new Error('Expected a discovery save winner')
    expect(winner.discoveryWriteRevision).toBe(1)
    const afterDiscoveryRace = await readRow(project.id)
    expect(afterDiscoveryRace?.discoveryDraft?.analysisSummary).toBe(
      winner.discoveryDraft?.analysisSummary,
    )
    expect(afterDiscoveryRace?.discoveryWriteRevision).toBe(1)

    // Same-content writes with different metadata (navigation state) are still
    // protected by the write revision even though the content digest is identical.
    const sameContentA = {
      ...winner.discoveryDraft!,
      currentQuestionIndex: 3,
    }
    const sameContentB = {
      ...winner.discoveryDraft!,
      currentQuestionIndex: 4,
    }
    expect(computeDiscoveryRevisionFromDraft(sameContentA)).toBe(
      computeDiscoveryRevisionFromDraft(sameContentB),
    )
    const [sameA, sameB] = await Promise.all([
      saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: sameContentA,
          expectedRevision: winner.revision ?? 0,
          expectedWriteRevision: winner.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      saveDiscoveryDraft(
        {
          projectId: project.id,
          discoveryDraft: sameContentB,
          expectedRevision: winner.revision ?? 0,
          expectedWriteRevision: winner.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
    ])
    // Navigation-only saves persist without advancing the meaningful source
    // revision, so both accepted writes are valid and neither is stale.
    expect([sameA.ok, sameB.ok].filter(Boolean)).toHaveLength(2)
    const sameWinner = sameA.ok ? sameA.project : sameB.ok ? sameB.project : null
    if (!sameWinner) throw new Error('Expected same-content write winner')
    expect(sameWinner.discoveryWriteRevision).toBe(1)
    const afterNavigationSaves = await readRow(project.id)
    expect(afterNavigationSaves?.discoveryWriteRevision).toBe(1)

    // Complete Discovery, then confirm an older autosave cannot undo completion.
    const completedDiscovery = await completeDiscovery(
      {
        projectId: project.id,
        draft: sameWinner.discoveryDraft!,
        expectedRevision: sameWinner.revision ?? 0,
        expectedWriteRevision: sameWinner.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(completedDiscovery)
    expect(completedDiscovery.project.planningStage).toBe('tech-stack')
    const confirmed = completedDiscovery.project.confirmedDiscovery
    if (!confirmed) throw new Error('Expected confirmed discovery')
    const lateDiscoverySave = await saveDiscoveryDraft(
      {
        projectId: project.id,
        discoveryDraft: sameContentA,
        expectedRevision: sameWinner.revision ?? 0,
        expectedWriteRevision: sameWinner.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectFailure(lateDiscoverySave, 'stale')
    const afterLateDiscovery = await readRow(project.id)
    expect(afterLateDiscovery?.planningStage).toBe('tech-stack')
    expect(afterLateDiscovery?.confirmedDiscovery?.confirmedAt).toBe(
      completedDiscovery.project.confirmedDiscovery?.confirmedAt,
    )

    // Concurrent Tech Stack saves: exactly one wins.
    const stackDraft = makeRecommendedStackDraft(
      confirmed,
      project.id,
      completedDiscovery.project.name,
    )
    const stackDraftAlt: ProjectTechStackDraft = {
      ...stackDraft,
      baseline: stackDraft.baseline
        ? { ...stackDraft.baseline, summary: 'Alternate metadata summary' }
        : null,
    }
    const [stackA, stackB] = await Promise.all([
      saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: stackDraft,
          expectedRevision: completedDiscovery.project.revision ?? 0,
          expectedWriteRevision: completedDiscovery.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      saveTechStackDraft(
        {
          projectId: project.id,
          techStackDraft: stackDraftAlt,
          expectedRevision: completedDiscovery.project.revision ?? 0,
          expectedWriteRevision: completedDiscovery.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
    ])
    expect([stackA.ok, stackB.ok].filter(Boolean)).toHaveLength(1)
    expect([stackA, stackB].find((result) => !result.ok)).toEqual({
      ok: false,
      reason: 'stale',
    })
    const stackWinner = stackA.ok ? stackA.project : stackB.ok ? stackB.project : null
    if (!stackWinner) throw new Error('Expected stack save winner')
    expect(stackWinner.techStackWriteRevision).toBe(1)
    const acceptedStack = stackWinner.techStackDraft
    if (!acceptedStack) throw new Error('Expected accepted stack')

    // Complete Tech Stack, then confirm a late stack autosave/old completion cannot undo it.
    const handoff = await generateHandoff(confirmed, project.id, stackWinner.name, acceptedStack)
    const finished = await completeTechStackAndGenerateFeatures(
      {
        projectId: project.id,
        techStackDraft: acceptedStack,
        featureGenerationHandoff: handoff,
        expectedRevision: stackWinner.revision ?? 0,
        expectedWriteRevision: stackWinner.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(finished)
    const lateStackSave = await saveTechStackDraft(
      {
        projectId: project.id,
        techStackDraft: acceptedStack,
        expectedRevision: stackWinner.revision ?? 0,
        expectedWriteRevision: stackWinner.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectFailure(lateStackSave, 'stale')
    const afterLateStack = await readRow(project.id)
    expect(afterLateStack?.planningStage).toBe('features')
    expect(afterLateStack?.featureGenerationHandoff?.operationId).toBe(handoff.operationId)

    // Stack content change invalidates the stale handoff and regresses stage to tech-stack.
    const databaseSelection = acceptedStack.selections.find(
      (selection) => selection.categoryId === 'database',
    )
    expect(databaseSelection).toBeDefined()
    const contentChangedSelections = acceptedStack.selections.map((selection) =>
      selection.categoryId === 'database'
        ? { ...selection, technologyId: 'mysql', rationale: 'Changed database selection.' }
        : selection,
    )
    const revision = computeStackRevision({
      categories: acceptedStack.categories,
      selections: contentChangedSelections,
      customTechnologies: acceptedStack.customTechnologies,
    })
    const changedStackDraft: ProjectTechStackDraft = {
      ...acceptedStack,
      selections: contentChangedSelections,
      stackRevision: revision,
      compatibility: evaluateStackCompatibility({
        ...acceptedStack,
        selections: contentChangedSelections,
        stackRevision: revision,
      }),
    }
    expect(changedStackDraft.stackRevision).not.toBe(acceptedStack.stackRevision)
    const savedChangedStack = await saveTechStackDraft(
      {
        projectId: project.id,
        techStackDraft: changedStackDraft,
        expectedRevision: finished.project.revision ?? 0,
        expectedWriteRevision: finished.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(savedChangedStack)
    expect(savedChangedStack.project.planningStage).toBe('tech-stack')
    expect(savedChangedStack.project.featureGenerationHandoff).toBeNull()
    expect(savedChangedStack.project.techStackWriteRevision).toBe(3)
    expect(savedChangedStack.project.revision).toBe((finished.project.revision ?? 0) + 1)
    const staleHandoffWrite = await completeTechStackAndGenerateFeatures(
      {
        projectId: project.id,
        techStackDraft: acceptedStack,
        featureGenerationHandoff: handoff,
        expectedRevision: finished.project.revision ?? 0,
        expectedWriteRevision: finished.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectFailure(staleHandoffWrite, 'stale')
    const afterStaleHandoff = await readRow(project.id)
    expect(afterStaleHandoff?.planningStage).toBe('tech-stack')
    expect(afterStaleHandoff?.featureGenerationHandoff).toBeNull()

    // Rebuild a fresh features project for rename/archive/delete/workspace-lock races.
    const raceProject = await advanceToFeatures(actorA, 'race')
    const raceId = raceProject.project.id
    const raceStack = raceProject.stackDraft
    const raceHandoff = raceProject.handoff
    const raceDraft = makeCompletableIntegrationDiscoveryDraft({
      ideaText: raceProject.project.description,
      inferredName: raceProject.project.name,
    })

    // Rename versus artifact save: rename first makes the stale snapshot fail.
    const renamed = await renameProject(
      {
        projectId: raceId,
        name: 'Renamed Race Project',
        expectedRevision: raceProject.project.revision ?? 0,
      },
      actorA.request,
    )
    expectOk(renamed)
    const staleAfterRename = await saveDiscoveryDraft(
      {
        projectId: raceId,
        name: raceProject.project.name,
        discoveryDraft: raceDraft,
        expectedRevision: raceProject.project.revision ?? 0,
        expectedWriteRevision: raceProject.project.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectFailure(staleAfterRename, 'stale')
    const afterRename = await readRow(raceId)
    expect(afterRename?.name).toBe('Renamed Race Project')
    expect(afterRename?.discoveryDraft?.ideaText).toBe(raceProject.project.discoveryDraft?.ideaText)

    // Artifact save (metadata unchanged) then rename with same revision succeeds and keeps draft.
    const savedSameRevision = await saveDiscoveryDraft(
      {
        projectId: raceId,
        name: afterRename?.name,
        description: afterRename?.description,
        discoveryDraft: raceDraft,
        expectedRevision: renamed.project.revision ?? 0,
        expectedWriteRevision: renamed.project.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(savedSameRevision)
    expect(savedSameRevision.project.revision).toBe(renamed.project.revision)
    const renamedAfterSave = await renameProject(
      {
        projectId: raceId,
        name: 'Renamed After Save',
        expectedRevision: savedSameRevision.project.revision ?? 0,
      },
      actorA.request,
    )
    expectOk(renamedAfterSave)
    expect(renamedAfterSave.project.discoveryDraft?.analysisSummary).toBe(raceDraft.analysisSummary)

    // Archive versus artifact save: after archive the save is rejected; archive after save preserves draft.
    const archived = await archiveProject(
      {
        projectId: raceId,
        expectedRevision: renamedAfterSave.project.revision ?? 0,
      },
      actorA.request,
    )
    expectOk(archived)
    expect(archived.project.discoveryDraft?.analysisSummary).toBe(raceDraft.analysisSummary)
    expect(archived.project.confirmedDiscovery?.projectId).toBe(raceId)
    expect(archived.project.featureGenerationHandoff?.operationId).toBe(raceHandoff.operationId)
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: raceId,
          techStackDraft: raceStack,
          expectedRevision: archived.project.revision ?? 0,
          expectedWriteRevision: archived.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'archived',
    )
    const restored = await restoreProject(
      {
        projectId: raceId,
        expectedRevision: archived.project.revision ?? 0,
      },
      actorA.request,
    )
    expectOk(restored)

    // Canonical planning cannot advance through legacy metadata-only transitions.
    for (const transition of [
      { type: 'feature-canvas-saved', name: 'Race Feature Project' },
      { type: 'planning-step-saved' },
      { type: 'prd-workspace-saved' },
      { type: 'spec-handoff-committed', name: 'Race Workspace' },
    ]) {
      expectFailure(
        await transitionProjectWorkspace({ projectId: raceId, transition }, actorA.request),
        'invalid-transition',
      )
    }
    const workspaceTransition = await mutatePlanningArtifact(
      {
        projectId: raceId,
        expectedRevision: restored.project.revision,
        mutation: {
          type: 'complete',
          expectedHierarchyRevision: restored.project.featureCanvasState?.hierarchyRevision,
        },
      },
      actorA.request,
    )
    expectOk(workspaceTransition)
    expect(workspaceTransition.project.planningStage).toBe('workspace')
    const prdSave = await transitionProjectWorkspace(
      { projectId: raceId, transition: { type: 'prd-workspace-saved' } },
      actorA.request,
    )
    expectOk(prdSave)
    expect(prdSave.project.planningStage).toBe('workspace')
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId: raceId,
          discoveryDraft: raceDraft,
          expectedRevision: prdSave.project.revision ?? 0,
          expectedWriteRevision: prdSave.project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'planning-locked',
    )
    expectFailure(
      await completeDiscovery(
        {
          projectId: raceId,
          draft: raceDraft,
          expectedRevision: prdSave.project.revision ?? 0,
          expectedWriteRevision: prdSave.project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'planning-locked',
    )
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: raceId,
          techStackDraft: raceStack,
          expectedRevision: prdSave.project.revision ?? 0,
          expectedWriteRevision: prdSave.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'planning-locked',
    )
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          projectId: raceId,
          techStackDraft: raceStack,
          featureGenerationHandoff: raceHandoff,
          expectedRevision: prdSave.project.revision ?? 0,
          expectedWriteRevision: prdSave.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'planning-locked',
    )

    // Deletion versus artifact save: deleted project rejects mutations; row stays soft-deleted.
    const deleteProjectRow = await advanceToFeatures(actorA, 'delete_race')
    const deleteId = deleteProjectRow.project.id
    const deleted = await deleteProject(
      {
        projectId: deleteId,
        expectedRevision: deleteProjectRow.project.revision ?? 0,
      },
      actorA.request,
    )
    expectOk(deleted)
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: deleteId,
          techStackDraft: deleteProjectRow.stackDraft,
          expectedRevision: deleteProjectRow.project.revision ?? 0,
          expectedWriteRevision: deleteProjectRow.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'not-found',
    )
    expectFailure(
      await saveDiscoveryDraft(
        {
          projectId: deleteId,
          discoveryDraft: raceDraft,
          expectedRevision: deleteProjectRow.project.revision ?? 0,
          expectedWriteRevision: deleteProjectRow.project.discoveryWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'not-found',
    )
    const deletedRow = await readRow(deleteId)
    expect(deletedRow?.deletedAt).not.toBeNull()
    expect(deletedRow?.confirmedDiscovery?.projectId).toBe(deleteId)
    expect(deletedRow?.featureGenerationHandoff?.operationId).toBe(
      deleteProjectRow.handoff.operationId,
    )
  })

  it('applies reconfirmation semantics: identical/navigation-only preserves valid stack/handoff, changed requirements invalidate stale state', async () => {
    const { project, confirmed } = await advanceToFeatures(actorA, 'reconfirm')
    const projectId = project.id
    const stackDraft = project.techStackDraft
    const handoff = project.featureGenerationHandoff
    if (!stackDraft || !handoff) throw new Error('Expected completed stack/handoff')

    // Navigation-only change (same content revision) reconfirms without losing features state.
    const baseDraft = project.discoveryDraft
    if (!baseDraft) throw new Error('Expected discovery draft')
    const navigationDraft = {
      ...baseDraft,
      currentQuestionIndex: 1,
      viewMode: 'questions' as const,
    }
    const navigationReconfirm = await completeDiscovery(
      {
        projectId,
        draft: navigationDraft,
        expectedRevision: project.revision ?? 0,
        expectedWriteRevision: project.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(navigationReconfirm)
    expect(navigationReconfirm.project.planningStage).toBe('features')
    expect(navigationReconfirm.project.featureGenerationHandoff?.operationId).toBe(
      handoff.operationId,
    )
    expect(navigationReconfirm.project.techStackDraft?.stackRevision).toBe(stackDraft.stackRevision)
    expect(navigationReconfirm.project.confirmedDiscovery?.analysisSummary).toBe(
      confirmed.analysisSummary,
    )

    // Actual requirement change invalidates the handoff and regresses to tech-stack,
    // while preserving the stale stack draft for the existing refresh workflow.
    const currentBl05 = baseDraft.answers.BL05?.selectedIds[0]
    const bl05Options = ['ease-of-use', 'performance', 'privacy', 'low-cost', 'mobile-experience']
    const nextBl05 = bl05Options.find((id) => id !== currentBl05) ?? 'privacy'
    const requirementChangedDraft: DiscoveryDraft = {
      ...baseDraft,
      answers: {
        ...baseDraft.answers,
        BL05: {
          ...(baseDraft.answers.BL05 ?? createEmptyAnswer('BL05')),
          selectedIds: [nextBl05],
        },
      },
    }
    const reconfirmed = await completeDiscovery(
      {
        projectId,
        draft: requirementChangedDraft,
        expectedRevision: navigationReconfirm.project.revision ?? 0,
        expectedWriteRevision: navigationReconfirm.project.discoveryWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(reconfirmed)
    expect(reconfirmed.project.planningStage).toBe('tech-stack')
    expect(reconfirmed.project.featureGenerationHandoff).toBeNull()
    expect(reconfirmed.project.techStackDraft?.stackRevision).toBe(stackDraft.stackRevision)
    const reconfirmedConfirmed = reconfirmed.project.confirmedDiscovery
    if (!reconfirmedConfirmed) throw new Error('Expected reconfirmed discovery context')
    const newDiscoveryRevision = computeDiscoveryRevision(reconfirmedConfirmed)
    expect(reconfirmed.project.techStackDraft?.discoveryRevision).not.toBe(newDiscoveryRevision)

    // A stale stack write generated from the old Discovery context is rejected even
    // when the caller presents the newest project/write revisions.
    expectFailure(
      await saveTechStackDraft(
        {
          projectId,
          techStackDraft: stackDraft,
          expectedRevision: reconfirmed.project.revision ?? 0,
          expectedWriteRevision: reconfirmed.project.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'stale',
    )

    // A fresh stack draft for the new confirmed requirements can be saved and completed.
    const reconfirmedCanonical = reconfirmed.project.confirmedDiscovery
    if (!reconfirmedCanonical) throw new Error('Expected reconfirmed context')
    const freshStack = makeRecommendedStackDraft(
      reconfirmedCanonical,
      projectId,
      reconfirmed.project.name,
    )
    const savedFresh = await saveTechStackDraft(
      {
        projectId,
        techStackDraft: freshStack,
        expectedRevision: reconfirmed.project.revision ?? 0,
        expectedWriteRevision: reconfirmed.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(savedFresh)
    expect(savedFresh.project.techStackDraft?.discoveryRevision).toBe(newDiscoveryRevision)
    const freshAccepted = savedFresh.project.techStackDraft
    if (!freshAccepted) throw new Error('Expected fresh stack')
    const freshHandoff = await generateHandoff(
      reconfirmedCanonical,
      projectId,
      savedFresh.project.name,
      freshAccepted,
    )
    const freshComplete = await completeTechStackAndGenerateFeatures(
      {
        projectId,
        techStackDraft: freshAccepted,
        featureGenerationHandoff: freshHandoff,
        expectedRevision: savedFresh.project.revision ?? 0,
        expectedWriteRevision: savedFresh.project.techStackWriteRevision ?? 0,
      },
      actorA.request,
    )
    expectOk(freshComplete)
    expect(freshComplete.project.planningStage).toBe('features')
  })

  it('handles legacy advanced P04 project states honestly without fabricating artifacts', async () => {
    const db = getDatabase()
    const workspaceLegacy = await createPlanningProject(actorA, 'legacy_workspace')
    await db
      .update(schema.projects)
      .set({ planningStage: 'workspace', revision: (workspaceLegacy.revision ?? 0) + 1 })
      .where(eq(schema.projects.id, workspaceLegacy.id))
    const loadedWorkspace = await getProject({ projectId: workspaceLegacy.id }, actorA.request)
    expectOk(loadedWorkspace)
    expect(loadedWorkspace.project.planningStage).toBe('workspace')
    expect(loadedWorkspace.project.confirmedDiscovery).toBeNull()
    expect(loadedWorkspace.project.techStackDraft).toBeNull()
    expect(loadedWorkspace.project.featureGenerationHandoff).toBeNull()
    expect(loadedWorkspace.project.mainPreview.kind).toBe('prd')

    // Existing legacy workspace projects can continue deferred workspace saves.
    const prdSave = await transitionProjectWorkspace(
      { projectId: workspaceLegacy.id, transition: { type: 'prd-workspace-saved' } },
      actorA.request,
    )
    expectOk(prdSave)
    expect(prdSave.project.planningStage).toBe('workspace')
    const workspaceSave = await transitionProjectWorkspace(
      { projectId: workspaceLegacy.id, transition: { type: 'workspace-saved' } },
      actorA.request,
    )
    expectOk(workspaceSave)

    // Legacy features project without stack/handoff is displayed honestly and cannot
    // use later-stage transitions until the canonical P05 chain is completed.
    const featuresLegacy = await createPlanningProject(actorA, 'legacy_features')
    await db
      .update(schema.projects)
      .set({ planningStage: 'features', revision: (featuresLegacy.revision ?? 0) + 1 })
      .where(eq(schema.projects.id, featuresLegacy.id))
    const loadedFeatures = await getProject({ projectId: featuresLegacy.id }, actorA.request)
    expectOk(loadedFeatures)
    expect(loadedFeatures.project.planningStage).toBe('features')
    expect(loadedFeatures.project.confirmedDiscovery).toBeNull()
    expect(loadedFeatures.project.techStackDraft).toBeNull()
    expect(loadedFeatures.project.featureGenerationHandoff).toBeNull()
    expectFailure(
      await transitionProjectWorkspace(
        {
          projectId: featuresLegacy.id,
          transition: { type: 'feature-canvas-saved', name: 'Legacy Bypass' },
        },
        actorA.request,
      ),
      'invalid-transition',
    )
    expectFailure(
      await transitionProjectWorkspace(
        {
          projectId: featuresLegacy.id,
          transition: { type: 'spec-handoff-committed', name: 'Legacy Bypass' },
        },
        actorA.request,
      ),
      'invalid-transition',
    )

    // A legacy tech-stack row without confirmed context cannot save Tech Stack.
    const stackLegacy = await createPlanningProject(actorA, 'legacy_stack')
    await db
      .update(schema.projects)
      .set({ planningStage: 'tech-stack', revision: (stackLegacy.revision ?? 0) + 1 })
      .where(eq(schema.projects.id, stackLegacy.id))
    const fakeConfirmed = {
      projectId: stackLegacy.id,
      projectName: stackLegacy.name,
      ideaText: stackLegacy.description,
      categoryKey: 'generic' as const,
      analysisSummary: 'Summary',
      items: [],
      resolvedConflictIds: [],
      confirmedAt: new Date().toISOString(),
    }
    const legacyStackDraft = makeRecommendedStackDraft(
      fakeConfirmed,
      stackLegacy.id,
      stackLegacy.name,
    )
    expectFailure(
      await saveTechStackDraft(
        {
          projectId: stackLegacy.id,
          techStackDraft: legacyStackDraft,
          expectedRevision: (stackLegacy.revision ?? 0) + 1,
          expectedWriteRevision: 0,
        },
        actorA.request,
      ),
      'invalid-transition',
    )
  })

  it('reuses an accepted Scope and fences features-stage regeneration by canvas write revision', async () => {
    const { project, stackDraft } = await advanceToFeatures(actorA, 'r02_scope')
    const projectId = project.id
    const db = getDatabase()
    const enqueue = async () => 'job_r02_scope'

    // Re-clicking Generate Scope against a current accepted Scope must not
    // register a provider operation.
    const reused = await startFeatureGenerationForAccount(
      actorA.accountId,
      {
        projectId,
        operationId: globalThis.crypto.randomUUID(),
        expectedStackWriteRevision: project.techStackWriteRevision ?? 0,
      },
      undefined,
      enqueue,
    )
    expect(reused).toMatchObject({ ok: true, reused: true })

    // A real layout save advances the canvas write revision through the
    // canonical artifact boundary.
    const [beforeLayoutSave] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
    if (!beforeLayoutSave?.featureCanvasState) throw new Error('Expected accepted canvas')
    const layoutSaved = await mutatePlanningArtifact(
      {
        projectId,
        expectedRevision: beforeLayoutSave.featureCanvasState.writeRevision ?? 0,
        mutation: {
          type: 'feature',
          state: {
            ...beforeLayoutSave.featureCanvasState,
            viewport: { x: 12, y: 24, zoom: 1 },
          },
        },
      },
      actorA.request,
    )
    expectOk(layoutSaved)

    // Simulate an accepted canvas whose source context drifted so regeneration
    // is legitimate. The project stays at `features`; the generation source
    // must be accepted instead of failing as an invalid request.
    const [beforeDrift] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
    if (!beforeDrift?.featureCanvasState) throw new Error('Expected accepted canvas')
    await db
      .update(schema.projects)
      .set({
        featureCanvasState: { ...beforeDrift.featureCanvasState, stackRevision: 'stale_stack' },
      })
      .where(eq(schema.projects.id, projectId))

    const firstStart = await startFeatureGenerationForAccount(
      actorA.accountId,
      {
        projectId,
        operationId: globalThis.crypto.randomUUID(),
        expectedStackWriteRevision: beforeDrift.techStackWriteRevision ?? 0,
      },
      undefined,
      enqueue,
    )
    if (!firstStart.ok || firstStart.reused) {
      throw new Error(`Expected regeneration registration: ${JSON.stringify(firstStart)}`)
    }
    const operationId = firstStart.operationId
    expect(operationId).not.toBe(beforeDrift.featureGenerationHandoff?.operationId)

    // A second tab with a different requested id converges on the same
    // operation instead of starting a duplicate provider execution.
    const duplicateStart = await startFeatureGenerationForAccount(
      actorA.accountId,
      {
        projectId,
        operationId: globalThis.crypto.randomUUID(),
        expectedStackWriteRevision: beforeDrift.techStackWriteRevision ?? 0,
      },
      undefined,
      enqueue,
    )
    expect(duplicateStart).toEqual({ ok: true, operationId })

    const operationRow = await getOperationById(operationId)
    if (!operationRow) throw new Error('Expected registered operation')
    expect(operationRow.executableInput).toMatchObject({
      expectedCanvasWriteRevision: beforeDrift.featureCanvasState.writeRevision,
    })

    if (!beforeDrift.confirmedDiscovery) throw new Error('Expected confirmed discovery')
    const handoff = await mockTechStackService.generateFeatures({
      projectId,
      projectName: beforeDrift.name,
      confirmedDiscovery: beforeDrift.confirmedDiscovery,
      draft: stackDraft,
      operationId,
      delayMs: 0,
    })
    await db
      .update(schema.executionOperations)
      .set({
        status: 'succeeded',
        result: { operationType: 'tech-stack.generate-features', result: handoff },
        completedAt: new Date(),
        executionOwner: null,
        leaseExpiresAt: null,
      })
      .where(eq(schema.executionOperations.id, operationId))

    // Newer Scope work after registration advances the canvas write revision.
    const [beforeLayout] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
    if (!beforeLayout?.featureCanvasState) throw new Error('Expected accepted canvas')
    await db
      .update(schema.projects)
      .set({
        featureCanvasState: {
          ...beforeLayout.featureCanvasState,
          writeRevision: (beforeLayout.featureCanvasState.writeRevision ?? 0) + 1,
        },
      })
      .where(eq(schema.projects.id, projectId))
    const [afterLayout] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
    if (!afterLayout?.featureCanvasState) throw new Error('Expected accepted canvas')

    // The captured canvas write revision no longer matches, so acceptance must
    // reject the generation rather than overwrite newer Scope work.
    if (!afterLayout.techStackDraft) throw new Error('Expected saved Tech Stack')
    expectFailure(
      await completeTechStackAndGenerateFeatures(
        {
          projectId,
          techStackDraft: afterLayout.techStackDraft,
          featureGenerationHandoff: handoff,
          expectedRevision: afterLayout.revision ?? 0,
          expectedWriteRevision: afterLayout.techStackWriteRevision ?? 0,
        },
        actorA.request,
      ),
      'stale',
    )
    expect(afterLayout.featureCanvasState.writeRevision).toBe(
      (beforeLayout.featureCanvasState.writeRevision ?? 0) + 1,
    )
  })
})

function computeDiscoveryRevisionFromDraft(draft: DiscoveryDraft): string {
  const confirmed = buildConfirmedDiscoveryContext({
    projectId: 'proj_digest',
    projectName: 'Digest',
    draft,
  })
  return computeDiscoveryRevision(confirmed)
}
