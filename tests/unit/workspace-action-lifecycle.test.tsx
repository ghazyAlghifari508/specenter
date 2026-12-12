// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  resolveWorkspacePrimaryAction,
  WORKSPACE_PRIMARY_ACTION_LABELS,
} from '@/components/layout/main-workspace/workspace-actions'
import { WorkspaceTopbar } from '@/components/layout/main-workspace/workspace-topbar'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('resolveWorkspacePrimaryAction', () => {
  it('maps Spec only to Generate AC', () => {
    expect(
      resolveWorkspacePrimaryAction({ activeArtifact: 'prd', hasAc: false, hasTasks: false }),
    ).toBe('generate-ac')
  })

  it('maps Spec with committed AC to Open AC', () => {
    expect(
      resolveWorkspacePrimaryAction({ activeArtifact: 'prd', hasAc: true, hasTasks: false }),
    ).toBe('open-ac')
  })

  it('maps AC without committed Design to Generate Design', () => {
    expect(
      resolveWorkspacePrimaryAction({ activeArtifact: 'ac', hasAc: true, hasTasks: false }),
    ).toBe('generate-design')
  })

  it('maps AC with committed Design to Open Design', () => {
    expect(
      resolveWorkspacePrimaryAction({
        activeArtifact: 'ac',
        hasAc: true,
        hasDesign: true,
        hasTasks: false,
      }),
    ).toBe('open-design')
  })

  it('maps AC to Generate Tasks only when Design is committed or not applicable', () => {
    expect(
      resolveWorkspacePrimaryAction({
        activeArtifact: 'ac',
        hasAc: true,
        designNotApplicable: true,
        hasTasks: false,
      }),
    ).toBe('generate-tasks')
    expect(
      resolveWorkspacePrimaryAction({
        activeArtifact: 'design',
        hasAc: true,
        hasDesign: true,
        hasTasks: false,
      }),
    ).toBe('generate-tasks')
  })

  it('lets committed Tasks take precedence outside the legacy AC case', () => {
    for (const activeArtifact of ['prd', 'design', 'tasks'] as const) {
      expect(resolveWorkspacePrimaryAction({ activeArtifact, hasAc: true, hasTasks: true })).toBe(
        'implementation',
      )
    }
    expect(
      resolveWorkspacePrimaryAction({
        activeArtifact: 'ac',
        hasAc: true,
        hasDesign: true,
        hasTasks: true,
      }),
    ).toBe('implementation')
    expect(
      resolveWorkspacePrimaryAction({
        activeArtifact: 'ac',
        hasAc: true,
        designNotApplicable: true,
        hasTasks: true,
      }),
    ).toBe('implementation')
  })

  it('still offers Generate Design on AC for legacy Tasks without Design', () => {
    expect(
      resolveWorkspacePrimaryAction({ activeArtifact: 'ac', hasAc: true, hasTasks: true }),
    ).toBe('generate-design')
  })

  it('never exposes Implementation before Tasks commit or during generation', () => {
    expect(
      resolveWorkspacePrimaryAction({ activeArtifact: 'ac', hasAc: true, hasTasks: false }),
    ).not.toBe('implementation')
    expect(
      resolveWorkspacePrimaryAction({
        activeArtifact: 'prd',
        hasAc: false,
        hasTasks: true,
        generationPending: true,
      }),
    ).toBeNull()
    expect(
      resolveWorkspacePrimaryAction({ activeArtifact: 'tasks', hasAc: true, hasTasks: false }),
    ).toBeNull()
  })

  it('keeps the approved primary labels', () => {
    expect(WORKSPACE_PRIMARY_ACTION_LABELS).toEqual({
      'generate-ac': 'Generate AC',
      'open-ac': 'Open AC',
      'generate-design': 'Generate Design',
      'open-design': 'Open Design',
      'generate-tasks': 'Generate tasks',
    })
  })
})

interface TopbarRenderOptions {
  activeArtifact: 'prd' | 'ac' | 'design' | 'tasks'
  hasAc: boolean
  hasDesign?: boolean
  designNotApplicable?: boolean
  hasTasks: boolean
  generationPending?: boolean
  implementationEntitled?: boolean
  onPrimaryAction?: () => void
  onImplementWithAI?: () => void
  onOpenExport?: () => void
}

