// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { TaskCanvas } from '@/features/tasks/components/task-canvas'
import { TaskInspector } from '@/features/tasks/components/task-inspector'
import { initializeTaskWorkspace, setTaskStatus } from '@/features/tasks/domain/task-commands'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import { ThemeProvider } from '@/lib/theme'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const NOW = '2026-12-19T00:00:00.000Z'

const HIERARCHY: FeatureHierarchyNode[] = [
  {
    id: 'root',
    kind: 'project',
    parentId: null,
    title: 'Ledger',
    description: '',
    priority: null,
    order: 0,
  },
  {
    id: 'area_tx',
    kind: 'module',
    parentId: 'root',
    title: 'Transactions',
    description: '',
    priority: null,
    order: 0,
  },
  {
    id: 'cap_add',
    kind: 'feature',
    parentId: 'area_tx',
    title: 'Add transaction',
    description: '',
    priority: 'must-have',
    order: 0,
  },
  {
    id: 'beh_amount',
    kind: 'subfeature',
    parentId: 'cap_add',
    title: 'Enter amount',
    description: '',
    priority: 'must-have',
    order: 0,
  },
  {
    id: 'beh_category',
    kind: 'subfeature',
    parentId: 'cap_add',
    title: 'Select category',
    description: '',
    priority: null,
    order: 1,
  },
]

function makeWorkspace() {
  const base = initializeTaskWorkspace(
    'proj_build_map',
    {
      operationId: 'op_build_map',
      projectId: 'proj_build_map',
      sourcePrdRevision: 'prd-1',
      sourceAcRevision: 'ac-1',
      sourceFeatureRevision: 'features-1',
      sourceStackRevision: 'stack-1',
      generatedAt: NOW,
      tasks: [
        {
          id: 'task_amount',
          displayId: 'T-001',
          title: 'Build amount input',
          description: '',
          groupId: 'features',
          featureIds: ['cap_add'],
          subfeatureIds: ['beh_amount'],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: [],
          status: 'To do',
        },
        {
          id: 'task_category',
          displayId: 'T-002',
          title: 'Implement category selection',
          description: '',
          groupId: 'features',
          featureIds: ['cap_add'],
          subfeatureIds: ['beh_category'],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: [],
          status: 'Done',
        },
        {
          id: 'task_persist',
          displayId: 'T-003',
          title: 'Persist transaction',
          description: '',
          groupId: 'features',
          featureIds: ['cap_add'],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: ['task_amount'],
          status: 'To do',
        },
        {
          id: 'task_validation',
          displayId: 'T-004',
          title: 'Validate amount boundary',
          description: '',
          groupId: 'features',
          featureIds: ['cap_add'],
          subfeatureIds: ['beh_amount'],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: [],
          status: 'To do',
        },
      ],
    },
    NOW,
  )
  return setTaskStatus(base, 'task_category', 'Done').state
}

