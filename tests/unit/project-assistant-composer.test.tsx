// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  COMPOSER_TEXTAREA_MAX_HEIGHT,
  COMPOSER_TEXTAREA_MIN_HEIGHT,
  resolveComposerMaxHeight,
} from '@/features/project-assistant/components/composer-autosize'
import {
  ProjectAssistantPanel,
  type ProjectAssistantPanelProps,
} from '@/features/project-assistant/components/project-assistant-panel'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function createHandlers() {
  return {
    onDraftChange: vi.fn(),
    onTargetChange: vi.fn(),
    onSubmit: vi.fn(),
    onClose: vi.fn(),
    onNewConversation: vi.fn(),
    onSelectConversation: vi.fn(),
    onStop: vi.fn(),
    onRetry: vi.fn(),
    onDismissError: vi.fn(),
    onApplyProposal: vi.fn(),
    onDiscardProposal: vi.fn(),
    onReviewProposal: vi.fn(),
    onClearContext: vi.fn(),
  }
}

function baseProps(handlers: ReturnType<typeof createHandlers>): ProjectAssistantPanelProps {
  return {
    conversation: null,
    conversations: [],
    target: 'prd',
    availableTargets: { prd: true, ac: true, tasks: true },
    draft: '',
    isGenerating: false,
    error: null,
    proposalViews: {},
    selectedContext: null,
    ...handlers,
  }
}

function stubScrollHeight(textarea: HTMLTextAreaElement, get: () => number) {
  Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get })
}

