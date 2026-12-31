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
import { resetAssistantPersistenceQueues } from '@/features/project-assistant/domain/assistant-persistence-queue'
import type { ContextualShortcut } from '@/features/project-assistant/domain/contextual-shortcuts'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  ProjectAssistantProvider,
  useProjectAssistant,
  useProjectAssistantDraft,
  type ProjectAssistantContextValue,
} from '@/features/project-assistant/project-assistant-provider'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { useSessionStore } from '@/stores/session'
import type { TaskAssistantRequest, TaskAssistantResponse } from '@/services/task-assistant'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectAssistantState } from '@/schemas/project-assistant'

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
    availableTargets: { prd: true, ac: true, design: true, tasks: true },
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

  it('shows one pending reply while an answer is awaited, and none once it arrived', async () => {
    const question = {
      id: 'msg_question',
      role: 'user' as const,
      content: 'Which roles can change stock?',
      createdAt: '2026-12-01T00:00:00.000Z',
      target: 'prd' as const,
    }
    const conversation = {
      id: 'conv_pending',
      projectId: 'proj_pending',
      title: 'Stock roles',
      messages: [question],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    }
    const pending = () => container.querySelectorAll('[data-ai-answer-status="thinking"]')

    await act(async () => {
      root.render(
        <ProjectAssistantPanel {...baseProps(handlers)} conversation={conversation} isGenerating />,
      )
    })
    expect(pending()).toHaveLength(1)
    expect(pending()[0]!.getAttribute('aria-busy')).toBe('true')

    const answered = {
      ...conversation,
      messages: [
        question,
        { ...question, id: 'msg_answer', role: 'assistant' as const, content: 'Administrators.' },
      ],
    }
    await act(async () => {
      root.render(
        <ProjectAssistantPanel {...baseProps(handlers)} conversation={answered} isGenerating />,
      )
    })
    expect(pending()).toHaveLength(0)
  })

  it('keeps following live output until the user scrolls up', async () => {
    const question = {
      id: 'msg_question',
      role: 'user' as const,
      content: 'Create the build plan.',
      createdAt: '2026-12-01T00:00:00.000Z',
      target: 'tasks' as const,
    }
    const conversation = {
      id: 'conv_follow',
      projectId: 'proj_follow',
      title: 'Build plan',
      messages: [question],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    }
    await render({ conversation })
    const area = container.querySelector<HTMLElement>(
      '[data-testid="project-assistant-conversation"]',
    )!
    let height = 1000
    Object.defineProperty(area, 'scrollHeight', { configurable: true, get: () => height })
    Object.defineProperty(area, 'clientHeight', { configurable: true, get: () => 400 })
    const scroll = () =>
      act(async () => {
        area.dispatchEvent(new Event('scroll'))
      })
    const reply = (id: string) => ({
      ...question,
      id,
      role: 'assistant' as const,
      content: 'Working on it.',
    })

    area.scrollTop = 600
    await scroll()
    // The live reply grows before the scroll event is delivered: nobody moved.
    height = 1350
    await scroll()
    await render({
      conversation: { ...conversation, messages: [question, reply('msg_one')] },
    })
    expect(area.scrollTop).toBe(1350)

    area.scrollTop = 300
    await scroll()
    await render({
      conversation: {
        ...conversation,
        messages: [question, reply('msg_one'), reply('msg_two')],
      },
    })
    expect(area.scrollTop).toBe(300)
    expect(container.querySelector('[aria-label="Scroll to latest message"]')).not.toBeNull()
  })

  it('derives the effective maximum from the panel height and the normal cap', () => {
    expect(resolveComposerMaxHeight(800)).toBe(240)
    expect(resolveComposerMaxHeight(2000)).toBe(COMPOSER_TEXTAREA_MAX_HEIGHT)
    expect(resolveComposerMaxHeight(450)).toBe(180)
    expect(resolveComposerMaxHeight(40)).toBe(COMPOSER_TEXTAREA_MIN_HEIGHT)
    expect(resolveComposerMaxHeight(0)).toBe(COMPOSER_TEXTAREA_MAX_HEIGHT)
  })

  it('shows design-specific empty-state copy for the Design target (R38.35.2)', async () => {
    await render({ target: 'design' })
    const empty = container.querySelector('[data-testid="project-assistant-empty-state"]')!
    expect(empty.textContent).toContain('Design assistant')
    expect(empty.textContent).toContain('Describe a design change.')
    expect(empty.textContent).not.toContain('task plan')
    expect(empty.textContent).not.toContain('Build assistant')
  })

  it('keeps build empty-state copy for the Build target', async () => {
    await render({ target: 'tasks' })
    const empty = container.querySelector('[data-testid="project-assistant-empty-state"]')!
    expect(empty.textContent).toContain('Build assistant')
    expect(empty.textContent).toContain('Ask about the build plan.')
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
    expect(toolbar?.querySelector('button[aria-label^="Select artifact target"]')).toBeNull()
    expect(surface.querySelector('[role="listbox"]')).toBeNull()
    expect(toolbar?.querySelector('button[aria-label="Send message"]')).not.toBeNull()
  })

  it('focuses the textarea from the composer padding without stealing control clicks', async () => {
    await render({ isGenerating: true })
    const field = textarea()
    const surface = composer()

    await act(async () => {
      surface.click()
    })
    expect(document.activeElement).toBe(field)

    field.blur()
    const stopButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Stop generating"]',
    )!
    await act(async () => {
      stopButton.click()
    })
    expect(handlers.onStop).toHaveBeenCalledTimes(1)
    expect(document.activeElement).not.toBe(field)
  })

  it('holds a message longer than the assistant reads instead of cutting it', async () => {
    const sendButton = () =>
      container.querySelector<HTMLButtonElement>('button[aria-label="Send message"]')!

    await render({ draft: 'a'.repeat(2_001) })
    expect(sendButton().disabled).toBe(true)
    expect(container.textContent).toContain('Shorten this message by 1 character.')
    await act(async () => {
      textarea().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(handlers.onSubmit).not.toHaveBeenCalled()

    await render({ draft: 'a'.repeat(2_000) })
    expect(sendButton().disabled).toBe(false)
    expect(container.textContent).not.toContain('Shorten this message')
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
  it('shows the selected task inside the composer with a contextual placeholder and focus', async () => {
    await render({
      target: 'tasks',
      draft: '',
      selectedContext: {
        target: 'tasks',
        context: { projectId: 'project-1', selectedTaskIds: ['task_1'] },
      },
      contextLabel: 'Implement Monthly budget',
    })
    const field = textarea()
    expect(field.value).toBe('')
    expect(field.placeholder).toBe('Ask about the build plan...')
    expect(composer().textContent).toContain('Implement Monthly budget')
    expect(
      composer().querySelector('button[aria-label="Remove Implement Monthly budget context"]'),
    ).not.toBeNull()
    const title = composer().querySelector<HTMLElement>('[title="Implement Monthly budget"]')
    expect(title?.className).toContain('truncate')
    const buttonLabels = [...container.querySelectorAll('button')].map((button) =>
      button.textContent?.trim(),
    )
    expect(buttonLabels).not.toContain('Clarify')
    expect(buttonLabels).not.toContain('Split')
    expect(buttonLabels).not.toContain('Dependencies')
    expect(buttonLabels).not.toContain('Estimate')
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 10)
      })
    })
    expect(document.activeElement).toBe(field)
  })
  it('uses frame and text icons for design context and refocuses when the selection changes to a same-label element', async () => {
    const frameContext: ProjectAssistantPanelProps['selectedContext'] = {
      target: 'design',
      context: {
        projectId: 'project-1',
        artifactId: 'design-1',
        versionId: 'designver_1',
        sourceRevision: 'designver_1',
        screenId: 'screen_catalog',
        screenName: 'Catalog',
        scope: 'frame',
      },
    }
    await render({ target: 'design', selectedContext: frameContext })
    expect(composer().querySelector('.lucide-house')).not.toBeNull()
    expect(composer().querySelector('.lucide-sparkles')).toBeNull()
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 10)
      })
    })
    expect(document.activeElement).toBe(textarea())

    textarea().blur()
    expect(document.activeElement).not.toBe(textarea())
    const elementContext: ProjectAssistantPanelProps['selectedContext'] = {
      target: 'design',
      context: {
        ...frameContext.context,
        scope: 'element',
        elementId: null,
        elementKind: 'heading',
        elementLabel: 'Catalog',
        elementPath: [0, 1, 0, 0],
        elementTag: 'h1',
        elementSignature: 'h1|Catalog|',
      },
    }
    await render({ target: 'design', selectedContext: elementContext })
    expect(composer().querySelector('.lucide-type')).not.toBeNull()
    expect(composer().querySelector('button[aria-label="Remove Catalog context"]')).not.toBeNull()
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 10)
      })
    })
    expect(document.activeElement).toBe(textarea())
  })
  it('removing the task context clears only the context and preserves the draft', async () => {
    await render({
      target: 'tasks',
      draft: 'Split into two flows',
      selectedContext: {
        target: 'tasks',
        context: { projectId: 'project-1', selectedTaskIds: ['task_1'] },
      },
      contextLabel: 'Implement Monthly budget',
    })
    const remove = composer().querySelector<HTMLButtonElement>(
      'button[aria-label="Remove Implement Monthly budget context"]',
    )!
    await act(async () => {
      remove.click()
    })
    expect(handlers.onClearContext).toHaveBeenCalledTimes(1)
    expect(handlers.onDraftChange).not.toHaveBeenCalled()
    expect(textarea().value).toBe('Split into two flows')
    expect(textarea().placeholder).toBe('Ask about the build plan...')
  })
  it('uses the default placeholder without a task context', async () => {
    await render({ target: 'tasks', draft: '' })
    expect(textarea().placeholder).toBe('Ask about the build plan...')
    expect(
      composer().querySelector('button[aria-label="Remove Implement Monthly budget context"]'),
    ).toBeNull()
  })

  it('fills the composer from a shortcut without submitting and never overwrites a draft', async () => {
    const shortcut: ContextualShortcut = {
      id: 'prd-extend-feat',
      label: 'Extend Checkout',
      icon: 'add',
      prompt: 'Extend the functional requirements for Checkout in the Shopfront Spec.',
      target: 'prd',
    }
    await render({ shortcuts: [shortcut], draft: '' })
    const strip = container.querySelector('[data-testid="assistant-shortcut-strip"]')!
    const button = strip.querySelector<HTMLButtonElement>('button')!
    expect(button.textContent).toContain('Extend Checkout')
    await act(async () => {
      button.click()
    })
    expect(handlers.onDraftChange).toHaveBeenCalledWith(shortcut.prompt)
    expect(handlers.onSubmit).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(textarea())

    await render({ shortcuts: [shortcut], draft: 'Existing typed draft' })
    expect(container.querySelector('[data-testid="assistant-shortcut-strip"]')).toBeNull()
    expect(handlers.onDraftChange).toHaveBeenCalledTimes(1)
  })

  it('keeps an unedited shortcut on its artifact but routes an edited one by its wording', async () => {
    const shortcut: ContextualShortcut = {
      id: 'ac-revise',
      label: 'Clarify selected criterion',
      icon: 'edit',
      prompt: 'Revise acceptance criterion AC-001 (Checkout screen shows errors) in Shopfront.',
      target: 'ac',
    }
    const send = () =>
      act(async () => {
        container.querySelector<HTMLButtonElement>('button[aria-label="Send message"]')!.click()
      })
    await render({ shortcuts: [shortcut], target: 'ac', draft: '' })
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="assistant-shortcut-strip"] button')!
        .click()
    })
    await render({ shortcuts: [shortcut], target: 'ac', draft: shortcut.prompt })
    await send()
    expect(handlers.onSubmit).toHaveBeenLastCalledWith(shortcut.prompt, {
      target: 'ac',
      context: null,
      keepTarget: true,
    })
    await render({ shortcuts: [shortcut], target: 'ac', draft: 'Update the design instead' })
    await send()
    expect(handlers.onSubmit).toHaveBeenLastCalledWith('Update the design instead', {
      target: 'ac',
      context: null,
    })
  })

  describe('while an artifact is generating', () => {
    const stopButtons = () =>
      container.querySelectorAll<HTMLButtonElement>('button[aria-label="Stop generating"]')
    const sendButton = () =>
      container.querySelector<HTMLButtonElement>('button[aria-label="Send message"]')
    const pressEnter = () =>
      act(async () => {
        textarea().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      })

    it('stops the artifact generation from the composer', async () => {
      const onStopArtifact = vi.fn()
      await render({ generatingArtifact: 'prd', onStopArtifact })
      expect(stopButtons()).toHaveLength(1)
      expect(sendButton()).toBeNull()
      await act(async () => stopButtons()[0]?.click())
      expect(onStopArtifact).toHaveBeenCalledWith('prd')
      expect(handlers.onStop).not.toHaveBeenCalled()
    })

    it('never cancels by accident and still sends a written question', async () => {
      const onStopArtifact = vi.fn()
      await render({ generatingArtifact: 'design', onStopArtifact })
      await pressEnter()
      expect(onStopArtifact).not.toHaveBeenCalled()

      await render({ generatingArtifact: 'design', onStopArtifact, draft: 'Explain the scope' })
      expect(stopButtons()).toHaveLength(1)
      expect(sendButton()?.disabled).toBe(false)
      await pressEnter()
      expect(handlers.onSubmit).toHaveBeenCalledWith('Explain the scope', {
        target: 'prd',
        context: null,
      })
      expect(onStopArtifact).not.toHaveBeenCalled()
    })

    it('shows one Stop for the assistant reply when both are running', async () => {
      const onStopArtifact = vi.fn()
      await render({ generatingArtifact: 'prd', onStopArtifact, isGenerating: true })
      expect(stopButtons()).toHaveLength(1)
      await act(async () => stopButtons()[0]?.click())
      expect(handlers.onStop).toHaveBeenCalledTimes(1)
      expect(onStopArtifact).not.toHaveBeenCalled()
    })
  })

  it('keeps the selected context chip metadata when submitting a filled draft', async () => {
    const selectedContext = {
      target: 'tasks' as const,
      context: { projectId: 'project-1', selectedTaskIds: ['task_1'] },
    }
    await render({
      target: 'tasks',
      draft: 'Split T-014 into smaller tasks',
      selectedContext,
      contextLabel: 'Implement Monthly budget',
    })
    expect(composer().textContent).toContain('Implement Monthly budget')
    const sendButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Send message"]',
    )!
    await act(async () => {
      sendButton.click()
    })
    expect(handlers.onSubmit).toHaveBeenCalledWith('Split T-014 into smaller tasks', {
      target: 'tasks',
      context: selectedContext,
    })
  })
})