describe('Build Map hierarchy UI', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    useTaskWorkspaceStore.getState().resetTaskStore()
    useTaskWorkspaceStore.getState().initializeProjectTasks('proj_build_map', makeWorkspace())
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    }
    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      })
    }
    container = document.createElement('div')
    container.style.width = '1280px'
    container.style.height = '800px'
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    useTaskWorkspaceStore.getState().resetTaskStore()
    vi.restoreAllMocks()
  })

  it('names where a task comes from instead of showing internal ids', () => {
    const workspace = makeWorkspace()
    useTaskWorkspaceStore.getState().resetTaskStore()
    useTaskWorkspaceStore.getState().initializeProjectTasks('proj_build_map', {
      ...workspace,
      tasks: workspace.tasks.map((task) => ({ ...task, sourceRequirementIds: ['sec_entry'] })),
    })
    useTaskWorkspaceStore.getState().selectTask('task_amount')

    act(() => {
      root.render(
        <TaskInspector
          hierarchyNodes={HIERARCHY}
          requirementTitles={new Map([['sec_entry', 'Recording transactions']])}
          onNavigateRequirement={() => undefined}
          onClose={() => undefined}
        />,
      )
    })

    const references = [...container.querySelectorAll('button')].map((button) => button.textContent)
    expect(references).toContain('Requirement: Recording transactions')
    expect(references).toContain('Capability: Add transaction')
    expect(container.textContent).not.toContain('sec_entry')
    expect(container.textContent).not.toContain('cap_add')
  })

  it('embeds behaviors in capabilities and attaches implementation tasks directly', () => {
    act(() => {
      root.render(
        <ThemeProvider defaultPreference="light">
          <TaskCanvas hierarchyNodes={HIERARCHY} />
        </ThemeProvider>,
      )
    })

    const capabilityNode = container.querySelector<HTMLElement>('[data-node-kind="feature"]')
    expect(capabilityNode).not.toBeNull()
    expect(capabilityNode?.textContent).toContain('Add transaction')
    expect(capabilityNode?.textContent).toContain('Must')
    expect(capabilityNode?.textContent).toContain('Capability · 2 behaviors')
    expect(capabilityNode?.textContent).toContain('Enter amount')
    expect(capabilityNode?.textContent).toContain('Select category')
    expect(container.querySelector('[data-node-kind="subfeatures-container"]')).toBeNull()
    expect(container.querySelector('[data-node-kind="subfeature"]')).toBeNull()

    const areaNode = container.querySelector<HTMLElement>('[data-node-kind="module"]')
    expect(areaNode?.textContent).toContain('Transactions')
    expect(areaNode?.textContent).toContain('1 capability')

    const taskGroup = container.querySelector<HTMLElement>(
      '[data-testid="tasks-container-cap_add"]',
    )
    expect(taskGroup).not.toBeNull()
    expect(taskGroup?.textContent).toContain('Implementation tasks')
    expect(taskGroup?.textContent).toContain('1/4')
    expect(taskGroup?.textContent).toContain('Build amount input')
    expect(taskGroup?.textContent).toContain('Implement category selection')
    expect(taskGroup?.textContent).toContain('Persist transaction')
    expect(taskGroup?.textContent).not.toContain('Validate amount boundary')

    // Direct access to every task beyond the preview shows each task and the
    // behavior/capability it directly belongs to.
    const viewAll = taskGroup?.querySelector<HTMLButtonElement>(
      'button[aria-label^="View all 4 tasks"]',
    )
    expect(viewAll).not.toBeNull()
    act(() => viewAll?.click())
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog?.textContent).toContain('Implementation tasks for Add transaction')
    expect(dialog?.textContent).toContain('Validate amount boundary')
    expect(dialog?.textContent).toContain('Enter amount')

    const lastTask = Array.from(
      dialog?.querySelectorAll<HTMLButtonElement>('li button') ?? [],
    ).find((button) => button.textContent?.includes('Validate amount boundary'))
    act(() => lastTask?.click())
    expect(useTaskWorkspaceStore.getState().workspace?.selectedTaskId).toBe('task_validation')
  })

  it('collapses a capability to hide its embedded behaviors and task group', () => {
    act(() => {
      root.render(
        <ThemeProvider defaultPreference="light">
          <TaskCanvas hierarchyNodes={HIERARCHY} />
        </ThemeProvider>,
      )
    })

    const collapse = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Collapse Add transaction"]',
    )
    expect(collapse).not.toBeNull()
    act(() => collapse?.click())

    const capabilityNode = container.querySelector<HTMLElement>('[data-node-kind="feature"]')
    expect(capabilityNode).not.toBeNull()
    expect(capabilityNode?.textContent).toContain('Capability · 2 behaviors')
    expect(capabilityNode?.textContent).toContain('collapsed')
    expect(capabilityNode?.textContent).not.toContain('Enter amount')
    expect(capabilityNode?.textContent).not.toContain('Select category')
    expect(container.querySelector('[data-testid="tasks-container-cap_add"]')).toBeNull()

    const expand = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Expand Add transaction"]',
    )
    act(() => expand?.click())
    expect(container.querySelector('[data-testid="tasks-container-cap_add"]')).not.toBeNull()
  })
})
