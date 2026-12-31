import { describe, expect, it } from 'vitest'
import {
  buildGenerationCompletion,
  buildGenerationStartMessages,
  createAcGenerationContext,
  createBuildGenerationContext,
  createDesignGenerationContext,
  createSpecGenerationContext,
  resolveCommittedArtifactRevision,
} from '@/features/generation/domain/generation-conversation'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { resolveDesignDirection } from '@/features/design/domain/design-generation'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { resolveProjectAssistantGenerationKind } from '@/features/project-assistant/domain/project-assistant'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import type { InitialPrdHandoff } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectDesignGenerationResult } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import type { TaskGenerationResult } from '@/schemas/task'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'

function createConversationProject(): ProjectRecord {
  const [fixture] = createSourceProjectFixtures('owner-r1')
  if (!fixture) throw new Error('Expected Fintrack fixture.')
  const confirmedDiscovery: ConfirmedDiscoveryContext = {
    projectId: fixture.id,
    projectName: fixture.name,
    ideaText: fixture.description,
    categoryKey: 'finance-fintrack',
    analysisSummary: 'Track expenses and monthly budgets.',
    items: [
      {
        questionId: 'BL01',
        code: 'BL01',
        sectionTitle: 'Project basics',
        prompt: 'Who are you building this for, and what problem do they face?',
        displayValue: 'Individuals and freelancers tracking personal spending',
        rawAnswer: {
          questionId: 'BL01',
          selectedIds: [],
          otherSelected: false,
          otherText: '',
          customItems: [],
          freeText: '',
          uncertain: false,
          optionalDeclined: false,
        },
      },
      {
        questionId: 'BL05',
        code: 'BL05',
        sectionTitle: 'Project basics',
        prompt: 'What matters most for your first release?',
        displayValue: 'Privacy and ease of use',
        rawAnswer: {
          questionId: 'BL05',
          selectedIds: [],
          otherSelected: false,
          otherText: '',
          customItems: [],
          freeText: '',
          uncertain: false,
          optionalDeclined: false,
        },
      },
    ],
    confirmedAt: '2026-12-01T00:00:00.000Z',
  }
  const baseline = buildRecommendedBaseline({
    projectName: fixture.name,
    confirmedDiscovery,
    mode: 'complete',
  })
  const techStackDraft = createDraftFromBaseline({ projectId: fixture.id, baseline })
  const featureCanvasState = fixture.featureCanvasState
    ? {
        ...fixture.featureCanvasState,
        scopeExclusions: [
          {
            id: 'exclude_open_banking',
            title: 'Open banking sync',
            reason: 'Excluded from the first release',
            branchNodes: [],
            branchPositions: {},
          },
        ],
      }
    : undefined
  return {
    ...fixture,
    confirmedDiscovery,
    techStackDraft,
    featureCanvasState,
  }
}

function createAcResult(project: ProjectRecord): {
  documentRevision: string
  result: AcceptanceCriteriaGenerationResult
} {
  const initialized = initializePrdWorkspaceFromProject(project)
  if (!initialized.ok) throw new Error(initialized.error)
  const document = initialized.state.document
  return {
    documentRevision: document.documentRevision,
    result: {
      operationId: 'op_ac_r1',
      projectId: project.id,
      projectName: project.name,
      sourcePrdRevision: document.documentRevision,
      sourceMeaningfulPrdRevision: document.meaningfulRevision,
      sourceFeatureRevision: project.featureCanvasState?.hierarchyRevision ?? '',
      criteria: [
        {
          id: 'AC-1',
          featureId: 'feat_add_tx',
          moduleTitle: 'Transactions',
          sourceRequirementIds: ['sec_transaction_management'],
          title: 'Record a valid expense',
          givenText: 'The user is signed in.',
          whenText: 'A valid expense is submitted.',
          thenText: 'The transaction is saved.',
          additionalConditions: [],
          scenarioType: 'happy-path',
        },
        {
          id: 'AC-2',
          featureId: 'feat_add_tx',
          moduleTitle: 'Transactions',
          sourceRequirementIds: ['sec_transaction_management'],
          title: 'Reject a zero-amount expense',
          givenText: 'The user is signed in.',
          whenText: 'An expense with amount zero is submitted.',
          thenText: 'Validation blocks the submission.',
          additionalConditions: [],
          scenarioType: 'validation',
        },
      ],
      generatedAt: '2026-12-01T00:05:00.000Z',
    },
  }
}

