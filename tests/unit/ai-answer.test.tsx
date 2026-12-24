// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AiAnswer } from '@/features/project-assistant/components/ai-answer'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function render(props: Parameters<typeof AiAnswer>[0]) {
  act(() => {
    root.render(<AiAnswer {...props} />)
  })
}

describe('AiAnswer', () => {
  it('shows an honest thinking state with no fabricated text', () => {
    render({
      text: '',
      status: 'thinking',
      steps: [{ label: 'Preparing request', state: 'active' }],
    })
    expect(container.querySelector('[data-testid="ai-answer-thinking"]')).not.toBeNull()
    expect(container.querySelector('[data-ai-answer-status]')?.getAttribute('aria-busy')).toBe(
      'true',
    )
    expect(container.querySelector('[data-testid="ai-answer-text"]')).toBeNull()
    expect(container.textContent).toContain('Preparing request')
  })

  it('renders streamed Markdown with expandable observable steps', () => {
    render({
      text: 'The **specification** covers:\n\n- Core workflows\n- Requirements',
      status: 'streaming',
      steps: [
        { label: 'Preparing request', state: 'complete' },
        { label: 'Writing specification', state: 'active' },
        { label: 'Saving specification', state: 'pending' },
      ],
    })
    expect(container.querySelector('[data-testid="ai-answer-text"] strong')?.textContent).toBe(
      'specification',
    )
    expect(container.querySelectorAll('[data-testid="ai-answer-steps"] li')).toHaveLength(3)
    expect(container.querySelector('[data-step-state="active"]')?.textContent).toContain(
      'Writing specification',
    )
    expect(container.querySelector('[data-testid="ai-answer-cursor"]')).not.toBeNull()
    // Copy and regenerate are not offered while the response is still active.
    expect(container.querySelector('button')).toBeNull()
  })

  it('copies the completed response and offers contextual regenerate', async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const onRegenerate = vi.fn()
    render({
      text: 'Specification accepted.',
      status: 'done',
      onRegenerate,
      regenerateLabel: 'Retry saving',
    })
    const buttons = Array.from(container.querySelectorAll('button'))
    const copy = buttons.find((button) => button.getAttribute('aria-label') === 'Copy response')
    expect(copy).toBeDefined()
    await act(async () => {
      copy?.click()
    })
    expect(writeText).toHaveBeenCalledWith('Specification accepted.')
    expect(copy?.textContent).toContain('Copied')

    const regenerate = buttons.find((button) => button.textContent?.includes('Retry saving'))
    expect(regenerate).toBeDefined()
    act(() => {
      regenerate?.click()
    })
    expect(onRegenerate).toHaveBeenCalledTimes(1)
  })

  it('does not offer regenerate when no retry is valid', () => {
    render({ text: 'Specification accepted.', status: 'done' })
    const labels = Array.from(container.querySelectorAll('button')).map(
      (button) => button.textContent,
    )
    expect(labels.some((label) => label?.includes('Retry'))).toBe(false)
  })
})
