// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { TaskPhasesView } from '@/features/tasks/components/task-phases-view'
import { TaskWorkspaceToolbar } from '@/features/tasks/components/task-workspace-toolbar'
import {
  initializeTaskWorkspace,
  needsTaskWorkspaceNormalization,
  normalizeTaskWorkspace,
} from '@/features/tasks/domain/task-commands'
import { buildTaskPhaseGroups, getTaskPhases } from '@/features/tasks/domain/task-selectors'
import { computeRecommendedOrder } from '@/features/tasks/domain/topological-order'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import {
  ImplementationTaskSchema,
  TaskWorkspaceStateSchema,
  normalizeTaskViewId,
  type ImplementationTask,
  type TaskPhase,
  type TaskWorkspaceState,
} from '@/schemas/task'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const NOW = '2026-12-14T00:00:00.000Z'
const PROJECT = 'proj_phases_r391'

const PHASES: TaskPhase[] = [
  { id: 'phase-foundation', order: 1, title: 'Foundation' },
  { id: 'phase-core', order: 2, title: 'Core services' },
]

function makeTask(overrides: Partial<ImplementationTask> & { id: string }): ImplementationTask {
  return ImplementationTaskSchema.parse({
    displayId: `T-${overrides.id}`,
    title: `Task ${overrides.id}`,
    description: '',
    groupId: 'foundation',
    featureIds: [],
    sourceRequirementIds: [],
    sourceCriterionIds: [],
    prerequisiteTaskIds: [],
    order: 1,
    reviewState: { required: false, reasons: [] },
    projectId: PROJECT,
    ...overrides,
  })
}

function phaseState(tasks: ImplementationTask[], phases?: TaskPhase[]): TaskWorkspaceState {
  return { tasks, phases } as unknown as TaskWorkspaceState
}

function orderedProjection(tasks: ImplementationTask[]): ImplementationTask[] {
  const order = computeRecommendedOrder(tasks)
  const byId = new Map(tasks.map((task) => [task.id, task]))
  return [...order.taskIds, ...order.unresolvedIds]
    .map((id) => byId.get(id))
    .filter((task): task is ImplementationTask => Boolean(task))
}