describe('generation conversation context', () => {
  it('keeps the visible Spec prompt concise while preserving structured project context', () => {
    const project = createConversationProject()
    const canvasState = project.featureCanvasState
    if (!canvasState) throw new Error('Expected feature canvas state.')
    const context = createSpecGenerationContext(project, canvasState)
    const start = buildGenerationStartMessages(context)

    expect(start.instruction).toBe(
      'Create the Spec from this project’s saved planning context. Preserve confirmed decisions and scope, use a structure that fits the product, and do not add unconfirmed requirements.',
    )
    expect(start.preparation).toBe('')
    expect(start.instruction).not.toContain('Fintrack')
    expect(start.instruction).not.toContain('Record transactions')
    expect(start.instruction).not.toContain('React')
    expect(start.instruction).not.toContain('PostgreSQL')
    expect(start.instruction).not.toContain('Open banking sync')
    // The structured context still carries the canonical project details.
    expect(context.featureTitles).toContain('Record transactions')
    expect(context.stack).toContain('React')
    expect(context.stack).toContain('PostgreSQL')
    expect(context.exclusions.some((item) => item.includes('Open banking sync'))).toBe(true)
  })

  it('keeps AC, Design, and Build prompts concise and artifact-specific', () => {
    const base = createConversationProject()
    const initialized = initializePrdWorkspaceFromProject(base)
    if (!initialized.ok) throw new Error(initialized.error)
    const project: ProjectRecord = { ...base, prdWorkspaceState: initialized.state }
    const { result } = createAcResult(project)
    const acWorkspace = createAcWorkspaceFromGeneration(
      project.id,
      result,
      undefined,
      project.featureCanvasState?.nodes ?? [],
    )

    const acStart = buildGenerationStartMessages(
      createAcGenerationContext(project, initialized.state),
    )
    expect(acStart.instruction).toContain('acceptance criteria')
    expect(acStart.instruction).toContain('positive and failure cases')
    expect(acStart.instruction).not.toContain('Account management')
    expect(acStart.instruction).not.toContain('Transaction management')
    expect(acStart.preparation).toBe('')

    const direction = resolveDesignDirection(project)
    const designStart = buildGenerationStartMessages(
      createDesignGenerationContext(project, initialized.state.document, acWorkspace),
    )
    expect(designStart.instruction).toContain('design')
    expect(designStart.instruction).not.toContain('Record transactions')
    expect(designStart.instruction).not.toContain('Record a valid expense')
    expect(designStart.instruction).not.toContain(direction.designSystemPreset)
    expect(designStart.preparation).toBe('')

    const buildStart = buildGenerationStartMessages(
      createBuildGenerationContext(project, initialized.state.document, acWorkspace),
    )
    expect(buildStart.instruction).toContain('build plan')
    expect(buildStart.instruction).toContain('phases, tasks, dependencies, and priorities')
    expect(buildStart.instruction).not.toContain('Transaction management')
    expect(buildStart.instruction).not.toContain('Record transactions')
    expect(buildStart.preparation).toBe('')
    for (const start of [acStart, designStart, buildStart]) {
      expect(start.instruction.length).toBeLessThan(240)
      expect(start.instruction).not.toContain('\n')
    }
  })
})

