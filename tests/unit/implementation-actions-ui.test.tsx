// @vitest-environment jsdom
import { act, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkspaceTopbar } from '@/components/layout/main-workspace/workspace-topbar'
import { ToastProvider } from '@/components/ui/toast'
import { ImplementationPromptDialog } from '@/features/project-handoff/components/implementation-prompt-dialog'
import { Route as legacyImplementationRoute } from '@/routes/_user/projects/$projectId/implement'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const COMPLETE_PROMPT = '## Project instructions\n\nUse every current requirement.\n'

function PromptDialogHarness({
  prompt = COMPLETE_PROMPT,
  preparationError = null,
  onRetry = () => {},
}: {
  prompt?: string | null
  preparationError?: string | null
  onRetry?: () => void
}) {
  const [open, setOpen] = useState(true)
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button ref={triggerRef} type="button">
        Implementation
      </button>
      <ToastProvider>
        <ImplementationPromptDialog
          open={open}
          prompt={prompt}
          preparationError={preparationError}
          finalFocus={triggerRef}
          onOpenChange={setOpen}
          onRetry={onRetry}
        />
      </ToastProvider>
    </>
  )
}

describe('implementation actions', () => {
  let container: HTMLDivElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    container.remove()
  })

  it('shows only Implement with AI and Export ZIP in the action menu', async () => {
    const onImplementWithAI = vi.fn()
    const onOpenExport = vi.fn()
    const root = createRoot(container)

    act(() => {
      root.render(
        <WorkspaceTopbar
          projectName="Task Persist"
          activeArtifact="tasks"
          hasAc
          acNeedsReview={false}
          hasTasks
          tasksNeedsReview={false}
          saveState="saved"
          implementationAvailable
          onSelectArtifact={() => {}}
          onOpenProjectContext={() => {}}
          onNavigateFeatureCanvas={() => {}}
          onNavigateTechStack={() => {}}
          onNavigateDiscovery={() => {}}
          onBackToProjects={() => {}}
          onOpenExport={onOpenExport}
          onImplementWithAI={onImplementWithAI}
        />,
      )
    })

    const trigger = container.querySelector<HTMLButtonElement>(
      '[aria-label="Implementation actions"]',
    )!
    await act(async () => {
      trigger.click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    const menuItems = Array.from(document.body.querySelectorAll('[role="menuitem"]'))
    expect(menuItems.map((item) => item.textContent?.trim())).toEqual([
      'Implement with AI',
      'Export ZIP',
    ])

    act(() => (menuItems[0] as HTMLElement).click())
    expect(onImplementWithAI).toHaveBeenCalledTimes(1)
    await act(async () => {
      trigger.click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    const exportItem = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find(
      (item) => item.textContent?.trim() === 'Export ZIP',
    )!
    act(() => (exportItem as HTMLElement).click())
    expect(onOpenExport).toHaveBeenCalledTimes(1)

    act(() => root.unmount())
  })

  it('keeps the restricted Implement with AI action selectable for the existing upgrade flow', async () => {
    const onImplementWithAI = vi.fn()
    const root = createRoot(container)
    act(() => {
      root.render(
        <WorkspaceTopbar
          projectName="Task Persist"
          activeArtifact="tasks"
          hasAc
          acNeedsReview={false}
          hasTasks
          tasksNeedsReview={false}
          saveState="saved"
          implementationAvailable
          implementationEntitled={false}
          onSelectArtifact={() => {}}
          onOpenProjectContext={() => {}}
          onNavigateFeatureCanvas={() => {}}
          onNavigateTechStack={() => {}}
          onNavigateDiscovery={() => {}}
          onBackToProjects={() => {}}
          onOpenExport={() => {}}
          onImplementWithAI={onImplementWithAI}
        />,
      )
    })

    const trigger = container.querySelector<HTMLButtonElement>(
      '[aria-label="Implementation actions"]',
    )!
    await act(async () => {
      trigger.click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    const implementItem = document.body.querySelector<HTMLElement>('[role="menuitem"]')!
    expect(implementItem.getAttribute('aria-disabled')).toBeNull()
    expect(implementItem.querySelector('svg')).not.toBeNull()
    act(() => implementItem.click())
    expect(onImplementWithAI).toHaveBeenCalledTimes(1)

    act(() => root.unmount())
  })

  it('copies the complete prompt before closing and announces success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const root = createRoot(container)

    act(() => root.render(<PromptDialogHarness />))
    const copyButton = Array.from(document.body.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Copy prompt',
    )!
    await act(async () => {
      ;(copyButton as HTMLButtonElement).click()
      await new Promise((resolve) => setTimeout(resolve, 200))
    })

    expect(writeText).toHaveBeenCalledWith(COMPLETE_PROMPT)
    expect(container.textContent).not.toContain('Implement with AI')
    expect(document.body.textContent).toContain('Prompt copied.')
    expect(document.activeElement).toBe(container.querySelector('button'))

    act(() => root.unmount())
  })

  it('keeps the prompt open and selectable when clipboard copying fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    })
    const root = createRoot(container)

    act(() => root.render(<PromptDialogHarness />))
    const copyButton = Array.from(document.body.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Copy prompt',
    )!
    await act(async () => {
      ;(copyButton as HTMLButtonElement).click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(document.body.querySelector('[aria-label="Implementation prompt"]')?.textContent).toBe(
      COMPLETE_PROMPT,
    )
    expect(document.body.textContent).toContain('Could not copy the prompt.')

    act(() => root.unmount())
  })

  it('offers retry when prompt preparation fails', () => {
    const onRetry = vi.fn()
    const root = createRoot(container)

    act(() =>
      root.render(
        <PromptDialogHarness
          prompt={null}
          preparationError="Prompt preparation failed."
          onRetry={onRetry}
        />,
      ),
    )
    const retry = Array.from(document.body.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Retry',
    )!
    act(() => (retry as HTMLButtonElement).click())
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(
      (document.body.querySelector('button[disabled]') as HTMLButtonElement)?.textContent,
    ).toContain('Copy prompt')

    act(() => root.unmount())
  })

  it('keeps the legacy implementation route as a safe compatibility redirect', () => {
    const beforeLoad = legacyImplementationRoute.options.beforeLoad as
      | ((input: { params: { projectId: string } }) => unknown)
      | undefined
    expect(beforeLoad).toBeTypeOf('function')
    let routeRedirect: unknown
    try {
      beforeLoad?.({ params: { projectId: 'legacy-project' } })
    } catch (error) {
      routeRedirect = error
    }
    expect(routeRedirect).toMatchObject({
      options: {
        to: '/projects/$projectId/tasks',
        params: { projectId: 'legacy-project' },
      },
    })
  })
})