describe('workspace topbar lifecycle actions', () => {
  let container: HTMLDivElement
  const roots: ReturnType<typeof createRoot>[] = []

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    for (const root of roots.splice(0)) {
      act(() => root.unmount())
    }
    container.remove()
    // Radix portals outlive the container; clear them so menus never leak across tests.
    document.body.replaceChildren()
  })

  function renderTopbar({
    activeArtifact,
    hasAc,
    hasDesign,
    designNotApplicable,
    hasTasks,
    generationPending,
    implementationEntitled,
    onPrimaryAction = vi.fn(),
    onImplementWithAI = vi.fn(),
    onOpenExport = vi.fn(),
  }: TopbarRenderOptions) {
    const root = createRoot(container)
    roots.push(root)
    act(() => {
      root.render(
        <WorkspaceTopbar
          projectName="Lifecycle Project"
          activeArtifact={activeArtifact}
          hasAc={hasAc}
          acNeedsReview={false}
          hasDesign={hasDesign}
          designNotApplicable={designNotApplicable}
          hasTasks={hasTasks}
          tasksNeedsReview={false}
          saveState="saved"
          generationPending={generationPending}
          implementationAvailable
          implementationEntitled={implementationEntitled}
          onSelectArtifact={() => {}}
          onOpenProjectContext={() => {}}
          onNavigateFeatureCanvas={() => {}}
          onNavigateTechStack={() => {}}
          onNavigateDiscovery={() => {}}
          onBackToProjects={() => {}}
          onOpenExport={onOpenExport}
          onImplementWithAI={onImplementWithAI}
          onPrimaryAction={onPrimaryAction}
        />,
      )
    })
    return root
  }

  function visibleButtons(): HTMLButtonElement[] {
    return Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
  }

  function buttonByText(text: string): HTMLButtonElement | undefined {
    return visibleButtons().find((button) => button.textContent?.trim() === text)
  }

  it('shows Generate AC only when Spec exists alone, with no standalone Export', () => {
    renderTopbar({ activeArtifact: 'prd', hasAc: false, hasTasks: false })
    expect(buttonByText('Generate AC')).toBeTruthy()
    expect(buttonByText('Export')).toBeUndefined()
    expect(container.querySelector('[aria-label="Implementation actions"]')).toBeNull()
  })

  it('shows Open AC with a trailing right arrow when AC is committed and Tasks is not', () => {
    const onPrimaryAction = vi.fn()
    renderTopbar({
      activeArtifact: 'prd',
      hasAc: true,
      hasTasks: false,
      onPrimaryAction,
    })
    const openAc = buttonByText('Open AC')
    expect(openAc).toBeTruthy()
    // Exactly one icon (the right arrow after the label); no terminal/external-link icon.
    expect(openAc?.querySelectorAll('svg')).toHaveLength(1)
    expect(buttonByText('Export')).toBeUndefined()
    expect(container.querySelector('[aria-label="Implementation actions"]')).toBeNull()
    act(() => openAc?.click())
    expect(onPrimaryAction).toHaveBeenCalledTimes(1)
  })

  it('shows Generate Design in the AC workspace before Design commit', () => {
    renderTopbar({ activeArtifact: 'ac', hasAc: true, hasTasks: false })
    expect(buttonByText('Generate Design')).toBeTruthy()
    expect(buttonByText('Generate tasks')).toBeUndefined()
    expect(buttonByText('Open AC')).toBeUndefined()
    expect(buttonByText('Export')).toBeUndefined()
    expect(container.querySelector('[aria-label="Implementation actions"]')).toBeNull()
  })

  it('shows Generate Tasks in the AC workspace for non-UI projects, and in Design once committed', () => {
    renderTopbar({ activeArtifact: 'ac', hasAc: true, designNotApplicable: true, hasTasks: false })
    expect(buttonByText('Generate tasks')).toBeTruthy()
    expect(buttonByText('Generate Design')).toBeUndefined()
  })

  it('shows Generate Tasks in the Design workspace once Design is committed', () => {
    renderTopbar({ activeArtifact: 'design', hasAc: true, hasDesign: true, hasTasks: false })
    expect(buttonByText('Generate tasks')).toBeTruthy()
    expect(buttonByText('Generate Design')).toBeUndefined()
    expect(container.querySelector('[aria-label="Implementation actions"]')).toBeNull()
  })

  it.each(['prd', 'design', 'tasks'] as const)(
    'shows the same Implementation dropdown (no primary action, no standalone Export) in the %s workspace after Tasks commit',
    async (activeArtifact) => {
      const onImplementWithAI = vi.fn()
      const onOpenExport = vi.fn()
      renderTopbar({
        activeArtifact,
        hasAc: true,
        hasTasks: true,
        onImplementWithAI,
        onOpenExport,
      })

      const trigger = container.querySelector<HTMLButtonElement>(
        '[aria-label="Implementation actions"]',
      )!
      expect(trigger).toBeTruthy()
      expect(trigger.textContent?.trim()).toBe('Implementation')
      // Text + chevron only: the single svg is the chevron, no terminal icon.
      expect(trigger.querySelectorAll('svg')).toHaveLength(1)
      expect(buttonByText('Generate AC')).toBeUndefined()
      expect(buttonByText('Open AC')).toBeUndefined()
      expect(buttonByText('Generate tasks')).toBeUndefined()
      expect(buttonByText('Export')).toBeUndefined()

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
    },
  )

  it('shows Generate Design instead of Implementation on AC for legacy Tasks without Design', () => {
    renderTopbar({ activeArtifact: 'ac', hasAc: true, hasTasks: true })
    expect(buttonByText('Generate Design')).toBeTruthy()
    expect(container.querySelector('[aria-label="Implementation actions"]')).toBeNull()
  })

  it('does not expose Implementation while generation is in progress', () => {
    renderTopbar({
      activeArtifact: 'ac',
      hasAc: true,
      hasTasks: true,
      generationPending: true,
    })
    expect(container.querySelector('[aria-label="Implementation actions"]')).toBeNull()
  })

  it('keeps Implement with AI selectable for unentitled plans so the upgrade flow can open', async () => {
    const onImplementWithAI = vi.fn()
    renderTopbar({
      activeArtifact: 'prd',
      hasAc: true,
      hasTasks: true,
      implementationEntitled: false,
      onImplementWithAI,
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
    act(() => implementItem.click())
    expect(onImplementWithAI).toHaveBeenCalledTimes(1)
  })
})