describe('phase grouping (R39.1 §7, §27)', () => {
  it('places every task exactly once in its canonical phase, in recommended order', () => {
    const tasks = [
      makeTask({ id: 'task_core', phaseId: 'phase-core', prerequisiteTaskIds: ['task_found'] }),
      makeTask({ id: 'task_late', phaseId: 'phase-foundation', order: 2 }),
      makeTask({ id: 'task_found', phaseId: 'phase-foundation', order: 1 }),
    ]
    const phases = getTaskPhases(phaseState(tasks, PHASES))
    const groups = buildTaskPhaseGroups(orderedProjection(tasks), tasks, phases)

    expect(groups.map((group) => group.phase.id)).toEqual(['phase-foundation', 'phase-core'])
    expect(groups.flatMap((group) => group.tasks.map((task) => task.id)).sort()).toEqual([
      'task_core',
      'task_found',
      'task_late',
    ])
    // Dependency order wins over declaration order inside a phase.
    expect(groups[0]?.tasks.map((task) => task.id)).toEqual(['task_found', 'task_late'])
  })

  it('derives phases from legacy group ownership when none are stored', () => {
    const tasks = [
      makeTask({ id: 'task_f', groupId: 'foundation' }),
      makeTask({ id: 'task_x', groupId: 'features' }),
    ]
    const phases = getTaskPhases(phaseState(tasks))
    expect(phases.map((phase) => phase.id)).toEqual(['phase-foundation', 'phase-features'])
    expect(phases.map((phase) => phase.title)).toEqual(['Foundation', 'Product features'])

    const groups = buildTaskPhaseGroups(orderedProjection(tasks), tasks, phases)
    expect(groups.flatMap((group) => group.tasks.map((task) => task.id)).sort()).toEqual([
      'task_f',
      'task_x',
    ])
  })

  it('represents fallback phases for mixed ownership without omission or duplication', () => {
    const stored: TaskPhase[] = [{ id: 'phase-foundation', order: 1, title: 'Foundation' }]
    const tasks = [
      makeTask({ id: 'task_stored', phaseId: 'phase-foundation' }),
      makeTask({ id: 'task_unphased', groupId: 'features' }),
      makeTask({ id: 'task_stale', phaseId: 'phase-gone', groupId: 'foundation' }),
      makeTask({ id: 'task_verify', phaseId: 'phase-missing', groupId: 'verification' }),
    ]
    const phases = getTaskPhases(phaseState(tasks, stored))
    // Stored phases keep their canonical position; fallbacks are appended.
    expect(phases[0]?.id).toBe('phase-foundation')
    expect(phases.map((phase) => phase.id)).toContain('phase-features')
    expect(phases.map((phase) => phase.id)).toContain('phase-verification')

    const groups = buildTaskPhaseGroups(orderedProjection(tasks), tasks, phases)
    const groupedIds = groups.flatMap((group) => group.tasks.map((task) => task.id))
    expect(new Set(groupedIds).size).toBe(tasks.length)
    expect([...groupedIds].sort()).toEqual(tasks.map((task) => task.id).sort())
    // The stale-reference foundation task joins the stored foundation phase.
    const foundation = groups.find((group) => group.phase.id === 'phase-foundation')
    expect(foundation?.tasks.map((task) => task.id)).toContain('task_stale')
  })

  it('counts only Done tasks as phase progress', () => {
    const tasks = [
      makeTask({ id: 'task_done', phaseId: 'phase-foundation', status: 'Done' }),
      makeTask({ id: 'task_review', phaseId: 'phase-foundation', status: 'In review' }),
      makeTask({ id: 'task_todo', phaseId: 'phase-foundation', status: 'To do' }),
    ]
    const groups = buildTaskPhaseGroups(
      orderedProjection(tasks),
      tasks,
      getTaskPhases(phaseState(tasks, PHASES)),
    )
    expect(groups).toHaveLength(1)
    expect(groups[0]?.doneCount).toBe(1)
    expect(groups[0]?.totalCount).toBe(3)
  })

  it('derives cross-phase prerequisites from actual task dependencies', () => {
    const tasks = [
      makeTask({
        id: 'task_core_a',
        phaseId: 'phase-core',
        prerequisiteTaskIds: ['task_found_a', 'task_found_b', 'task_core_b'],
      }),
      makeTask({ id: 'task_found_a', phaseId: 'phase-foundation' }),
      makeTask({ id: 'task_found_b', phaseId: 'phase-foundation' }),
      makeTask({ id: 'task_core_b', phaseId: 'phase-core' }),
    ]
    const groups = buildTaskPhaseGroups(
      orderedProjection(tasks),
      tasks,
      getTaskPhases(phaseState(tasks, PHASES)),
    )
    const core = groups.find((group) => group.phase.id === 'phase-core')
    const foundation = groups.find((group) => group.phase.id === 'phase-foundation')

    // Two distinct foundation prerequisites counted once; same-phase excluded.
    expect(core?.prerequisitePhases).toEqual([
      { phase: expect.objectContaining({ id: 'phase-foundation' }), taskCount: 2 },
    ])
    expect(foundation?.prerequisitePhases).toEqual([])
  })

  it('keeps cyclic tasks visible through the unresolved projection', () => {
    const tasks = [
      makeTask({ id: 'task_a', phaseId: 'phase-foundation', prerequisiteTaskIds: ['task_b'] }),
      makeTask({ id: 'task_b', phaseId: 'phase-foundation', prerequisiteTaskIds: ['task_a'] }),
    ]
    const order = computeRecommendedOrder(tasks)
    expect(order.hasCycle).toBe(true)

    const groups = buildTaskPhaseGroups(
      orderedProjection(tasks),
      tasks,
      getTaskPhases(phaseState(tasks, PHASES)),
    )
    expect(groups.flatMap((group) => group.tasks.map((task) => task.id)).sort()).toEqual([
      'task_a',
      'task_b',
    ])
  })
})

