// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { TaskPhasesView } from '@/features/tasks/components/task-phases-view'
import { TaskPhaseNavigation } from '@/features/tasks/components/task-phase-navigation'
import { TaskKanbanView } from '@/features/tasks/components/task-kanban-view'
import { TaskWorkspaceToolbar } from '@/features/tasks/components/task-workspace-toolbar'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import {
  ImplementationTaskSchema,
  type ImplementationTask,
  type TaskPhase,
  type TaskSeed,
  type TaskWorkspaceState,
} from '@/schemas/task'

// React act environment flag (same convention as canvas-theme.test.tsx).
const testGlobal = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
testGlobal.IS_REACT_ACT_ENVIRONMENT = true

const PHASES: TaskPhase[] = [
  { id: 'phase-foundation', order: 1, title: 'Foundation' },
  { id: 'phase-core', order: 2, title: 'Core services' },
  { id: 'phase-custom', order: 3, title: 'Custom rollout' },
]

function makeTask(overrides: Partial<ImplementationTask> & { id: string }): ImplementationTask {
  return ImplementationTaskSchema.parse({
    displayId: `T-${overrides.id}`,
    title: `Task ${overrides.id}`,
    description: '',
    groupId: 'features',
    featureIds: [],
    sourceRequirementIds: [],
    sourceCriterionIds: [],
    prerequisiteTaskIds: [],
    order: 1,
    reviewState: { required: false, reasons: [] },
    projectId: 'proj_r3825',
    ...overrides,
  })
}

function seedWorkspace(tasks: ImplementationTask[], phases?: TaskPhase[]) {
  useTaskWorkspaceStore.setState({
    workspace: {
      projectId: 'proj_r3825',
      tasks,
      ...(phases ? { phases } : {}),
    } as unknown as TaskWorkspaceState,
    phaseId: null,
    selectedTaskIds: [],
  })
}

type PromiseWithResolvers = <T>() => {
  promise: Promise<T>
  resolve: (value: T | PromiseLike<T>) => void
}

// Promise.withResolvers exists in the Bun/Node test runtime but is absent from
// this project's TS lib, so it is read through a typed local view of Promise.
const promiseConstructor = Promise as unknown as { withResolvers: PromiseWithResolvers }

async function flush() {
  await act(async () => {
    const { promise, resolve } = promiseConstructor.withResolvers<void>()
    setTimeout(resolve, 30)
    await promise
  })
}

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

function phaseTasks() {
  return [
    makeTask({ id: 'task_foundation', phaseId: 'phase-foundation' }),
    makeTask({ id: 'task_core', phaseId: 'phase-core' }),
    makeTask({ id: 'task_custom', phaseId: 'phase-custom' }),
  ]
}

function phaseTrigger() {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
    button.getAttribute('aria-label')?.startsWith('Implementation phase'),
  )
}

function menuItems() {
  // The menu popup is portalled to document.body, outside the render container.
  return Array.from(document.querySelectorAll<HTMLElement>('[role="menuitemradio"]'))
}

