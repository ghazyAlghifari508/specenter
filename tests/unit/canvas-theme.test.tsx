// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FeatureFlow } from '@/features/feature-canvas/components/feature-flow'
import { TaskCanvas } from '@/features/tasks/components/task-canvas'
import { TaskKanbanView } from '@/features/tasks/components/task-kanban-view'
import { TaskListView } from '@/features/tasks/components/task-list-view'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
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
    const onEditWithAI = vi.fn()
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
            <TaskCanvas onEditWithAI={onEditWithAI} />
          </div>
          <div data-testid="task-list">
            <TaskListView onEditWithAI={onEditWithAI} />
          </div>
          <div data-testid="task-kanban">
            <TaskKanbanView onEditWithAI={onEditWithAI} />
          </div>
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
    const featureGrid = container.querySelector('.feature-canvas-dot-grid')
    expect(featureGrid).not.toBeNull()
    expect(featureGrid?.nextElementSibling).toBe(container.querySelector('.feature-flow'))
    expect(container.querySelector('.feature-flow .react-flow__background')).toBeNull()
    expect(container.querySelector('.feature-flow .react-flow__minimap')).not.toBeNull()
    expect(container.querySelector('button[aria-label="Add task"]')).toBeNull()
    expect(container.querySelector('button[aria-label="Edit T-001 with AI"]')).not.toBeNull()
    expect(container.textContent).not.toContain('Change status')
    expect(container.querySelector('[aria-label="Delete task"]')).toBeNull()
    const taskActions = container.querySelector<HTMLButtonElement>('.react-flow__node button')
    act(() => taskActions?.click())
    expect(container.textContent).toContain('Edit with AI')
    const listAiAction = container.querySelector<HTMLButtonElement>(
      '[data-testid="task-list"] button[aria-label="Edit T-001 with AI"]',
    )
    act(() => listAiAction?.click())
    expect(onEditWithAI).toHaveBeenCalledWith('task_theme_1')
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
})
