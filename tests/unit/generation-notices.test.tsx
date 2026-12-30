// @vitest-environment jsdom
import { act, useReducer } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import {
  GenerationFailureNotices,
  useGenerationStartNotice,
} from '@/features/generation/components/generation-notices'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const state = vi.hoisted(() => ({
  operations: {} as Record<string, unknown>,
  assistantVisible: false,
  setAssistantOpen: vi.fn(),
  setTarget: vi.fn(),
  render: () => {},
}))

// The notices only read the lifecycle and the visibility of the assistant.
vi.mock('@/features/generation/generation-workflow', () => ({
  useGenerationWorkflow: () => ({ operations: state.operations }),
}))
vi.mock('@/features/project-assistant/project-assistant-provider', () => ({
  useProjectAssistant: () => state,
}))

describe('floating generation notices', () => {
  let container: HTMLDivElement
  let root: Root
  let router: ReturnType<typeof build>
  const retry = vi.fn()

  function StartHost() {
    const notice = useGenerationStartNotice(retry)
    return (
      <button type="button" onClick={() => notice.report('design', 'The Spec could not be saved.')}>
        Fail to start
      </button>
    )
  }

  function build() {
    const rootRoute = createRootRoute({
      component: function Host() {
        const [, render] = useReducer((count: number) => count + 1, 0)
        state.render = render
        return (
          <ToastProvider>
            <GenerationFailureNotices projectId="proj_1" />
            <Outlet />
          </ToastProvider>
        )
      },
    })
    const page = (path: string) =>
      createRoute({ getParentRoute: () => rootRoute, path, component: StartHost })
    return createRouter({
      routeTree: rootRoute.addChildren([page('/'), page('/projects/$projectId/design')]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })
  }

  const render = () =>
    act(async () => {
      root.render(<RouterProvider router={router} />)
    })

  async function show(status: string, assistantVisible: boolean) {
    state.operations = { design: { operationId: 'op_1', status } }
    state.assistantVisible = assistantVisible
    await act(async () => state.render())
  }

  const text = () => document.body.textContent ?? ''
  const press = (label: string) =>
    act(async () => {
      Array.from(document.body.querySelectorAll('button'))
        .find((button) => button.textContent === label)
        ?.click()
    })

  beforeEach(async () => {
    state.operations = {}
    state.assistantVisible = false
    vi.clearAllMocks()
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    router = build()
    await render()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('announces a failure nobody could see and leads to its response', async () => {
    await show('generating', false)
    await show('failed', false)
    expect(text()).toContain("Couldn't finish the design")

    await press('View details')
    expect(state.setAssistantOpen).toHaveBeenCalledWith(true)
    expect(state.setTarget).toHaveBeenCalledWith('design')
    expect(router.state.location.pathname).toBe('/projects/proj_1/design')
  })

  it('stays silent when the assistant already shows the failure, also after it closes', async () => {
    await show('generating', true)
    await show('failed', true)
    expect(text()).not.toContain("Couldn't finish the design")
    await show('failed', false)
    expect(text()).not.toContain("Couldn't finish the design")
  })

  it('does not announce a failure from an earlier visit', async () => {
    await show('failed', false)
    expect(text()).not.toContain("Couldn't finish the design")
  })

  it('reports a generation that could not start and retries that target', async () => {
    await press('Fail to start')
    expect(text()).toContain('The Spec could not be saved.')
    await press('Retry')
    expect(retry).toHaveBeenCalledExactlyOnceWith('design')
  })
})
