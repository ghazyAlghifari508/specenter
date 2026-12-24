// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProjectAssistantPanel } from '@/features/project-assistant/components/project-assistant-panel'
import type { ProjectAssistantConversation } from '@/schemas/project-assistant'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function createConversation(options?: {
  userContent?: string
  assistantContent?: string
  assistantStatus?: 'thinking' | 'streaming' | 'complete'
}): ProjectAssistantConversation {
  const createdAt = '2026-12-01T10:00:00.000Z'
  const status = options?.assistantStatus ?? 'complete'
  const assistantGeneration =
    status === 'complete'
      ? {
          kind: 'completion' as const,
          operationId: 'op_1',
          target: 'prd' as const,
          projectId: 'project-1',
          status,
          artifactRevision: 'prdrev_1',
        }
      : {
          kind: 'completion' as const,
          operationId: 'op_1',
          target: 'prd' as const,
          projectId: 'project-1',
          status,
        }
  return {
    id: 'conv_generation',
    projectId: 'project-1',
    title: 'Create the product specification',
    originTarget: 'prd',
    createdAt,
    updatedAt: createdAt,
    messages: [
      {
        id: 'gen_op_1_request',
        role: 'user',
        content:
          options?.userContent ??
          'Create the Spec from this project’s saved planning context. Preserve confirmed decisions and scope, use a structure that fits the product, and do not add unconfirmed requirements.',
        createdAt,
        target: 'prd',
        generation: {
          kind: 'request',
          operationId: 'op_1',
          target: 'prd',
          sourceRevision: 'hier_r1',
        },
      },
      {
        id: 'gen_op_1_assistant',
        role: 'assistant',
        content:
          options?.assistantContent ??
          "Plan Internal's Spec is ready.\n\n- **Product overview**\n- **Requirements**\n- Keeps **Out of scope** outside the first release",
        createdAt,
        target: 'prd',
        generation: assistantGeneration,
      },
    ],
  }
}

describe('generation conversation presentation', () => {
  let container: HTMLDivElement
  let root: Root
  const onOpenArtifact = vi.fn()

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    onOpenArtifact.mockReset()
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  function render(options?: {
    projectId?: string
    conversation?: ProjectAssistantConversation
    isGenerating?: boolean
  }) {
    const conversation = options?.conversation ?? createConversation()
    return act(async () => {
      root.render(
        <ProjectAssistantPanel
          conversation={conversation}
          conversations={[conversation]}
          target="prd"
          availableTargets={{ prd: true, ac: true, design: true, tasks: true }}
          draft=""
          isGenerating={options?.isGenerating ?? false}
          error={null}
          proposalViews={{}}
          selectedContext={null}
          projectId={options?.projectId ?? 'project-1'}
          projectName="Plan Internal"
          onOpenArtifact={onOpenArtifact}
          onDraftChange={vi.fn()}
          onSubmit={vi.fn()}
          onClose={vi.fn()}
          onNewConversation={vi.fn()}
          onSelectConversation={vi.fn()}
          onStop={vi.fn()}
          onRetry={vi.fn()}
          onDismissError={vi.fn()}
          onApplyProposal={vi.fn()}
          onDiscardProposal={vi.fn()}
          onReviewProposal={vi.fn()}
          onClearContext={vi.fn()}
        />,
      )
    })
  }

  it('renders one request and one assistant message with Markdown and its attached artifact card', async () => {
    await render()
    const renderedMessages = container.querySelectorAll('[data-generation-kind]')
    expect(renderedMessages).toHaveLength(2)

    const conversationArea = container.querySelector(
      '[data-testid="project-assistant-conversation"]',
    )
    expect(conversationArea?.className).toContain('assistant-conversation-scroll')
    expect(conversationArea?.className).toContain('overflow-y-auto')

    const request = container.querySelector('[data-generation-kind="request"]')
    expect(request?.textContent).toContain('Create the Spec from this project')
    expect(request?.querySelector('button')).toBeNull()

    const assistant = container.querySelector('[data-generation-kind="completion"]')
    expect(assistant?.getAttribute('data-generation-status')).toBe('complete')
    expect(assistant?.textContent).toContain("Plan Internal's Spec is ready.")
    expect(assistant?.querySelector('[data-testid="assistant-markdown"]')).not.toBeNull()
    expect(assistant?.querySelector('strong')?.textContent).toBe('Product overview')
    expect(assistant?.querySelectorAll('ul li')).toHaveLength(3)

    const card = assistant?.querySelector('[data-testid="generated-artifact-card"]')
    expect(card).not.toBeNull()
    expect(card?.textContent).toContain('Spec generated')
    expect(card?.textContent).toContain('Plan Internal')
    const view = card?.querySelector<HTMLButtonElement>('[data-testid="generated-artifact-view"]')
    expect(view?.textContent).toBe('View')
    await act(async () => {
      view?.click()
    })
    expect(onOpenArtifact).toHaveBeenCalledWith('prd')
    expect(container.querySelector('[data-generation-kind="artifact"]')).toBeNull()
    expect(container.querySelector('[data-generation-kind="preparation"]')).toBeNull()
  })

  it('shows progress inside the same assistant message without a second loading indicator', async () => {
    const conversation = createConversation({
      assistantStatus: 'thinking',
      assistantContent:
        "I'll create the Spec for Plan Internal from the saved planning context, centering it on Product overview.\n\nI'll preserve the confirmed decisions and scope, choose a structure that fits the product, and avoid unconfirmed requirements.",
    })
    await render({ conversation, isGenerating: true })

    const assistant = container.querySelector('[data-generation-kind="completion"]')
    expect(assistant?.getAttribute('data-generation-status')).toBe('thinking')
    expect(assistant?.querySelector('[data-ai-answer-status]')?.getAttribute('data-ai-answer-status')).toBe(
      'thinking',
    )
    expect(assistant?.querySelector('[data-testid="ai-answer-text"]')?.textContent).toContain(
      "I'll create the Spec for Plan Internal",
    )
    expect(assistant?.querySelector('[data-generation-progress-indicator="true"]')).toBeNull()
    expect(assistant?.querySelector('[data-testid="generated-artifact-card"]')).toBeNull()
    expect(container.querySelector('.assistant-thinking')).toBeNull()
  })

  it('clamps long user prompts behind Show more and reveals the complete content on expand', async () => {
    const longPrompt = `Create the Spec from the saved context. ${'Keep every confirmed requirement visible. '.repeat(8)}`
    await render({ conversation: createConversation({ userContent: longPrompt }) })

    const request = container.querySelector('[data-generation-kind="request"]')
    expect(request?.textContent).not.toContain('visible. visible.')
    const showMore = Array.from(request?.querySelectorAll('button') ?? []).find(
      (button) => button.textContent === 'Show more',
    )
    expect(showMore).toBeDefined()
    await act(async () => {
      showMore?.click()
    })
    expect(request?.textContent).toContain(longPrompt)
    const showLess = Array.from(request?.querySelectorAll('button') ?? []).find(
      (button) => button.textContent === 'Show less',
    )
    expect(showLess).toBeDefined()
    await act(async () => {
      showLess?.click()
    })
    expect(
      Array.from(request?.querySelectorAll('button') ?? []).some(
        (button) => button.textContent === 'Show more',
      ),
    ).toBe(true)
  })

  it('does not render an artifact card belonging to another project', async () => {
    await render({ projectId: 'project-2' })
    expect(container.querySelector('[data-testid="generated-artifact-card"]')).toBeNull()
    expect(container.querySelector('[data-generation-kind="completion"]')?.textContent).toContain(
      "Plan Internal's Spec is ready.",
    )
  })
})
