// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  WorkspaceLayout,
  type WorkspaceLayoutProps,
} from '@/components/layout/main-workspace/workspace-layout'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function props(overrides: Partial<WorkspaceLayoutProps> = {}): WorkspaceLayoutProps {
  return {
    projectName: 'Test project',
    activeArtifact: 'design',
    hasAc: true,
    acNeedsReview: false,
    hasTasks: true,
    tasksNeedsReview: false,
    saveState: 'saved',
    implementationAvailable: false,
    implementationEntitled: false,
    implementationAccessLoading: false,
    activePanel: null,
    onTogglePanel: () => undefined,
    onClosePanel: () => undefined,
    onSelectArtifact: () => undefined,
    onNavigateFeatureCanvas: () => undefined,
    onNavigateTechStack: () => undefined,
    onNavigateDiscovery: () => undefined,
    onBackToProjects: () => undefined,
    onOpenExport: () => undefined,
    onPrimaryAction: () => undefined,
    onRetrySave: () => undefined,
    children: <div data-testid="workspace-child">canvas</div>,
    ...overrides,
  }
}

describe('WorkspaceLayout (R38.36.4)', () => {
  let container: HTMLDivElement

  function renderWithProviders(node: ReactNode): ReactNode {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
  }
  let root: Root

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  function mainInnerWrapper(): HTMLElement {
    const main = container.querySelector('main')!
    expect(main).not.toBeNull()
    return main.firstElementChild as HTMLElement
  }

  it('caps document workspaces at the centered column by default', () => {
    act(() => root.render(renderWithProviders(<WorkspaceLayout {...props()} />)))
    expect(mainInnerWrapper().className).toContain('xl:max-w-[1180px]')
    expect(mainInnerWrapper().className).toContain('mx-auto')
  })

  it('lets canvas surfaces span the full main width with no centered cap', () => {
    act(() =>
      root.render(renderWithProviders(<WorkspaceLayout {...props({ canvasSurface: true })} />)),
    )
    expect(mainInnerWrapper().className).not.toContain('1180px')
    expect(mainInnerWrapper().className).not.toContain('mx-auto')
    expect(container.querySelector('[data-testid="workspace-child"]')).not.toBeNull()
  })

  it('collapses the retained secondary panel to zero width with no separator', () => {
    act(() =>
      root.render(
        renderWithProviders(
          <WorkspaceLayout
            {...props({ activePanel: 'ai', secondaryPanelContent: <div>assistant</div> })}
          />,
        ),
      ),
    )
    const openAside = container.querySelector('aside[aria-label="Workspace secondary panel"]')!
    expect(openAside.className).toContain('lg:w-[300px]')

    // Close: content retained for state, but the panel must release all width.
    act(() =>
      root.render(renderWithProviders(<WorkspaceLayout {...props({ activePanel: null })} />)),
    )
    const closedAside = container.querySelector('aside[aria-label="Workspace secondary panel"]')!
    expect(closedAside).not.toBeNull()
    expect(closedAside.getAttribute('aria-hidden')).toBe('true')
    expect(closedAside.className).toContain('lg:w-0')
    expect(closedAside.className).toContain('lg:border-r-0')
    expect(closedAside.className).not.toContain('lg:w-[300px]')
  })
})