describe('generation completion and artifact card eligibility', () => {
  it('returns null revisions for uncommitted artifacts', () => {
    const base = createConversationProject()
    const uncommitted: ProjectRecord = {
      ...base,
      planningStage: 'features',
      initialPrdHandoff: null,
      prdWorkspaceState: null,
      acceptanceCriteriaGenerationResult: null,
      acWorkspaceState: null,
      designGenerationResult: null,
      taskGenerationResult: null,
      taskWorkspaceState: null,
    }
    expect(resolveCommittedArtifactRevision(uncommitted, 'prd')).toBeNull()
    expect(resolveCommittedArtifactRevision(uncommitted, 'ac')).toBeNull()
    expect(resolveCommittedArtifactRevision(uncommitted, 'design')).toBeNull()
    expect(resolveCommittedArtifactRevision(uncommitted, 'tasks')).toBeNull()
  })

  it('publishes completion content and revision only for committed artifacts', () => {
    const base = createConversationProject()
    const initialized = initializePrdWorkspaceFromProject(base)
    if (!initialized.ok) throw new Error(initialized.error)
    const canvasState = base.featureCanvasState
    if (!canvasState) throw new Error('Expected feature canvas state.')
    const specHandoff: InitialPrdHandoff = {
      operationId: 'op_prd_r1',
      projectId: base.id,
      projectName: base.name,
      hierarchyRevision: canvasState.hierarchyRevision,
      discoveryRevision: canvasState.discoveryRevision,
      stackRevision: canvasState.stackRevision,
      status: 'ready',
      summary: 'Fintrack specification from confirmed scope.',
      sections: [
        {
          id: 'sec_overview',
          heading: '1. Product overview',
          content: 'Overview content.',
          featureIds: [],
        },
        {
          id: 'sec_requirements',
          heading: '2. Requirements',
          content: 'Requirement content.',
          featureIds: ['feat_add_tx'],
        },
      ],
      featureTraceability: canvasState.nodes
        .filter((node) => node.kind === 'feature')
        .map((node) => ({
          featureId: node.id,
          moduleId: node.parentId,
          title: node.title,
          priority: node.priority,
        })),
      scopeExclusions: [
        {
          id: 'exclude_open_banking',
          title: 'Open banking sync',
          reason: 'Excluded from the first release',
        },
      ],
      generatedAt: '2026-12-01T00:02:00.000Z',
    }
    const committedSpecProject: ProjectRecord = { ...base, initialPrdHandoff: specHandoff }
    const committedSpecState = initializePrdWorkspaceFromProject(committedSpecProject)
    if (!committedSpecState.ok) throw new Error(committedSpecState.error)
    const { result } = createAcResult(base)
    const acWorkspace = createAcWorkspaceFromGeneration(
      base.id,
      result,
      undefined,
      base.featureCanvasState?.nodes ?? [],
    )
    const designDirection = resolveDesignDirection(base)
    const designArtifact: ProjectDesignGenerationResult = {
      id: `design_${base.id}_r1`,
      projectId: base.id,
      versionId: 'designver_r1_1',
      sourceReferences: {
        specificationVersionId: initialized.state.document.documentRevision,
        acceptanceCriteriaVersionId: acWorkspace.revision,
      },
      designDirection,
      screens: [
        {
          id: 'screen_transactions',
          name: 'Transactions',
          featureIds: ['feat_add_tx'],
          acceptanceCriterionIds: ['AC-1', 'AC-2'],
          screenType: 'application',
          viewport: { width: 1440, height: 900 },
          createdAt: '2026-12-01T00:10:00.000Z',
          updatedAt: '2026-12-01T00:10:00.000Z',
        },
      ],
      createdAt: '2026-12-01T00:10:00.000Z',
      updatedAt: '2026-12-01T00:10:00.000Z',
    }
    const taskResult: TaskGenerationResult = {
      operationId: 'op_tasks_r1',
      projectId: base.id,
      sourcePrdRevision: initialized.state.document.documentRevision,
      sourceAcRevision: acWorkspace.revision,
      sourceFeatureRevision: base.featureCanvasState?.hierarchyRevision ?? '',
      sourceStackRevision: base.techStackDraft?.stackRevision ?? '',
      sourceDesignRevision: designArtifact.versionId,
      phases: [
        { id: 'phase-1', order: 1, title: 'Foundation' },
        { id: 'phase-2', order: 2, title: 'Transactions' },
      ],
      tasks: [
        {
          id: 'task_1',
          displayId: 'T-001',
          title: 'Set up the project',
          description: 'Prepare the baseline application.',
          groupId: 'foundation',
          phaseId: 'phase-1',
          featureIds: [],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: [],
          status: 'To do',
          priority: 'high',
        },
        {
          id: 'task_2',
          displayId: 'T-002',
          title: 'Record expenses',
          description: 'Implement expense recording.',
          groupId: 'product-features',
          phaseId: 'phase-2',
          featureIds: ['feat_add_tx'],
          sourceRequirementIds: ['sec_transaction_management'],
          sourceCriterionIds: ['AC-1'],
          prerequisiteTaskIds: ['task_1'],
          status: 'To do',
          priority: 'medium',
        },
      ],
      generatedAt: '2026-12-01T00:15:00.000Z',
    }
    const committed: ProjectRecord = {
      ...base,
      planningStage: 'workspace',
      initialPrdHandoff: specHandoff,
      prdWorkspaceState: committedSpecState.state,
      acceptanceCriteriaGenerationResult: result,
      acWorkspaceState: acWorkspace,
      designGenerationResult: designArtifact,
      taskGenerationResult: taskResult,
      taskWorkspaceState: initializeTaskWorkspace(base.id, taskResult),
    }

    const specContext = createSpecGenerationContext(base, canvasState)
    const specCompletion = buildGenerationCompletion(specContext, committed)
    expect(specCompletion?.artifactRevision).toBe(
      resolveCommittedArtifactRevision(committed, 'prd'),
    )
    expect(specCompletion?.content).toContain('Fintrack specification from confirmed scope.')
    expect(specCompletion?.content).toContain('\n\n- ')
    expect(specCompletion?.content).toContain('**Product overview**')
    expect(specCompletion?.content).toContain('**Open banking sync**')

    const acCompletion = buildGenerationCompletion(
      createAcGenerationContext(base, initialized.state),
      committed,
    )
    expect(acCompletion?.artifactRevision).toBe(acWorkspace.revision)
    expect(acCompletion?.content).toContain('acceptance criteria accepted for Fintrack')
    expect(acCompletion?.content).toContain('\n\n- ')
    expect(acCompletion?.content).toContain('**Record a valid expense**')
    expect(acCompletion?.content).toContain('positive')

    const designCompletion = buildGenerationCompletion(
      createDesignGenerationContext(base, initialized.state.document, acWorkspace),
      committed,
    )
    expect(designCompletion?.artifactRevision).toBe(designArtifact.versionId)
    expect(designCompletion?.content).toContain('screen accepted for Fintrack')
    expect(designCompletion?.content).toContain('\n\n- ')
    expect(designCompletion?.content).toContain('**Transactions**')
    // Internal preset ids are never shown, and an automatic direction is not a chosen preset.
    expect(designDirection.source).toBe('deterministic-default')
    expect(designCompletion?.content).not.toContain(designDirection.designSystemPreset)
    expect(designCompletion?.content).toContain('an **automatic** visual direction')
    const chosen = buildGenerationCompletion(
      createDesignGenerationContext(base, initialized.state.document, acWorkspace),
      {
        ...committed,
        designGenerationResult: {
          ...designArtifact,
          designDirection: {
            ...designDirection,
            source: 'selected',
            designSystemPreset: 'finance-steady',
          },
        },
      },
    )
    expect(chosen?.content).toContain('the **Finance** design system')

    const taskCompletion = buildGenerationCompletion(
      createBuildGenerationContext(base, initialized.state.document, acWorkspace),
      committed,
    )
    expect(taskCompletion?.artifactRevision).toBe('plan-1')
    expect(taskCompletion?.content).toContain('Build plan accepted for Fintrack')
    expect(taskCompletion?.content).toContain('into 2 phases')
    expect(taskCompletion?.content).toContain('\n\n- ')
    expect(taskCompletion?.content).toContain('**Foundation:**')
    expect(taskCompletion?.content).toContain('**Transactions:**')

    expect(
      buildGenerationCompletion(specContext, {
        ...committed,
        planningStage: 'features',
        initialPrdHandoff: null,
        prdWorkspaceState: null,
      }),
    ).toBeNull()
  })

  it('maps legacy generation activity metadata to structured kinds', () => {
    expect(
      resolveProjectAssistantGenerationKind({
        id: 'legacy_start',
        role: 'assistant',
        content: 'Generate the Spec from the confirmed project scope.',
        createdAt: '2026-12-01T00:00:00.000Z',
        generationOperationId: 'op_legacy',
        generationPhase: 'start',
      }),
    ).toBe('preparation')
    expect(
      resolveProjectAssistantGenerationKind({
        id: 'legacy_complete',
        role: 'assistant',
        content: 'Spec generated.',
        createdAt: '2026-12-01T00:00:00.000Z',
        generationOperationId: 'op_legacy',
        generationPhase: 'complete',
      }),
    ).toBe('completion')
  })
})
