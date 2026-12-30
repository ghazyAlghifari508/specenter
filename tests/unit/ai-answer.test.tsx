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
    // The received text is the streaming feedback: nothing decorative trails it.
    const answer = container.querySelector('[data-ai-answer-status]')
    expect(answer?.lastElementChild?.getAttribute('data-testid')).toBe('ai-answer-text')
    // Copy and regenerate are not offered while the response is still active.
    expect(container.querySelector('button')).toBeNull()
  })

  it('keeps legitimate underscores from the response', () => {
    render({ text: 'Set `API_KEY_` and call snake_case_', status: 'streaming' })
    expect(container.querySelector('[data-testid="ai-answer-text"]')?.textContent).toBe(
      'Set API_KEY_ and call snake_case_',
    )
  })

  const steps = [
    { id: 'context', kind: 'context', label: 'Reading project scope', state: 'complete' },
    { id: 'write', kind: 'write', label: 'Writing specification', state: 'active' },
  ] as const

  it('identifies every step with a meaningful icon and updates it in place', () => {
    render({ text: '', status: 'thinking', steps })
    const items = Array.from(container.querySelectorAll('[data-testid="ai-answer-steps"] li'))
    expect(items).toHaveLength(2)
    expect(items.every((item) => item.querySelector('svg'))).toBe(true)
    const writing = items[1]

    render({
      text: '',
      status: 'streaming',
      steps: [
        { ...steps[0] },
        { ...steps[1], label: 'Generating screen 2 of 4' },
        { id: 'save', kind: 'save', label: 'Saving specification', state: 'active' },
      ],
    })
    const updated = container.querySelectorAll('[data-testid="ai-answer-steps"] li')
    expect(updated).toHaveLength(3)
    // A label change must not remount the row.
    expect(updated[1]).toBe(writing)
  })

  it('opens while work is running, settles when it completes and respects the user', () => {
    const details = () => container.querySelector<HTMLDetailsElement>('details')
    render({ text: '', status: 'streaming', steps })
    expect(details()?.open).toBe(true)

    const settled = steps.map((step) => ({ ...step, state: 'complete' as const }))
    render({ text: 'Ready.', status: 'done', steps: settled })
    expect(details()?.open).toBe(false)
    expect(container.querySelector('[data-step-state="active"]')).toBeNull()

    act(() => container.querySelector('summary')?.click())
    expect(details()?.open).toBe(true)
    render({ text: 'Ready.', status: 'done', steps: [...settled] })
    expect(details()?.open).toBe(true)
  })

  it('animates only the active step and leaves the others static', () => {
    render({
      text: '',
      status: 'streaming',
      steps: [
        { id: 'context', kind: 'context', label: 'Reading project scope', state: 'complete' },
        { id: 'write', kind: 'write', label: 'Generating designs · 1 of 4 ready', state: 'active' },
        { id: 'save', kind: 'save', label: 'Saving designs', state: 'pending' },
      ],
    })
    const active = container.querySelector('[data-step-state="active"]')
    const completed = container.querySelector('[data-step-state="complete"]')
    const pending = container.querySelector('[data-step-state="pending"]')
    // The active row is the only one that moves, and it moves both ways:
    // a spinning icon and a shimmering label.
    const spinner = '[class*="animate-spin"]'
    expect(active?.querySelector(spinner)).not.toBeNull()
    expect(active?.querySelector('.step-label-shimmer')).not.toBeNull()
    expect(completed?.querySelector(spinner)).toBeNull()
    expect(completed?.querySelector('.step-label-shimmer')).toBeNull()
    expect(pending?.querySelector(spinner)).toBeNull()
    expect(pending?.querySelector('.step-label-shimmer')).toBeNull()
    // The label still carries the real provider counters.
    expect(active?.textContent).toContain('Generating designs · 1 of 4 ready')
  })

  it('marks a finished step with a check and keeps the icon of its kind while it waits', () => {
    const step = { id: 'save', kind: 'save', label: 'Saving designs' } as const
    const icon = () => container.querySelector('li svg')?.getAttribute('class') ?? ''
    render({ text: '', status: 'streaming', steps: [{ ...step, state: 'pending' }] })
    expect(icon()).toContain('lucide-save')
    render({ text: '', status: 'streaming', steps: [{ ...step, state: 'complete' }] })
    expect(icon()).toContain('lucide-check')
  })

  it('distinguishes a stopped step from a failed one in words, not only in color', () => {
    render({
      text: 'Generation stopped.',
      status: 'stopped',
      steps: [steps[0], { ...steps[1], state: 'cancelled' }],
    })
    expect(container.querySelector('[data-step-state="cancelled"]')?.textContent).toMatch(
      /stopped/i,
    )
    render({
      text: 'Provider unavailable.',
      status: 'error',
      steps: [steps[0], { ...steps[1], state: 'error' }],
    })
    expect(container.querySelector('[data-step-state="error"]')?.textContent).toMatch(/failed/i)
    expect(container.querySelector('[aria-busy]')).toBeNull()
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
