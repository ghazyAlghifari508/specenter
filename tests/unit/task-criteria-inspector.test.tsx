// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { TaskInspector } from '@/features/tasks/components/task-inspector'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { getCommittedCriteria, resolveTaskCriteria } from '@/features/tasks/domain/task-criteria'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import type { AcceptanceCriterion } from '@/schemas/ac'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { createMockTaskGenerationService } from '@/services/mock/task-generation'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const NOW = '2026-12-14T00:00:00.000Z'
const PROJECT_ID = 'proj_r392'

function makeCriterion(
  overrides: Partial<AcceptanceCriterion> & { id: string },
): AcceptanceCriterion {
  return {
    displayId: 'AC-001',
    projectId: PROJECT_ID,
    featureId: 'feat_transactions',
    moduleTitle: 'Transactions',
    sourceRequirementIds: ['sec_transactions'],
    title: `Criterion ${overrides.id}`,
    givenText: '',
    whenText: '',
    thenText: '',
    additionalConditions: [],
    scenarioType: null,
    sourcePrdRevision: null,
    order: 0,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

const scenarioCriterion = makeCriterion({
  id: 'crit_amount',
  displayId: 'AC-001',
  title: 'Valid transaction amount',
  criterionKind: 'scenario',
  givenText: 'The user is creating a transaction.',
  whenText: 'The user submits the form.',
  thenText: 'The transaction is not saved when the amount is invalid.',
  additionalConditions: [{ id: 'cond_1', phase: 'when', text: 'the amount is zero or negative' }],
  details: [
    { kind: 'paragraph', text: 'Amounts are stored as integer minor units.' },
    {
      kind: 'table',
      caption: null,
      headers: ['Input', 'Outcome'],
      rows: [
        ['0', 'Rejected'],
        ['10.00', 'Saved'],
      ],
    },
  ],
  order: 1,
})

const ruleCriterion = makeCriterion({
  id: 'crit_category',
  displayId: 'AC-002',
  title: 'Required transaction category',
  criterionKind: 'rule',
  statement: 'A transaction category must be selected before saving.',
  order: 0,
})

const transactionNodes: FeatureHierarchyNode[] = [
  {
    id: 'project_root',
    kind: 'project',
    parentId: null,
    title: 'P',
    description: '',
    priority: null,
    order: 0,
  },
  {
    id: 'module_m',
    kind: 'module',
    parentId: 'project_root',
    title: 'Transactions',
    description: '',
    priority: null,
    order: 0,
  },
  {
    id: 'feat_transactions',
    kind: 'feature',
    parentId: 'module_m',
    title: 'Add transaction',
    description: 'Record transactions.',
    priority: 'must-have',
    order: 0,
  },
]

function makeWorkspace() {
  return initializeTaskWorkspace(
    PROJECT_ID,
    {
      operationId: 'op_r392',
      projectId: PROJECT_ID,
      sourcePrdRevision: 'prd-1',
      sourceAcRevision: 'ac-1',
      sourceFeatureRevision: 'features-1',
      sourceStackRevision: 'stack-1',
      generatedAt: NOW,
      tasks: [
        {
          id: 'task_form',
          displayId: 'T-014',
          title: 'Build transaction form',
          description: 'Build the transaction form UI.',
          groupId: 'product-features',
          featureIds: ['feat_transactions'],
          sourceRequirementIds: ['sec_transactions'],
          sourceCriterionIds: ['crit_amount', 'crit_category', 'crit_amount', 'crit_gone'],
          prerequisiteTaskIds: [],
          status: 'To do',
        },
        {
          id: 'task_foundation',
          displayId: 'T-001',
          title: 'Initialize application',
          description: 'Set up the project structure.',
          groupId: 'foundation',
          featureIds: [],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: [],
          status: 'To do',
        },
      ],
    },
    NOW,
  )
}

describe('R39.2 canonical criterion resolution', () => {
  it('resolves by canonical id in document order, deduplicates, and reports missing ids', () => {
    const resolution = resolveTaskCriteria(
      { sourceCriterionIds: ['crit_amount', 'crit_category', 'crit_amount', 'crit_gone'] },
      [scenarioCriterion, ruleCriterion],
      PROJECT_ID,
    )

    expect(resolution.status).toBe('ready')
    expect(resolution.referencedCriterionIds).toEqual(['crit_amount', 'crit_category', 'crit_gone'])
    // Canonical document order (rule order 0 before scenario order 1), not reference order.
    expect(resolution.criteria.map((criterion) => criterion.id)).toEqual([
      'crit_category',
      'crit_amount',
    ])
    expect(resolution.missingCriterionIds).toEqual(['crit_gone'])
  })

  it('never resolves by display id and isolates criteria to the current project', () => {
    const byDisplayId = resolveTaskCriteria(
      { sourceCriterionIds: ['AC-001'] },
      [scenarioCriterion],
      PROJECT_ID,
    )
    expect(byDisplayId.criteria).toEqual([])
    expect(byDisplayId.missingCriterionIds).toEqual(['AC-001'])

    const otherProject = makeCriterion({ id: 'crit_amount', projectId: 'proj_other' })
    const isolated = resolveTaskCriteria(
      { sourceCriterionIds: ['crit_amount'] },
      [otherProject],
      PROJECT_ID,
    )
    expect(isolated.criteria).toEqual([])
    expect(isolated.missingCriterionIds).toEqual(['crit_amount'])
  })

  it('distinguishes an unavailable source from missing references', () => {
    const resolution = resolveTaskCriteria(
      { sourceCriterionIds: ['crit_amount'] },
      undefined,
      PROJECT_ID,
    )
    expect(resolution.status).toBe('unavailable')
    expect(resolution.missingCriterionIds).toEqual([])
    expect(resolution.referencedCriterionIds).toEqual(['crit_amount'])
  })

  it('committed criteria prefer the AC workspace and reuse generation initialization for legacy projects', () => {
    const [fixture] = createSourceProjectFixtures('owner_r392')
    const baseProject: ProjectRecord = { ...fixture!, id: PROJECT_ID }
    const generation: AcceptanceCriteriaGenerationResult = {
      operationId: 'op_ac_r392',
      projectId: PROJECT_ID,
      projectName: 'P',
      sourcePrdRevision: 'prd-1',
      sourceMeaningfulPrdRevision: 'prd-1',
      sourceFeatureRevision: 'feat-1',
      generatedAt: NOW,
      criteria: [
        {
          id: 'crit_seeded',
          displayId: 'AC-777',
          featureId: 'feat_transactions',
          moduleTitle: 'Transactions',
          sourceRequirementIds: ['sec_transactions'],
          title: 'Seeded criterion',
          givenText: 'Given',
          whenText: 'When',
          thenText: 'Then',
          additionalConditions: [],
          scenarioType: 'happy-path',
          order: 0,
        },
      ],
    }

    const legacy = getCommittedCriteria(
      { ...baseProject, acWorkspaceState: null, acceptanceCriteriaGenerationResult: generation },
      transactionNodes,
    )
    expect(legacy?.map((criterion) => criterion.id)).toEqual(['crit_seeded'])

    const committed = createAcWorkspaceFromGeneration(PROJECT_ID, generation, NOW, transactionNodes)
    const preferred = getCommittedCriteria(
      {
        ...baseProject,
        acWorkspaceState: committed,
        acceptanceCriteriaGenerationResult: generation,
      },
      transactionNodes,
    )
    expect(preferred?.map((criterion) => criterion.id)).toEqual(['crit_seeded'])
    expect(
      getCommittedCriteria(
        { ...baseProject, acWorkspaceState: null, acceptanceCriteriaGenerationResult: null },
        transactionNodes,
      ),
    ).toBeUndefined()
  })

  it('task generation stores canonical criterion ids, never display ids', async () => {
    const [fixture] = createSourceProjectFixtures('owner_r392')
    const criterion = makeCriterion({
      id: 'crit_canonical_1',
      displayId: 'AC-777',
      title: 'Record a transaction',
      criterionKind: 'scenario',
      scenarioType: 'happy-path',
      givenText: 'A signed-in user opens the form',
      whenText: 'A valid transaction is submitted',
      thenText: 'The transaction is stored',
      order: 0,
    })
    const workspace = {
      ...createAcWorkspaceFromGeneration(
        PROJECT_ID,
        {
          operationId: 'op_ac_r392',
          projectId: PROJECT_ID,
          projectName: 'P',
          sourcePrdRevision: 'prd-1',
          sourceMeaningfulPrdRevision: 'prd-1',
          sourceFeatureRevision: 'feat-1',
          generatedAt: NOW,
          criteria: [
            {
              id: criterion.id,
              displayId: criterion.displayId,
              featureId: criterion.featureId,
              moduleTitle: criterion.moduleTitle,
              sourceRequirementIds: criterion.sourceRequirementIds,
              title: criterion.title,
              criterionKind: 'scenario',
              givenText: criterion.givenText,
              whenText: criterion.whenText,
              thenText: criterion.thenText,
              additionalConditions: [],
              scenarioType: 'happy-path',
              order: 0,
            },
          ],
        },
        NOW,
        transactionNodes,
      ),
      criteria: [criterion],
    }
    const project: ProjectRecord = {
      ...fixture!,
      id: PROJECT_ID,
      featureCanvasState: {
        projectId: PROJECT_ID,
        hierarchyRevision: 'feat-1',
        discoveryRevision: 'disc-1',
        stackRevision: 'stack-1',
        nodes: transactionNodes,
        positions: {},
        hasInitialLayout: false,
        collapsedIds: [],
        scopeExclusions: [],
        updatedAt: NOW,
      },
      prdWorkspaceState: {
        document: {
          id: 'prd_r392',
          projectId: PROJECT_ID,
          documentRevision: 'prd-1',
          meaningfulRevision: 'prd-1',
          content: { type: 'doc', content: [] },
          sectionMappings: [],
          sourceDiscoveryRevision: 'disc-1',
          sourceStackRevision: 'stack-1',
          sourceFeatureRevision: 'feat-1',
          updatedAt: NOW,
        },
        versions: [],
        conversations: [],
        activeConversationId: 'conv_prd',
      },
      acWorkspaceState: workspace,
      taskGenerationResult: null,
    }

    const generated = await createMockTaskGenerationService().generateTasks({
      project,
      workspace,
      operationId: 'task_op_r392',
      projectId: PROJECT_ID,
      sourcePrdRevision: 'prd-1',
      sourceAcRevision: workspace.revision,
      sourceFeatureRevision: 'feat-1',
      sourceStackRevision: 'stack-1',
      delayMs: 0,
    })

    const featureTasks = generated.tasks.filter((task) =>
      task.featureIds.includes('feat_transactions'),
    )
    expect(featureTasks.length).toBeGreaterThan(0)
    for (const task of featureTasks) {
      expect(task.sourceCriterionIds).toContain('crit_canonical_1')
      expect(task.sourceCriterionIds).not.toContain('AC-777')
    }
  })
})

describe('R39.2 TaskInspector Criteria tab', () => {
  let container: HTMLDivElement
  let root: Root
  const onNavigateRequirement = vi.fn()
  const onEditWithAI = vi.fn()

  function renderInspector(criteria?: readonly AcceptanceCriterion[]) {
    act(() => {
      root.render(
        <TaskInspector
          onEditWithAI={onEditWithAI}
          onNavigateRequirement={onNavigateRequirement}
          onClose={() => useTaskWorkspaceStore.getState().selectTask(null)}
          acceptanceCriteria={criteria}
          criteriaProjectId={PROJECT_ID}
        />,
      )
    })
  }

  function tabByLabel(label: string) {
    return Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((tab) =>
      tab.textContent?.includes(label),
    )
  }

  function clickTab(label: string) {
    const tab = tabByLabel(label)
    expect(tab, `tab ${label}`).toBeTruthy()
    act(() => {
      tab!.click()
    })
  }

  function viewCriterionButtons() {
    return Array.from(container.querySelectorAll<HTMLButtonElement>('button')).filter((button) =>
      button.textContent?.includes('View criterion'),
    )
  }

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    onNavigateRequirement.mockClear()
    onEditWithAI.mockClear()
    useTaskWorkspaceStore.getState().resetTaskStore()
    act(() => {
      useTaskWorkspaceStore.getState().initializeProjectTasks(PROJECT_ID, makeWorkspace())
      useTaskWorkspaceStore.getState().selectTask('task_form')
    })
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    useTaskWorkspaceStore.getState().resetTaskStore()
  })

  it('defaults to Details without bare criterion IDs, keeping requirement and capability references', () => {
    renderInspector([scenarioCriterion, ruleCriterion])

    expect(container.textContent).toContain('Build transaction form')
    expect(container.textContent).toContain('Build the transaction form UI.')
    expect(container.textContent).toContain('Requirement:')
    expect(container.textContent).toContain('sec_transactions')
    expect(container.textContent).toContain('Capability:')
    // No resolved criterion content and no bare criterion references in Details.
    expect(container.textContent).not.toContain('Valid transaction amount')
    expect(container.textContent).not.toContain('crit_amount')
    expect(container.textContent).not.toContain('crit_gone')

    const criteriaTab = tabByLabel('Criteria')
    expect(criteriaTab?.textContent).toContain('3')
  })

  it('shows actual rule and scenario content in canonical order with source navigation', () => {
    renderInspector([scenarioCriterion, ruleCriterion])
    clickTab('Criteria')

    const text = container.textContent ?? ''
    expect(text).toContain('Linked acceptance criteria')
    expect(text.indexOf('Required transaction category')).toBeLessThan(
      text.indexOf('Valid transaction amount'),
    )
    // Rule: statement directly, no Given/When/Then labels for that criterion.
    expect(text).toContain('A transaction category must be selected before saving.')
    // Scenario: real Given/When/Then, additional condition, and rich details.
    expect(text).toContain('The user is creating a transaction.')
    expect(text).toContain('The user submits the form.')
    expect(text).toContain('The transaction is not saved when the amount is invalid.')
    expect(text).toContain('the amount is zero or negative')
    expect(text).toContain('Amounts are stored as integer minor units.')
    expect(text).toContain('Rejected')
    // Duplicate reference collapses: one section per criterion.
    expect(text.match(/Valid transaction amount/g)).toHaveLength(1)
    // Details content is replaced, not duplicated, in the Criteria tab.
    expect(text).not.toContain('Build the transaction form UI.')

    const viewButtons = viewCriterionButtons()
    expect(viewButtons).toHaveLength(2)
    act(() => {
      viewButtons[1]!.click()
    })
    expect(onNavigateRequirement).toHaveBeenCalledWith({
      id: 'crit_amount',
      type: 'Acceptance criterion',
    })
  })

  it('shows missing references without a source action and leaves the task untouched', () => {
    renderInspector([scenarioCriterion, ruleCriterion])
    clickTab('Criteria')

    const text = container.textContent ?? ''
    expect(text).toContain('Criterion unavailable')
    expect(text).toContain('crit_gone')
    expect(text).toContain(
      'This reference no longer resolves in the current Acceptance Criteria document.',
    )
    expect(viewCriterionButtons()).toHaveLength(2)

    const task = useTaskWorkspaceStore
      .getState()
      .workspace?.tasks.find((item) => item.id === 'task_form')
    expect(task?.sourceCriterionIds).toEqual([
      'crit_amount',
      'crit_category',
      'crit_amount',
      'crit_gone',
    ])
  })

  it('shows the compact empty state for a task without criteria and preserves the tab across tasks', () => {
    renderInspector([scenarioCriterion, ruleCriterion])
    clickTab('Criteria')
    expect(container.textContent).toContain('Valid transaction amount')

    act(() => {
      useTaskWorkspaceStore.getState().selectTask('task_foundation')
    })
    expect(container.textContent).toContain('No linked acceptance criteria')
    expect(container.textContent).toContain(
      'This task has no direct acceptance criterion references.',
    )
    expect(container.textContent).toContain('Initialize application')
  })

  it('does not acknowledge a required review by opening Criteria', () => {
    const workspace = useTaskWorkspaceStore.getState().workspace!
    act(() => {
      useTaskWorkspaceStore.setState({
        workspace: {
          ...workspace,
          tasks: workspace.tasks.map((task) =>
            task.id === 'task_form'
              ? {
                  ...task,
                  reviewState: {
                    required: true,
                    reasons: ['A source requirement changed after this task was planned.'],
                    acknowledgedSourceRevision: null,
                  },
                }
              : task,
          ),
        },
      })
    })

    renderInspector([scenarioCriterion, ruleCriterion])
    expect(container.textContent).toContain('Needs review:')
    clickTab('Criteria')
    expect(container.textContent).toContain('Valid transaction amount')

    const task = useTaskWorkspaceStore
      .getState()
      .workspace?.tasks.find((item) => item.id === 'task_form')
    expect(task?.reviewState.required).toBe(true)
    expect(task?.status).toBe('To do')
  })

  it('reports an unavailable source instead of missing references while loading', () => {
    renderInspector(undefined)
    clickTab('Criteria')

    const text = container.textContent ?? ''
    expect(text).toContain('Acceptance Criteria content is not available yet.')
    expect(text).toContain('crit_amount')
    expect(text).not.toContain('Criterion unavailable')
  })
})