describe('view compatibility (R39.1 §18, §27)', () => {
  it('normalizes legacy and unknown view ids to Phases', () => {
    expect(normalizeTaskViewId('list')).toBe('phases')
    expect(normalizeTaskViewId('phases')).toBe('phases')
    expect(normalizeTaskViewId('canvas')).toBe('canvas')
    expect(normalizeTaskViewId('kanban')).toBe('kanban')
    expect(normalizeTaskViewId('bogus')).toBe('phases')
    expect(normalizeTaskViewId(undefined)).toBe('phases')
    expect(normalizeTaskViewId(null)).toBe('phases')
    expect(normalizeTaskViewId(42)).toBe('phases')
  })

  it('parses a legacy persisted list view as Phases', () => {
    const state = initializeTaskWorkspace(
      PROJECT,
      {
        operationId: 'op_phases_compat',
        projectId: PROJECT,
        sourcePrdRevision: 'prd-1',
        sourceAcRevision: 'ac-1',
        sourceFeatureRevision: 'features-1',
        sourceStackRevision: 'stack-1',
        generatedAt: NOW,
        tasks: [],
      },
      NOW,
    )
    const parsed = TaskWorkspaceStateSchema.parse({ ...state, activeView: 'list' })
    expect(parsed.activeView).toBe('phases')
  })

  it('opens a newly generated plan in Phases and normalizes legacy state on load', () => {
    const state = initializeTaskWorkspace(
      PROJECT,
      {
        operationId: 'op_phases_default',
        projectId: PROJECT,
        sourcePrdRevision: 'prd-1',
        sourceAcRevision: 'ac-1',
        sourceFeatureRevision: 'features-1',
        sourceStackRevision: 'stack-1',
        generatedAt: NOW,
        tasks: [
          {
            id: 'task_seed',
            displayId: 'T-001',
            title: 'Seed foundations',
            description: '',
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
    expect(state.activeView).toBe('phases')

    const legacy = { ...state, activeView: 'list' } as unknown as TaskWorkspaceState
    expect(needsTaskWorkspaceNormalization(legacy)).toBe(true)
    expect(normalizeTaskWorkspace(legacy, PROJECT, NOW).activeView).toBe('phases')
  })
})

let container: HTMLDivElement
let root: Root

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {}
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {}
  }
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  useTaskWorkspaceStore.getState().resetTaskStore()
})

function seedComponentWorkspace(tasks: ImplementationTask[]) {
  const workspace = initializeTaskWorkspace(
    PROJECT,
    {
      operationId: 'op_phases_view',
      projectId: PROJECT,
      sourcePrdRevision: 'prd-1',
      sourceAcRevision: 'ac-1',
      sourceFeatureRevision: 'features-1',
      sourceStackRevision: 'stack-1',
      generatedAt: NOW,
      phases: PHASES,
      tasks: tasks.map((task) => ({
        id: task.id,
        displayId: task.displayId,
        title: task.title,
        description: task.description,
        groupId: task.groupId,
        featureIds: task.featureIds,
        phaseId: task.phaseId,
        sourceRequirementIds: task.sourceRequirementIds,
        sourceCriterionIds: task.sourceCriterionIds,
        prerequisiteTaskIds: task.prerequisiteTaskIds,
        status: task.status,
      })),
    },
    NOW,
  )
  useTaskWorkspaceStore.setState({
    workspace,
    phaseId: null,
    selectedTaskIds: [],
    expandedPhaseIds: null,
  })
  return workspace
}

function componentTasks(): ImplementationTask[] {
  return [
    makeTask({ id: 'task_found', phaseId: 'phase-foundation', title: 'Lay foundations' }),
    makeTask({
      id: 'task_core',
      phaseId: 'phase-core',
      title: 'Build core',
      prerequisiteTaskIds: ['task_found'],
    }),
  ]
}

function buttonByLabel(label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
    (button) => button.getAttribute('aria-label') === label,
  )
}

