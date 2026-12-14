// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FeatureFlow } from '@/features/feature-canvas/components/feature-flow'
import { TaskCanvas } from '@/features/tasks/components/task-canvas'
import { TaskKanbanView } from '@/features/tasks/components/task-kanban-view'
import { TaskPhasesView } from '@/features/tasks/components/task-phases-view'
import { TaskWorkspaceToolbar } from '@/features/tasks/components/task-workspace-toolbar'
import { initializeTaskWorkspace, setTaskStatus } from '@/features/tasks/domain/task-commands'
import { TaskInspector } from '@/features/tasks/components/task-inspector'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import { ThemeProvider, useTheme } from '@/lib/theme'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const NOW = '2026-12-04T00:00:00.000Z'

function ThemeControls() {
  const { setPreference } = useTheme()
  return (
    <div>
      <button type="button" onClick={() => setPreference('light')}>
        Light
      </button>
      <button type="button" onClick={() => setPreference('dark')}>
        Dark
      </button>
      <button type="button" onClick={() => setPreference('system')}>
        System
      </button>
    </div>
  )
}

function TaskWorkspaceViews() {
  const activeView = useTaskWorkspaceStore((state) => state.workspace?.activeView)
  const selectedTaskId = useTaskWorkspaceStore((state) => state.workspace?.selectedTaskId)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  return (
    <div className="flex h-[400px] w-full flex-col">
      <TaskWorkspaceToolbar />
      {activeView === 'canvas' ? <TaskCanvas /> : null}
      {activeView === 'phases' ? <TaskPhasesView /> : null}
      {activeView === 'kanban' ? <TaskKanbanView /> : null}
      {selectedTaskId ? (
        <TaskInspector
          onEditWithAI={() => undefined}
          onNavigateRequirement={() => undefined}
          onClose={() => selectTask(null)}
        />
      ) : null}
    </div>
  )
}

function makeTaskWorkspace() {
  return initializeTaskWorkspace(
    'proj_canvas_theme',
    {
      operationId: 'op_canvas_theme',
      projectId: 'proj_canvas_theme',
      sourcePrdRevision: 'prd-1',
      sourceAcRevision: 'ac-1',
      sourceFeatureRevision: 'features-1',
      sourceStackRevision: 'stack-1',
      generatedAt: NOW,
      tasks: [
        {
          id: 'task_theme_1',
          displayId: 'T-001',
          title: 'Theme a canvas node',
          description: 'Keep the task surface visible in all modes.',
          groupId: 'foundation',
          featureIds: [],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: [],
          status: 'To do',
        },
        {
          id: 'task_theme_2',
          displayId: 'T-002',
          title: 'Connect the canvas dependency',
          description: 'Keep the edge visible in every view.',
          groupId: 'foundation',
          featureIds: [],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: ['task_theme_1'],
          status: 'To do',
        },
        {
          id: 'task_theme_3',
          displayId: 'T-003',
          title: 'Search transaction tasks',
          description: 'Keep List search state between views.',
          groupId: 'features',
          featureIds: [],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: ['task_theme_2'],
          status: 'To do',
        },
      ],
    },
    NOW,
  )
}