describe('project assistant explicit composer target (R38.27)', () => {
  const USER = {
    id: 'owner-r3827',
    displayName: 'R38 Tester',
    email: 'r3827@example.com',
    provider: 'google' as const,
  }
  let container: HTMLElement
  let root: Root
  let project: ProjectRecord
  let assistantValue: ProjectAssistantContextValue | null = null
  let assistantDraft = ''

  function Probe() {
    assistantValue = useProjectAssistant()
    assistantDraft = useProjectAssistantDraft()
    return null
  }

  beforeEach(() => {
    clearMockProjectLibrary()
    useSessionStore.getState().signInForTests(USER, { onboardingStatus: 'completed' })
    assistantValue = null
    const [fixture] = createSourceProjectFixtures(USER.id)
    project = {
      ...fixture!,
      taskGenerationResult: {
        operationId: 'op_r3827_tasks',
        projectId: fixture!.id,
        sourcePrdRevision: 'rev_prd',
        sourceAcRevision: 'rev_ac',
        sourceFeatureRevision: '',
        sourceStackRevision: '',
        tasks: [
          {
            id: 'task_1',
            displayId: 'T-001',
            title: 'Implement Monthly budget',
            description: 'Monthly budget objective',
            groupId: 'product-features',
            featureIds: [],
            sourceRequirementIds: [],
            sourceCriterionIds: [],
            status: 'To do',
            prerequisiteTaskIds: [],
          },
        ],
        generatedAt: '2026-12-01T00:00:00.000Z',
      },
    }
    seedMockProjectLibrary({ ownerId: USER.id, projects: [project] })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
    clearMockProjectLibrary()
    // A write left pending by one test must not queue the next one behind it.
    resetAssistantPersistenceQueues()
  })

  async function renderProvider(
    services?: {
      tasks: { askTask: (request: TaskAssistantRequest) => Promise<TaskAssistantResponse> }
    },
    projectService = createMockProjectService(),
  ) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ProjectAssistantProvider
            projectId={project.id}
            projectService={projectService}
            services={services}
          >
            <Probe />
          </ProjectAssistantProvider>
        </QueryClientProvider>,
      )
    })
    await vi.waitFor(() => {
      expect(assistantValue?.project?.id).toBe(project.id)
    })
  }

  it('follows the active workspace while preserving per-target drafts and contexts', async () => {
    await renderProvider()
    const explicitContext = {
      target: 'tasks' as const,
      context: { projectId: project.id, selectedTaskIds: ['task_1'] },
    }
    await act(async () => {
      assistantValue!.setTarget('tasks')
      assistantValue!.setSelectedContext(explicitContext)
      assistantValue!.setDraft('Split this task into two')
    })
    await act(async () => {
      await assistantValue!.activateArtifact('prd')
    })
    expect(assistantValue!.activeArtifact).toBe('prd')
    expect(assistantValue!.target).toBe('prd')
    expect(assistantValue!.selectedContext).toBeNull()
    expect(assistantDraft).toBe('')

    await act(async () => {
      assistantValue!.setTarget('tasks')
    })
    expect(assistantValue!.selectedContext).toEqual(explicitContext)
    expect(assistantDraft).toBe('Split this task into two')

    await act(async () => {
      await assistantValue!.activateArtifact('ac')
    })
    expect(assistantValue!.target).toBe('ac')
  })

  it('honors an explicit null context and locks the submitted request target', async () => {
    const capturedTaskIds: string[][] = []
    const resolvers: Array<{
      promise: Promise<TaskAssistantResponse>
      resolve: (value: TaskAssistantResponse) => void
    }> = []
    const askTask = (request: TaskAssistantRequest) => {
      capturedTaskIds.push([...(request.selectedTaskIds ?? [])])
      const deferred: {
        promise: Promise<TaskAssistantResponse>
        resolve: (value: TaskAssistantResponse) => void
      } = {} as {
        promise: Promise<TaskAssistantResponse>
        resolve: (value: TaskAssistantResponse) => void
      }
      deferred.promise = new Promise<TaskAssistantResponse>((resolve) => {
        deferred.resolve = resolve
      })
      resolvers.push(deferred)
      return deferred.promise
    }
    await renderProvider({ tasks: { askTask } })
    await act(async () => {
      assistantValue!.setTarget('tasks')
      assistantValue!.setSelectedContext({
        target: 'tasks',
        context: { projectId: project.id, selectedTaskIds: ['task_1'] },
      })
    })

    const firstSubmit = assistantValue!.submit('Split this task', {
      target: 'tasks',
      context: null,
    })
    await vi.waitFor(() => {
      expect(capturedTaskIds).toHaveLength(1)
    })
    expect(capturedTaskIds[0]).toEqual([])
    await act(async () => {
      resolvers[0]!.resolve({ content: 'No proposal', proposal: null, limited: false })
      await firstSubmit
    })

    const secondSubmit = assistantValue!.submit('Split this task again', { target: 'tasks' })
    await vi.waitFor(() => {
      expect(capturedTaskIds).toHaveLength(2)
    })
    expect(capturedTaskIds[1]).toEqual(['task_1'])
    await act(async () => {
      assistantValue!.setTarget('prd')
    })
    await act(async () => {
      resolvers[1]!.resolve({ content: 'Proposal ready', proposal: null, limited: false })
      await secondSubmit
    })
    const messages = assistantValue!.conversation!.messages
    expect(messages.filter((message) => message.role === 'assistant').map((m) => m.target)).toEqual(
      ['tasks', 'tasks'],
    )
    expect(messages.filter((message) => message.role === 'user').map((m) => m.target)).toEqual([
      'tasks',
      'tasks',
    ])
  })

  it('sends a suggested prompt to its own artifact even when a title names another one', async () => {
    const asked: string[] = []
    await renderProvider({
      tasks: {
        askTask: (request) => {
          asked.push(request.instruction)
          return Promise.resolve({ content: 'Done', proposal: null, limited: false })
        },
      },
    })
    await act(async () => {
      assistantValue!.setTarget('tasks')
    })
    const prompt = 'Revise the checks of T-001 (Build the checkout screen).'
    await act(async () => {
      await assistantValue!.submit(prompt, { target: 'tasks', keepTarget: true })
    })
    expect(asked).toEqual([prompt])
  })

  it('keeps the written request when its artifact does not exist yet', async () => {
    await renderProvider()
    await act(async () => {
      assistantValue!.setTarget('design')
      assistantValue!.setDraft('Review the Design screens')
    })
    await act(async () => {
      await assistantValue!.submit('Review the Design screens', { target: 'design' })
    })
    expect(assistantValue!.conversation!.messages.at(-1)?.content).toContain('Generate design')
    expect(assistantDraft).toBe('Review the Design screens')
  })

  it('sends a message on retry after another tab changed the conversation', async () => {
    const base = createMockProjectService()
    // Another tab has written since this one loaded; the server checks for that.
    let revision = 0
    const askTask = vi.fn(async () => ({
      content: 'The plan has one task.',
      proposal: null,
      limited: false,
    }))
    await renderProvider(
      { tasks: { askTask } },
      {
        ...base,
        getProject: async (request) => {
          const saved = await base.getProject(request)
          return saved && { ...saved, assistantWriteRevision: revision }
        },
        saveProjectAssistantState: async (request) => {
          if ((request.expectedAssistantWriteRevision ?? 0) !== revision) {
            throw Object.assign(new Error('This project changed in another tab.'), {
              code: 'stale',
            })
          }
          revision += 1
          const written = revision
          return {
            ...(await base.saveProjectAssistantState(request)),
            assistantWriteRevision: written,
          }
        },
      },
    )
    await act(async () => {
      await assistantValue!.activateArtifact('tasks')
    })
    revision += 1

    await act(async () => {
      await assistantValue!.submit('How many tasks are there?', { target: 'tasks' })
    })
    expect(assistantValue!.error?.message).toBe('This project changed in another tab.')

    await act(async () => {
      await assistantValue!.retryLastRequest()
    })
    expect(assistantValue!.error).toBeNull()
    expect(askTask).toHaveBeenCalledTimes(1)
    const saved = await base.getProject({ ownerId: USER.id, projectId: project.id })
    const messages = saved?.projectAssistantState?.conversations.flatMap((c) => c.messages) ?? []
    expect(messages.map((message) => message.content)).toEqual([
      'How many tasks are there?',
      'The plan has one task.',
    ])
  })

  it('frees the composer on send and keeps what is typed while the message saves', async () => {
    const base = createMockProjectService()
    let releaseSave: () => void = () => undefined
    let holdSave = false
    await renderProvider(
      { tasks: { askTask: async () => ({ content: 'Done', proposal: null, limited: false }) } },
      {
        ...base,
        saveProjectAssistantState: async (request) => {
          if (holdSave) {
            holdSave = false
            await new Promise<void>((resolve) => {
              releaseSave = resolve
            })
          }
          return base.saveProjectAssistantState(request)
        },
      },
    )
    await act(async () => {
      await assistantValue!.activateArtifact('tasks')
    })
    await act(async () => {
      assistantValue!.setDraft('How many tasks are there?')
    })

    holdSave = true
    let sending: Promise<void>
    await act(async () => {
      sending = assistantValue!.submit('How many tasks are there?', { target: 'tasks' })
    })
    expect(assistantDraft).toBe('')

    await act(async () => {
      assistantValue!.setDraft('Which task is first?')
    })
    await act(async () => {
      releaseSave()
      await sending
    })
    expect(assistantDraft).toBe('Which task is first?')
  })

  it('puts the message back in the composer when it cannot be saved', async () => {
    const base = createMockProjectService()
    let failSave = false
    await renderProvider(
      { tasks: { askTask: async () => ({ content: 'Done', proposal: null, limited: false }) } },
      {
        ...base,
        saveProjectAssistantState: async (request) => {
          if (failSave) throw new Error('storage unavailable')
          return base.saveProjectAssistantState(request)
        },
      },
    )
    await act(async () => {
      await assistantValue!.activateArtifact('tasks')
    })
    await act(async () => {
      assistantValue!.setDraft('How many tasks are there?')
    })

    failSave = true
    await act(async () => {
      await assistantValue!.submit('How many tasks are there?', { target: 'tasks' })
    })
    expect(assistantValue!.error?.message).toBe('storage unavailable')
    expect(assistantDraft).toBe('How many tasks are there?')
  })

  it('adopts a legacy title once without looping when its save fails', async () => {
    const assistantState: ProjectAssistantState = {
      projectId: project.id,
      activeConversationId: 'conv_legacy',
      conversations: [
        {
          id: 'conv_legacy',
          projectId: project.id,
          title: 'Conversation 2',
          messages: [
            {
              id: 'msg_legacy',
              role: 'user',
              content: 'Plan the billing module for subscriptions',
              createdAt: '2026-12-01T00:00:00.000Z',
              target: 'prd',
            },
          ],
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    }
    clearMockProjectLibrary()
    seedMockProjectLibrary({
      ownerId: USER.id,
      projects: [{ ...project, projectAssistantState: assistantState }],
    })
    let saveCalls = 0
    const failingService = {
      ...createMockProjectService(),
      saveProjectAssistantState: async () => {
        saveCalls += 1
        throw new Error('storage unavailable')
      },
    }
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ProjectAssistantProvider projectId={project.id} projectService={failingService}>
            <Probe />
          </ProjectAssistantProvider>
        </QueryClientProvider>,
      )
    })
    await vi.waitFor(() => {
      expect(assistantValue?.state?.conversations[0]?.title).not.toBe('Conversation 2')
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80))
    })
    expect(saveCalls).toBeLessThanOrEqual(1)
  })
})