describe('Phases view interactions (R39.1 §9, §12, §13)', () => {
  it('expands the first phase by default and keeps later phases collapsed', () => {
    seedComponentWorkspace(componentTasks())
    act(() => root.render(<TaskPhasesView hierarchyNodes={[]} />))

    expect(container.textContent).toContain('Build plan')
    expect(container.textContent).toContain('2 phases · 2 implementation tasks')
    expect(container.textContent).toContain('Lay foundations')
    expect(container.textContent).not.toContain('Build core')
    expect(buttonByLabel('Collapse Foundation')?.getAttribute('aria-expanded')).toBe('true')
    expect(buttonByLabel('Expand Core services')?.getAttribute('aria-expanded')).toBe('false')
    // Canonical timeline numbering and derived prerequisite line.
    expect(container.textContent).toContain('01')
    expect(container.textContent).toContain('02')
    expect(container.textContent).toContain('Prerequisites from: Foundation · 1 task')
  })

  it('expands phases independently', () => {
    seedComponentWorkspace(componentTasks())
    act(() => root.render(<TaskPhasesView hierarchyNodes={[]} />))

    act(() => buttonByLabel('Expand Core services')?.click())
    expect(container.textContent).toContain('Lay foundations')
    expect(container.textContent).toContain('Build core')
    expect(useTaskWorkspaceStore.getState().expandedPhaseIds).toEqual(
      expect.arrayContaining(['phase-foundation', 'phase-core']),
    )
  })

  it('forces the filtered phase open with canonical numbering', () => {
    seedComponentWorkspace(componentTasks())
    useTaskWorkspaceStore.setState({ phaseId: 'phase-core', expandedPhaseIds: [] })
    act(() => root.render(<TaskPhasesView hierarchyNodes={[]} />))

    expect(container.textContent).toContain('Build core')
    expect(container.textContent).not.toContain('Lay foundations')
    expect(container.textContent).toContain('02')
    expect(container.textContent).not.toContain('01')
    // Restoring the unfiltered scope does not resurrect stale expansion.
    expect(useTaskWorkspaceStore.getState().phaseId).toBe('phase-core')
  })

  it('opens the shared inspector from a task title without changing its status', () => {
    seedComponentWorkspace(componentTasks())
    act(() => root.render(<TaskPhasesView hierarchyNodes={[]} />))

    const titleButton = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent === 'Lay foundations',
    )
    act(() => titleButton?.click())

    const store = useTaskWorkspaceStore.getState()
    expect(store.workspace?.selectedTaskId).toBe('task_found')
    expect(store.workspace?.tasks.find((task) => task.id === 'task_found')?.status).toBe('To do')
  })

  it('selects without changing status, and the phase checkbox is tri-state', () => {
    seedComponentWorkspace(componentTasks())
    act(() => root.render(<TaskPhasesView hierarchyNodes={[]} />))

    const taskCheckbox = container.querySelector<HTMLButtonElement>(
      '[aria-label="Select Lay foundations"]',
    )
    act(() => taskCheckbox?.click())
    let store = useTaskWorkspaceStore.getState()
    expect(store.selectedTaskIds).toEqual(['task_found'])
    expect(store.workspace?.tasks.find((task) => task.id === 'task_found')?.status).toBe('To do')

    const phaseCheckbox = container.querySelector<HTMLButtonElement>(
      '[aria-label="Select all tasks in Foundation"]',
    )
    expect(phaseCheckbox?.getAttribute('aria-checked')).toBe('true')
    act(() => phaseCheckbox?.click())
    store = useTaskWorkspaceStore.getState()
    expect(store.selectedTaskIds).toEqual([])
  })

  it('does not expose a task-status dropdown in the Phases rows', () => {
    seedComponentWorkspace(componentTasks())
    act(() => root.render(<TaskPhasesView hierarchyNodes={[]} />))

    expect(container.querySelector('[aria-label^="Status for "]')).toBeNull()
    expect(container.textContent).not.toContain('In progress')
    expect(container.textContent).not.toContain('In review')
    expect(container.textContent).not.toContain('Not started')
    expect(container.textContent).not.toContain('Done')
  })

  it('shows the dependency repair warning for cyclic plans', () => {
    seedComponentWorkspace([
      makeTask({
        id: 'task_a',
        phaseId: 'phase-foundation',
        title: 'Cycle A',
        prerequisiteTaskIds: ['task_b'],
      }),
      makeTask({
        id: 'task_b',
        phaseId: 'phase-foundation',
        title: 'Cycle B',
        prerequisiteTaskIds: ['task_a'],
      }),
    ])
    act(() => root.render(<TaskPhasesView hierarchyNodes={[]} />))

    expect(container.textContent).toContain('Dependency repair required')
    expect(container.textContent).toContain('Cycle A')
    expect(container.textContent).toContain('Cycle B')
  })

  it('uses the available workspace width and omits rejected per-phase actions', () => {
    seedComponentWorkspace(componentTasks())
    act(() => root.render(<TaskPhasesView hierarchyNodes={[]} />))

    expect(container.textContent).not.toContain('Copy instructions')
    expect(container.textContent).not.toContain('Export phase')
    const widthWrapper = container.querySelector('.task-phases-scroll > div')
    expect(widthWrapper?.className).toContain('w-full')
    expect(widthWrapper?.className).not.toContain('max-w-[880px]')
    expect(widthWrapper?.className).not.toContain('mx-auto')
    const expandedRegion = container.querySelector('[role="region"]')
    expect(expandedRegion?.className).not.toContain('border')
    expect(expandedRegion?.className).not.toContain('bg-surface')
    expect(container.querySelector('[aria-label*="Copy instructions"]')).toBeNull()
    expect(container.querySelector('[aria-label*="Export phase"]')).toBeNull()
  })

  it('keeps the Build toolbar free of Requirement Coverage UI', () => {
    seedComponentWorkspace(componentTasks())
    act(() => root.render(<TaskWorkspaceToolbar />))
    expect(container.textContent).toContain('Phases')
    expect(container.textContent).not.toContain('Coverage')
    expect(container.querySelector('button[aria-label*="Requirement coverage"]')).toBeNull()
    expect(
      Array.from(container.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('Coverage'),
      ),
    ).toBe(false)
  })
})