describe('assistant composer auto-growth', () => {
  let container: HTMLElement
  let root: Root
  let handlers: ReturnType<typeof createHandlers>

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    handlers = createHandlers()
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
    vi.restoreAllMocks()
  })

  function render(overrides: Partial<ProjectAssistantPanelProps> = {}) {
    return act(async () => {
      root.render(<ProjectAssistantPanel {...baseProps(handlers)} {...overrides} />)
    })
  }

  function composer() {
    return container.querySelector<HTMLElement>('[data-testid="project-assistant-composer"]')!
  }

  function textarea() {
    return container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Ask anything about your project"]',
    )!
  }

  it('derives the effective maximum from the panel height and the normal cap', () => {
    expect(resolveComposerMaxHeight(800)).toBe(240)
    expect(resolveComposerMaxHeight(2000)).toBe(COMPOSER_TEXTAREA_MAX_HEIGHT)
    expect(resolveComposerMaxHeight(450)).toBe(180)
    expect(resolveComposerMaxHeight(40)).toBe(COMPOSER_TEXTAREA_MIN_HEIGHT)
    expect(resolveComposerMaxHeight(0)).toBe(COMPOSER_TEXTAREA_MAX_HEIGHT)
  })

  it('starts compact, grows with the content and caps with internal scrolling', async () => {
    await render()
    const field = textarea()
    let contentHeight = 0
    stubScrollHeight(field, () => contentHeight)

    expect(field.style.height).toBe(`${COMPOSER_TEXTAREA_MIN_HEIGHT}px`)
    expect(field.style.overflowY).toBe('hidden')
    expect(field.className).toContain('assistant-composer-textarea')

    contentHeight = 120
    await render({ draft: 'One wrapped paragraph\nthat needs several lines.' })
    expect(field.style.height).toBe('120px')
    expect(field.style.overflowY).toBe('hidden')

    contentHeight = 900
    await render({ draft: 'A very long message.\n'.repeat(40) })
    expect(field.style.height).toBe(`${COMPOSER_TEXTAREA_MAX_HEIGHT}px`)
    expect(field.style.overflowY).toBe('auto')
  })

  it('uses the responsive cap measured from the assistant panel', async () => {
    await render()
    const field = textarea()
    const panel = container.querySelector<HTMLElement>('[data-testid="project-assistant-panel"]')!
    Object.defineProperty(panel, 'clientHeight', { configurable: true, value: 450 })
    stubScrollHeight(field, () => 900)

    await render({ draft: 'A long message that wraps far beyond the cap.' })

    expect(field.style.height).toBe('180px')
    expect(field.style.overflowY).toBe('auto')
  })

  it('returns to the compact height when the draft is cleared', async () => {
    await render()
    const field = textarea()
    let contentHeight = 200
    stubScrollHeight(field, () => contentHeight)

    await render({ draft: 'Draft content' })
    expect(field.style.height).toBe('200px')
    expect(field.style.overflowY).toBe('hidden')

    contentHeight = 0
    await render({ draft: '' })
    expect(field.style.height).toBe(`${COMPOSER_TEXTAREA_MIN_HEIGHT}px`)
    expect(field.style.overflowY).toBe('hidden')
  })

  it('keeps the textarea and toolbar in separate flow regions of one surface', async () => {
    await render({ draft: 'Hello' })
    const surface = composer()
    const field = textarea()
    const toolbar = field.nextElementSibling

    expect(surface.className).toContain('bg-surface-secondary')
    expect(surface.className).toContain('rounded-[14px]')
    expect(surface.className).toContain('p-3')
    expect(surface.className).not.toContain('border')
    expect(surface.className).not.toContain('shadow')
    expect(field.className).not.toContain('border')
    expect(field.className).not.toContain('shadow')
    expect(toolbar).not.toBeNull()
    expect(toolbar?.className).not.toContain('absolute')
    expect(toolbar?.className).toContain('mt-2')
    expect(toolbar?.querySelector('button[aria-label^="Select artifact target"]')).not.toBeNull()
    expect(toolbar?.querySelector('button[aria-label="Send message"]')).not.toBeNull()
  })

  it('focuses the textarea from the composer padding without stealing control clicks', async () => {
    await render()
    const field = textarea()
    const surface = composer()

    await act(async () => {
      surface.click()
    })
    expect(document.activeElement).toBe(field)

    field.blur()
    const targetButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="Select artifact target"]',
    )!
    await act(async () => {
      targetButton.click()
    })
    expect(document.activeElement).not.toBe(field)
  })

  it('submits the trimmed draft and resets after the draft clears', async () => {
    await render({ draft: 'Draft' })
    const field = textarea()
    let contentHeight = 160
    stubScrollHeight(field, () => contentHeight)
    await render({ draft: '  Explain the risks.  ' })

    const sendButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Send message"]',
    )!
    await act(async () => {
      sendButton.click()
    })
    expect(handlers.onSubmit).toHaveBeenCalledWith('Explain the risks.', {
      target: 'prd',
      context: null,
    })
    expect(field.style.height).toBe('160px')

    contentHeight = 0
    await render({ draft: '' })
    expect(field.style.height).toBe(`${COMPOSER_TEXTAREA_MIN_HEIGHT}px`)
  })
  it('shows sorted conversations with activity timestamps in the header menu', async () => {
    const now = Date.now()
    const older = {
      id: 'older',
      projectId: 'project-1',
      title: 'Conversation 2',
      originTarget: 'prd' as const,
      messages: [
        {
          id: 'older-user-1',
          role: 'user' as const,
          content: 'Review transaction requirements',
          createdAt: new Date(now - 2 * 60 * 60_000 - 30_000).toISOString(),
        },
      ],
      createdAt: new Date(now - 2 * 60 * 60_000).toISOString(),
      updatedAt: new Date(now - 2 * 60 * 60_000 - 30_000).toISOString(),
    }
    const active = {
      id: 'active',
      projectId: 'project-1',
      title: 'Monthly budget validation',
      originTarget: 'ac' as const,
      messages: [],
      createdAt: new Date(now - 60_000).toISOString(),
      updatedAt: new Date(now - 30_000).toISOString(),
    }
    await render({ conversation: active, conversations: [older, active] })

    const trigger = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('AI assistant'),
    )!
    await act(async () => {
      trigger.click()
    })

    const menuItems = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    expect(document.body.textContent).toContain('Conversations')
    expect(menuItems.map((item) => item.textContent)).toEqual([
      expect.stringContaining('Monthly budget validation'),
      expect.stringContaining('Review transaction requirements'),
      expect.stringContaining('New chat'),
    ])
    expect(menuItems[0]?.textContent).toContain('Just now')
    expect(menuItems[1]?.textContent).toContain('2 hours ago')
    expect(menuItems[1]?.textContent).not.toContain('PRD')
    expect(menuItems[0]?.getAttribute('aria-current')).toBe('true')
    expect(menuItems[0]?.className).toContain('bg-surface-selected')

    await act(async () => {
      menuItems[2]!.click()
    })
    expect(handlers.onNewConversation).toHaveBeenCalledTimes(1)
    expect(handlers.onSelectConversation).not.toHaveBeenCalled()
  })
})
