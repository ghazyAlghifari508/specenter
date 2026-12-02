// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import type { SimulationBlock } from '@/features/landing/artifacts/agent-simulation'
import { AgentConversation } from '@/features/landing/artifacts/tuffui/agent-conversation'
import { DirectPromptingPreview } from '@/features/landing/comparison/direct-prompting-preview'
import { SpecenterPlanningPreview } from '@/features/landing/comparison/specenter-planning-preview'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TIMELINE: readonly SimulationBlock[] = [
  {
    id: 'user-1',
    kind: 'text',
    role: 'user',
    content: 'I want to build a website.',
    streaming: false,
  },
  {
    id: 'agent-1',
    kind: 'text',
    role: 'assistant',
    content: "I'll create a responsive website with a landing page.",
    streaming: false,
  },
]

let container: HTMLElement | null = null
let root: Root | null = null

afterEach(async () => {
  if (root) {
    const mounted = root
    await act(async () => {
      mounted.unmount()
    })
  }
  container?.remove()
  container = null
  root = null
})

async function render(element: ReactElement): Promise<HTMLElement> {
  container = document.createElement('div')
  document.body.appendChild(container)
  const host = container
  const mounted = createRoot(host)
  root = mounted
  await act(async () => {
    mounted.render(element)
  })
  return host
}

describe('coding-agent brand identity', () => {
  it('uses the verified Claude brand mark in its own color inside both comparison panels', async () => {
    const host = await render(
      <div>
        <DirectPromptingPreview blocks={TIMELINE} outcome={false} cycle={0} />
        <SpecenterPlanningPreview
          cycle={0}
          idea
          questions={[]}
          artifacts={false}
          blocks={TIMELINE}
          outcome={false}
        />
      </div>,
    )

    const marks = Array.from(host.querySelectorAll('img[src*="claude" i]'))
    expect(marks).toHaveLength(2)
    for (const mark of marks) {
      expect(mark.getAttribute('alt')).toBe('')
      // The colored vendor asset is never filtered to black or white.
      expect(mark.className).not.toContain('invert')
    }
    expect(host.querySelectorAll('.lucide-sparkles')).toHaveLength(0)
  })

  it('keeps the neutral assistant mark for surfaces that did not request a brand identity', async () => {
    const host = await render(<AgentConversation timeline={TIMELINE} />)

    expect(host.querySelectorAll('.lucide-sparkles')).toHaveLength(1)
    expect(host.querySelectorAll('img')).toHaveLength(0)
  })
})