describe('planning canvas theme resolution', () => {
  let container: HTMLDivElement
  let root: Root
  let systemDark = false
  const mediaListeners = new Set<(event: MediaQueryListEvent) => void>()

  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    systemDark = false
    mediaListeners.clear()
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-color-scheme') && systemDark,
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) =>
        mediaListeners.add(listener),
      removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) =>
        mediaListeners.delete(listener),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    }
    useTaskWorkspaceStore
      .getState()
      .initializeProjectTasks('proj_canvas_theme', makeTaskWorkspace())
    container = document.createElement('div')
    container.style.width = '1200px'
    container.style.height = '800px'
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    useTaskWorkspaceStore.getState().resetTaskStore()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('keeps both mounted React Flow canvases in the resolved Light, Dark, and System theme', () => {
    act(() => {
      root.render(
        <ThemeProvider defaultPreference="system">
          <ThemeControls />
          <div className="h-[400px] w-full">
            <FeatureFlow
              nodes={[]}
              positions={{}}
              collapsedIds={[]}
              selectedNodeIds={[]}
              searchQuery=""
              toolMode="select"
              focusNodeRequest={null}
              fitViewNonce={0}
              onSelectNodes={() => {}}
              onToggleCollapse={() => {}}
              onChangeToolMode={() => {}}
              onViewportChange={() => {}}
              onEscapeShortcut={() => {}}
            />
          </div>
          <div className="flex h-[400px] w-full">
            <TaskCanvas />
          </div>
          <div data-testid="task-phases">
            <TaskPhasesView />
          </div>
          <div data-testid="task-kanban">
            <TaskKanbanView />
          </div>
          <TaskWorkspaceToolbar />
        </ThemeProvider>,
      )
    })

    const flowRoots = () => Array.from(container.querySelectorAll('.react-flow'))
    const expectTheme = (mode: 'light' | 'dark') => {
      expect(flowRoots()).toHaveLength(2)
      for (const flow of flowRoots()) {
        expect(flow.classList.contains(mode)).toBe(true)
        expect(flow.classList.contains(mode === 'light' ? 'dark' : 'light')).toBe(false)
      }
    }

    expectTheme('light')
    // R38.42: each React Flow canvas renders exactly one adaptive SVG grid.
    // The retired static layer and the native Background must not return.
    expect(container.querySelector('.feature-canvas-dot-grid')).toBeNull()
    expect(container.querySelectorAll('.react-flow__background')).toHaveLength(0)
    const adaptiveGrids = Array.from(container.querySelectorAll('.canvas-adaptive-grid'))
    expect(adaptiveGrids).toHaveLength(2)
    for (const grid of adaptiveGrids) {
      expect(grid.querySelector('pattern')).not.toBeNull()
      expect(grid.querySelectorAll('circle')).toHaveLength(4)
    }
    expect(container.querySelector('.feature-flow .react-flow__minimap')).not.toBeNull()
    expect(container.querySelector('button[aria-label="Add task"]')).toBeNull()
    expect(container.textContent).not.toContain('Change status')
    expect(container.querySelector('[aria-label="Delete task"]')).toBeNull()
    const taskContainerNode = Array.from(container.querySelectorAll('.react-flow__node')).find(
      (node) => node.textContent?.includes('Theme a canvas node'),
    )
    expect(taskContainerNode).not.toBeNull()
    expect(taskContainerNode?.textContent).toContain('0/2')
    expect(container.querySelector('[data-testid="task-phases"]')?.textContent).toContain(
      'Theme a canvas node',
    )
    expect(container.querySelector('[data-testid="task-phases"]')?.textContent).toContain('0/2')
    expect(container.querySelector('[aria-label="Search tasks"]')).toBeNull()
    expect(
      Array.from(container.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('Filter'),
      ),
    ).toBe(false)
    const phasesTab = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.includes('Phases'))
    act(() => phasesTab?.click())
    expect(container.querySelector('[aria-label="Search tasks"]')).toBeNull()
    expect(container.textContent).toContain('Theme a canvas node')
    act(() => container.querySelector<HTMLButtonElement>('button:nth-of-type(2)')?.click())
    expectTheme('dark')
    act(() => container.querySelector<HTMLButtonElement>('button:nth-of-type(3)')?.click())
    systemDark = true
    act(() => {
      for (const listener of mediaListeners) {
        listener({ matches: true, media: '(prefers-color-scheme: dark)' } as MediaQueryListEvent)
      }
    })
    expectTheme('dark')
  })

  it('keeps Canvas complete and uses canonical progress without search or filter controls', () => {
    act(() => {
      root.render(
        <ThemeProvider defaultPreference="light">
          <TaskWorkspaceViews />
        </ThemeProvider>,
      )
    })

    const toolbar = container.querySelector('[aria-label="Build views"]')?.parentElement
      ?.parentElement
    expect(toolbar?.querySelector('[aria-label="Search tasks"]')).toBeNull()
    expect(
      Array.from(toolbar?.querySelectorAll('button') ?? []).some((button) =>
        button.textContent?.includes('Filter'),
      ),
    ).toBe(false)
    expect(toolbar?.textContent).not.toContain('Implementation progress')

    const progress = toolbar?.querySelector<HTMLElement>('[role="progressbar"]')
    expect(progress?.getAttribute('aria-label')).toBe('0 of 3 tasks completed')
    expect(progress?.getAttribute('aria-valuenow')).toBe('0')
    expect(toolbar?.textContent).toContain('0/3')

    act(() => {
      useTaskWorkspaceStore
        .getState()
        .runCommand('Complete a task', (current) =>
          setTaskStatus(current, 'task_theme_1', 'Done', {}, NOW),
        )
    })
    expect(toolbar?.querySelector('[role="progressbar"]')?.getAttribute('aria-label')).toBe(
      '1 of 3 tasks completed',
    )
    expect(toolbar?.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('33')
    expect(toolbar?.textContent).toContain('1/3')
    // R39.1: the workspace opens in Phases; switch to Map for canvas checks.
    const mapTabEarly = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.includes('Map'))
    act(() => mapTabEarly?.click())
    const updatedContainerNode = Array.from(container.querySelectorAll('.react-flow__node')).find(
      (node) => node.textContent?.includes('Theme a canvas node'),
    )
    expect(updatedContainerNode?.textContent).toContain('1/2')
    expect(updatedContainerNode?.textContent).toContain('Connect the canvas dependency')
    expect(updatedContainerNode?.textContent).not.toContain('Search transaction tasks')

    const phasesTab = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.includes('Phases'))
    act(() => phasesTab?.click())
    expect(container.querySelector('[aria-label="Search tasks"]')).toBeNull()
    expect(
      Array.from(container.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('Filter'),
      ),
    ).toBe(false)
    expect(container.textContent).toContain('Theme a canvas node')
    expect(container.textContent).toContain('Connect the canvas dependency')
    // R39.1: secondary phases start collapsed; expand to reach their tasks.
    const featuresDisclosure = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button'),
    ).find((button) => button.getAttribute('aria-label')?.includes('Product features'))
    act(() => featuresDisclosure?.click())
    expect(container.textContent).toContain('Search transaction tasks')
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe(
      '33',
    )
    expect(container.textContent).toContain('Build plan')
    expect(container.textContent).toContain('2 phases · 3 implementation tasks')
    expect(container.textContent).toContain('1/2')
    expect(container.textContent).toContain('Not started')
    expect(container.textContent).toContain('Important')
    const taskCheckbox = container.querySelector<HTMLButtonElement>(
      '[aria-label="Select Connect the canvas dependency"]',
    )
    act(() => taskCheckbox?.click())
    expect(useTaskWorkspaceStore.getState().selectedTaskIds).toEqual(['task_theme_2'])
    expect(container.textContent).toContain('1 selected')
    const phaseTrigger = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.getAttribute('aria-label')?.startsWith('Implementation phase'),
    )
    act(() => phaseTrigger?.click())
    const phaseOption = Array.from(
      document.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    ).find((item) => item.textContent?.includes('Product features'))
    expect(phaseOption).not.toBeUndefined()
    act(() => phaseOption?.click())
    expect(useTaskWorkspaceStore.getState().phaseId).toBe('phase-features')
    expect(container.textContent).toContain('Search transaction tasks')
    expect(container.textContent).not.toContain('Theme a canvas node')

    const boardTab = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      (tab) => tab.textContent?.includes('Board'),
    )
    act(() => boardTab?.click())
    expect(container.querySelector('[aria-label="Search tasks"]')).toBeNull()
    expect(
      Array.from(container.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('Filter'),
      ),
    ).toBe(false)
    expect(container.textContent).toContain('Search transaction tasks')
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe(
      '33',
    )
    expect(container.textContent).not.toContain('Theme a canvas node')
    expect(useTaskWorkspaceStore.getState().selectedTaskIds).toEqual(['task_theme_2'])
    expect(container.textContent).not.toContain('Group by')
    expect(container.textContent).toContain('Not started')
    expect(container.textContent).toContain('Project foundation')
    expect(container.querySelector('[aria-label="Select Not started tasks"]')).not.toBeNull()
    const cardCheckbox = container.querySelector<HTMLButtonElement>(
      '[aria-label="Select Search transaction tasks"]',
    )
    act(() => cardCheckbox?.click())
    expect(useTaskWorkspaceStore.getState().selectedTaskIds).toEqual([
      'task_theme_2',
      'task_theme_3',
    ])
    // Card checkbox toggles selection only; it must not open Task Detail.
    expect(useTaskWorkspaceStore.getState().workspace?.selectedTaskId ?? null).toBeNull()
    const columnCheckbox = container.querySelector<HTMLButtonElement>(
      '[aria-label="Select Not started tasks"]',
    )
    act(() => columnCheckbox?.click())
    // Column deselect is scoped to this column + phase; task_theme_2 is preserved.
    expect(useTaskWorkspaceStore.getState().selectedTaskIds).toEqual(['task_theme_2'])
    const cardButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="View task details: Search transaction tasks"]',
    )
    act(() => cardButton?.click())
    expect(useTaskWorkspaceStore.getState().workspace?.selectedTaskId).toBe('task_theme_3')
    const inspector = container.querySelector('[aria-label="Task details"]')
    expect(inspector?.textContent).toContain('Search transaction tasks')
    expect(inspector?.textContent).toContain('Project foundation')
    expect(inspector?.textContent).toContain('Not started')
    expect(inspector?.textContent).toContain('Product features')
    expect(inspector?.textContent).toContain('Important')
    expect(inspector?.textContent).toContain('Dependencies')
    const prerequisiteButton = Array.from(inspector?.querySelectorAll('button') ?? []).find(
      (button) => button.textContent?.includes('Connect the canvas dependency'),
    )
    act(() => prerequisiteButton?.click())
    expect(useTaskWorkspaceStore.getState().workspace?.selectedTaskId).toBe('task_theme_2')

    const mapTab = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      (tab) => tab.textContent?.includes('Map'),
    )
    act(() => mapTab?.click())
    expect(container.querySelector('[aria-label="Search tasks"]')).toBeNull()
    expect(
      Array.from(container.querySelectorAll('[data-testid^="tasks-container-"]')).some((node) =>
        node.textContent?.includes('Search transaction tasks'),
      ),
    ).toBe(true)
    expect(toolbar?.textContent).toContain('1/3')
    expect(container.querySelector('[aria-label="Implementation phases"]')).toBeNull()
  })

  it('scopes the Canvas to the shared phase while progress stays global (R38.38)', () => {
    act(() => useTaskWorkspaceStore.getState().setPhaseId('phase-features'))
    act(() => {
      root.render(
        <ThemeProvider defaultPreference="light">
          <TaskWorkspaceViews />
        </ThemeProvider>,
      )
    })

    // The shared toolbar carries the phase control in Canvas too, and the
    // global progress indicator still counts every canonical task (§8).
    const phaseTrigger = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.getAttribute('aria-label')?.startsWith('Implementation phase'),
    )
    expect(phaseTrigger?.textContent).toContain('Product features')
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('0')
    expect(container.textContent).toContain('0/3')
    // R39.1: Phases is the default view; switch to Map for canvas scoping.
    const mapTabScoped = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.includes('Map'))
    act(() => mapTabScoped?.click())

    // Local Canvas counts scope to the phase: only the features task remains.
    const flowNodes = Array.from(container.querySelectorAll('.react-flow__node'))
    const scopedContainer = flowNodes.find((node) =>
      node.textContent?.includes('Search transaction tasks'),
    )
    expect(scopedContainer).not.toBeUndefined()
    expect(scopedContainer?.textContent).toContain('0/1')
    expect(flowNodes.some((node) => node.textContent?.includes('Theme a canvas node'))).toBe(false)
  })
})