describe('phase dropdown (R38.25)', () => {
  it('renders one dropdown trigger with the selected phase icon and label, no horizontal phase buttons', () => {
    seedWorkspace(phaseTasks(), PHASES)
    act(() => root.render(<TaskPhaseNavigation />))

    const trigger = phaseTrigger()
    expect(trigger).not.toBeUndefined()
    expect(trigger?.textContent).toContain('All phases')
    expect(trigger?.querySelector('svg')).not.toBeNull()
    expect(menuItems()).toHaveLength(0)
    expect(
      Array.from(container.querySelectorAll('button')).some((button) =>
        button.textContent?.trim().startsWith('Foundation'),
      ),
    ).toBe(false)
  })

  it('opens options derived from the canonical artifact, each with an icon, selected option checked', async () => {
    seedWorkspace(phaseTasks(), PHASES)
    act(() => root.render(<TaskPhaseNavigation />))

    act(() => phaseTrigger()?.click())
    await flush()

    const items = menuItems()
    expect(items).toHaveLength(4)
    const labels = items.map((item) => item.textContent?.trim())
    expect(labels[0]).toContain('All phases')
    expect(labels[1]).toContain('Foundation')
    expect(labels[2]).toContain('Core services')
    expect(labels[3]).toContain('Custom rollout')
    for (const item of items) {
      expect(item.querySelector('svg')).not.toBeNull()
    }
    const checked = items.filter((item) => item.getAttribute('aria-checked') === 'true')
    expect(checked).toHaveLength(1)
    expect(checked[0]?.textContent).toContain('All phases')
    // Selected option carries the checkmark svg in addition to its phase icon.
    expect(checked[0]?.querySelectorAll('svg')).toHaveLength(2)
    for (const item of items) {
      if (item !== checked[0]) expect(item.querySelectorAll('svg')).toHaveLength(1)
    }
  })

  it('selecting an option updates the shared phase state and the trigger label', async () => {
    seedWorkspace(phaseTasks(), PHASES)
    act(() => root.render(<TaskPhaseNavigation />))

    act(() => phaseTrigger()?.click())
    await flush()
    const foundation = menuItems().find((item) => item.textContent?.includes('Foundation'))
    act(() => foundation?.click())
    await flush()

    expect(useTaskWorkspaceStore.getState().phaseId).toBe('phase-foundation')
    expect(phaseTrigger()?.textContent).toContain('Foundation')
    // Closed menus are either unmounted or still mounted in the ending state.
    const popup = document.querySelector('[role="menu"]')
    expect(popup === null || popup.hasAttribute('data-closed')).toBe(true)
  })

  it('offers legacy group-derived phases when the artifact stores none', async () => {
    seedWorkspace([
      makeTask({ id: 'task_legacy_platform', groupId: 'platform' }),
      makeTask({ id: 'task_legacy_features', groupId: 'features' }),
    ])
    act(() => root.render(<TaskPhaseNavigation />))

    act(() => phaseTrigger()?.click())
    await flush()

    // All phases + one derived option per populated legacy group.
    expect(menuItems()).toHaveLength(3)
    expect(menuItems()[0]?.textContent).toContain('All phases')
  })
})

describe('phases view structure (R39.1)', () => {
  it('keeps the selection count outside the scroll region with phase disclosures', () => {
    seedWorkspace(phaseTasks().slice(0, 2), PHASES)
    useTaskWorkspaceStore.setState({ selectedTaskIds: ['task_foundation'] })
    act(() => root.render(<TaskPhasesView hierarchyNodes={[]} />))

    const scroll = container.querySelector('.task-phases-scroll')
    expect(scroll).not.toBeNull()
    expect(scroll?.textContent).not.toContain('1 selected')
    expect(container.textContent).toContain('1 selected')

    // Phases replace the flat table: no column headers, phase sections instead.
    expect(container.querySelectorAll('th')).toHaveLength(0)
    expect(container.querySelector('[aria-label="Select all visible tasks"]')).not.toBeNull()
    expect(container.querySelector('[aria-label="Expand Core services"]')).not.toBeNull()
    expect(container.querySelector('[aria-label="Collapse Foundation"]')).not.toBeNull()
  })
})

