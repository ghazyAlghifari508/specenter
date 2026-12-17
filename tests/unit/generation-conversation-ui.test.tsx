// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProjectAssistantPanel } from '@/features/project-assistant/components/project-assistant-panel'
import type { ProjectAssistantConversation } from '@/schemas/project-assistant'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function createConversation(): ProjectAssistantConversation {
  const createdAt = '2026-12-01T10:00:00.000Z'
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
        content: 'Create the product specification for Plan Internal using its confirmed scope.',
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
        id: 'gen_op_1_preparation',
        role: 'assistant',
        content: "I'll structure the Spec around ticket intake, assignment, and reporting.",
        createdAt,
        target: 'prd',
        generation: {
          kind: 'preparation',
          operationId: 'op_1',
          target: 'prd',
          sourceRevision: 'hier_r1',
        },
      },
      {
        id: 'gen_op_1_completion',
        role: 'assistant',
        content: 'The Spec is ready for Plan Internal.',
        createdAt,
        target: 'prd',
        generation: {
          kind: 'completion',
          operationId: 'op_1',
          target: 'prd',
          artifactRevision: 'prdrev_1',
        },
      },
      {
        id: 'gen_op_1_artifact',
        role: 'assistant',
        content: '',
        createdAt,
        target: 'prd',
        generation: {
          kind: 'artifact',
          operationId: 'op_1',
          target: 'prd',
          projectId: 'project-1',
          artifactRevision: 'prdrev_1',
        },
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

  function render(projectId = 'project-1') {
    const conversation = createConversation()
    return act(async () => {
      root.render(
        <ProjectAssistantPanel
          conversation={conversation}
          conversations={[conversation]}
          target="prd"
          availableTargets={{ prd: true, ac: true, design: true, tasks: true }}
          draft=""
          isGenerating={false}
          error={null}
          proposalViews={{}}
          selectedContext={null}
          projectId={projectId}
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

  it('renders the generation request, contextual responses, and a working artifact card', async () => {
    await render()

    const request = container.querySelector('[data-generation-kind="request"]')
    expect(request?.textContent).toContain('Create the product specification for Plan Internal')
    expect(container.querySelector('[data-generation-kind="preparation"]')?.textContent).toContain(
      'ticket intake',
    )
    expect(container.querySelector('[data-generation-kind="completion"]')?.textContent).toContain(
      'The Spec is ready for Plan Internal',
    )

    const card = container.querySelector('[data-testid="generated-artifact-card"]')
    expect(card).not.toBeNull()
    expect(card?.textContent).toContain('Spec generated')
    expect(card?.textContent).toContain('Plan Internal')
    const view = card?.querySelector<HTMLButtonElement>('[data-testid="generated-artifact-view"]')
    expect(view?.textContent).toBe('View')
    await act(async () => {
      view?.click()
    })
    expect(onOpenArtifact).toHaveBeenCalledWith('prd')
  })

  it('does not render an artifact card belonging to another project', async () => {
    await render('project-2')
    expect(container.querySelector('[data-testid="generated-artifact-card"]')).toBeNull()
  })
})
