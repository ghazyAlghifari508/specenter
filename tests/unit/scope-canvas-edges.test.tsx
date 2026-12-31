// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FeatureFlow } from '@/features/feature-canvas/components/feature-flow'
import { computeHierarchyLayoutPositions } from '@/features/feature-canvas/layout/elk-layout'
import { TaskCanvas } from '@/features/tasks/components/task-canvas'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import { ThemeProvider } from '@/lib/theme'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Lets the test stop React Flow from re-measuring, which is the window between a
// node update and the next resize notification in a real browser.
let measuring = true

class MeasuringResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(target: Element) {
    if (!measuring) return
    const entry = { target } as ResizeObserverEntry
    this.callback([entry], this)
  }
  unobserve() {}
  disconnect() {}
}

function area(id: string, order: number): FeatureHierarchyNode {
  return {
    id,
    kind: 'module',
    parentId: 'root',
    title: id,
    description: id,
    priority: null,
    order,
  }
}

const projectRoot: FeatureHierarchyNode = {
  id: 'root',
  kind: 'project',
  parentId: null,
  title: 'StockTrack',
  description: 'Inventory.',
  priority: null,
  order: 0,
}

describe('canvas connectors while areas arrive', () => {
  let container: HTMLDivElement
  let root: Root
  const size = { width: 'offsetWidth', height: 'offsetHeight' } as const
  const originals = Object.values(size).map(
    (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
  )

  beforeEach(() => {
    measuring = true
    useTaskWorkspaceStore.getState().resetTaskStore()
    useTaskWorkspaceStore.getState().initializeProjectTasks(
      'proj_canvas',
      initializeTaskWorkspace(
        'proj_canvas',
        {
          operationId: 'op_canvas',
          projectId: 'proj_canvas',
          sourcePrdRevision: 'prd-1',
          sourceAcRevision: 'ac-1',
          sourceFeatureRevision: 'features-1',
          sourceStackRevision: 'stack-1',
          generatedAt: '2026-12-31T00:00:00.000Z',
          tasks: [],
        },
        '2026-12-31T00:00:00.000Z',
      ),
    )
    vi.stubGlobal('ResizeObserver', MeasuringResizeObserver)
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        m22 = 1
      },
    )
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    )
    for (const [name] of originals) {
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => 200 })
    }
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    useTaskWorkspaceStore.getState().resetTaskStore()
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor)
    }
    vi.unstubAllGlobals()
  })

  async function mount(element: ReactElement) {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <div style={{ width: '1280px', height: '800px' }}>{element}</div>
        </ThemeProvider>,
      )
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  }

  const drawnConnectors = () =>
    [...container.querySelectorAll('.react-flow__edge')].map((edge) => edge.getAttribute('data-id'))

  const scopeCanvas = (nodes: FeatureHierarchyNode[]) => (
    <FeatureFlow
      nodes={nodes}
      positions={computeHierarchyLayoutPositions(nodes)}
      collapsedIds={[]}
      selectedNodeIds={[]}
      fitViewNonce={0}
      viewport={null}
      isGenerating
      pendingArea={false}
      onSelectNodes={() => undefined}
      onToggleCollapse={() => undefined}
      onViewportChange={() => undefined}
    />
  )

  it.each([
    ['Scope', scopeCanvas],
    ['Build', (nodes: FeatureHierarchyNode[]) => <TaskCanvas hierarchyNodes={nodes} />],
  ])('keeps the connectors of the %s canvas while another area is added', async (_, canvas) => {
    await mount(canvas([projectRoot, area('products', 0)]))
    const connected = drawnConnectors()
    expect(connected).toHaveLength(1)

    measuring = false
    await mount(canvas([projectRoot, area('products', 0), area('suppliers', 1)]))

    expect(drawnConnectors()).toEqual(expect.arrayContaining(connected))
  })
})