describe('single-row workspace toolbar (R38.38)', () => {
  it('renders the phase dropdown beside the view tabs with global progress', () => {
    seedWorkspace(phaseTasks(), PHASES)
    act(() => root.render(<TaskWorkspaceToolbar />))

    const tablist = container.querySelector('[role="tablist"]')
    const trigger = phaseTrigger()
    expect(tablist).not.toBeNull()
    expect(trigger).not.toBeUndefined()
    // The phase control sits in the same toolbar row, after the tabs.
    expect(
      tablist!.compareDocumentPosition(trigger!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(trigger?.textContent).toContain('All phases')
    // Global progress is unaffected by the phase scope (R38.38 §8).
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('0')
    expect(container.textContent).toContain('0/3')
  })

  it('shows no bulk-selection toolbar in Kanban while column and card selection remain', () => {
    seedWorkspace(phaseTasks(), PHASES)
    const workspace = useTaskWorkspaceStore.getState().workspace!
    useTaskWorkspaceStore.setState({
      workspace: {
        ...workspace,
        kanbanOrder: { 'To do': [], 'In progress': [], 'In review': [], Done: [] },
      },
      selectedTaskIds: ['task_foundation'],
    })
    act(() => root.render(<TaskKanbanView />))

    const buttonTexts = Array.from(container.querySelectorAll('button')).map((button) =>
      button.textContent?.trim(),
    )
    expect(buttonTexts).not.toContain('Select all')
    expect(buttonTexts).not.toContain('Deselect all')
    expect(container.textContent).not.toContain('1 selected')
    expect(container.querySelector('[aria-label="Select Not started tasks"]')).not.toBeNull()
    expect(container.querySelector('[aria-label="Select Task task_foundation"]')).not.toBeNull()
  })
})

describe('phase filter survives workspace re-hydration (R38.38 §5)', () => {
  const seeds: TaskSeed[] = [
    {
      id: 'task_setup',
      displayId: 'T-001',
      title: 'Scaffold the workspace',
      description: '',
      groupId: 'foundation',
      featureIds: [],
      sourceRequirementIds: [],
      sourceCriterionIds: [],
      prerequisiteTaskIds: [],
      status: 'To do',
    },
    {
      id: 'task_shell',
      displayId: 'T-002',
      title: 'Build the application shell',
      description: '',
      groupId: 'core-services',
      featureIds: [],
      sourceRequirementIds: [],
      sourceCriterionIds: [],
      prerequisiteTaskIds: [],
      status: 'To do',
    },
  ]

  function savedWorkspace(projectId: string) {
    return initializeTaskWorkspace(
      projectId,
      {
        operationId: 'op_tasks_r3838',
        projectId,
        sourcePrdRevision: 'prd_r1',
        sourceAcRevision: 'ac_r1',
        sourceFeatureRevision: 'feat_r1',
        sourceStackRevision: 'stack_r1',
        generatedAt: '2026-01-01T00:00:00.000Z',
        tasks: seeds,
      },
      '2026-01-01T00:00:00.000Z',
    )
  }

  it('keeps the active phase and selection when the same project is re-initialized after a save', () => {
    const store = useTaskWorkspaceStore.getState()
    store.initializeProjectTasks('proj_r3838', savedWorkspace('proj_r3838'))
    store.setPhaseId('phase-foundation')
    store.setTasksSelected(['task_setup'], true)

    // Saving any workspace mutation re-hydrates the project from storage.
    useTaskWorkspaceStore.getState().initializeProjectTasks('proj_r3838', {
      ...savedWorkspace('proj_r3838'),
      updatedAt: '2026-01-01T00:00:05.000Z',
    })

    expect(useTaskWorkspaceStore.getState().phaseId).toBe('phase-foundation')
    expect(useTaskWorkspaceStore.getState().selectedTaskIds).toEqual(['task_setup'])

    useTaskWorkspaceStore
      .getState()
      .initializeProjectTasks('proj_other', savedWorkspace('proj_other'))

    expect(useTaskWorkspaceStore.getState().phaseId).toBeNull()
    expect(useTaskWorkspaceStore.getState().selectedTaskIds).toEqual([])
  })
})

describe('phase-change inspector reconciliation (R38.38 §9)', () => {
  it('closes an out-of-phase inspector and retains in-phase context', () => {
    seedWorkspace(phaseTasks(), PHASES)
    const store = useTaskWorkspaceStore.getState()
    store.selectTask('task_core')
    expect(useTaskWorkspaceStore.getState().workspace?.selectedTaskId).toBe('task_core')
    store.setPhaseId('phase-foundation')
    expect(useTaskWorkspaceStore.getState().workspace?.selectedTaskId).toBeNull()
    store.selectTask('task_foundation')
    store.setPhaseId('phase-foundation')
    expect(useTaskWorkspaceStore.getState().workspace?.selectedTaskId).toBe('task_foundation')
    store.setPhaseId(null)
    expect(useTaskWorkspaceStore.getState().workspace?.selectedTaskId).toBe('task_foundation')
  })
})
