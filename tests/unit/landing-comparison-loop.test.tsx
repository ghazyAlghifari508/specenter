// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createComparisonSteps,
  FINAL_STATE_HOLD,
  useComparisonSequence,
} from '@/features/landing/comparison/comparison-sequence'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const steps = createComparisonSteps()

function Probe({ active, reducedMotion = false }: { active: boolean; reducedMotion?: boolean }) {
  const { state, cycle } = useComparisonSequence({ active, reducedMotion })

  return (
    <div>
      <span data-testid="cycle">{cycle}</span>
      <span data-testid="idea">{state.specenter.idea ? '1' : '0'}</span>
      <span data-testid="questions">{state.specenter.questions.length}</span>
      <span data-testid="artifacts">{state.specenter.artifacts ? '1' : '0'}</span>
      <span data-testid="direct-outcome">{state.direct.outcome ? '1' : '0'}</span>
      <span data-testid="specenter-outcome">{state.specenter.outcome ? '1' : '0'}</span>
      <span data-testid="direct-blocks">
        {state.direct.blocks.map((block) => block.id).join(' ')}
      </span>
      <span data-testid="specenter-blocks">
        {state.specenter.blocks.map((block) => block.id).join(' ')}
      </span>
    </div>
  )
}

interface ProbeHarness {
  container: HTMLElement
  root: Root
  render: (props: { active: boolean; reducedMotion?: boolean }) => Promise<void>
  unmount: () => Promise<void>
}

let harness: ProbeHarness | null = null

async function mountProbe(initial: {
  active: boolean
  reducedMotion?: boolean
}): Promise<ProbeHarness> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)

  const render = async (props: { active: boolean; reducedMotion?: boolean }) => {
    await act(async () => {
      root.render(<Probe {...props} />)
    })
  }

  await render(initial)

  harness = {
    container,
    root,
    render,
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }
  return harness
}

function read(testId: string): string {
  return harness?.container.querySelector(`[data-testid="${testId}"]`)?.textContent ?? ''
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms)
  })
}

/** Plays the remaining storyboard beats, then the final-state hold. */
async function playCycle(fromIndex = 1, restart = true): Promise<void> {
  for (let index = fromIndex; index < steps.length; index += 1) {
    await advance(steps[index]!.hold)
  }
  if (restart) {
    await advance(FINAL_STATE_HOLD)
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  harness = null
})

afterEach(async () => {
  if (harness) {
    await harness.unmount()
    harness = null
  }
  vi.useRealTimers()
})

describe('comparison continuous loop', () => {
  it('holds the completed comparison, then restarts both panels synchronously', async () => {
    await mountProbe({ active: true })

    // The starting frame is a real scene on both sides, never a cleared panel.
    expect(read('cycle')).toBe('0')
    expect(read('direct-blocks')).toBe('direct-prompt-1')
    expect(read('idea')).toBe('1')
    expect(read('questions')).toBe('0')
    expect(read('artifacts')).toBe('0')
    expect(read('direct-outcome')).toBe('0')
    expect(read('specenter-outcome')).toBe('0')

    await playCycle(1, false)
    expect(read('direct-outcome')).toBe('1')
    expect(read('specenter-outcome')).toBe('1')
    const completedDirect = read('direct-blocks')
    const completedSpecenter = read('specenter-blocks')

    // The finished comparison is readable for the whole hold window.
    await advance(FINAL_STATE_HOLD - 1)
    expect(read('cycle')).toBe('0')
    expect(read('direct-outcome')).toBe('1')
    expect(read('specenter-outcome')).toBe('1')
    expect(read('direct-blocks')).toBe(completedDirect)
    expect(read('specenter-blocks')).toBe(completedSpecenter)

    await advance(1)
    expect(read('cycle')).toBe('1')
    expect(read('direct-outcome')).toBe('0')
    expect(read('specenter-outcome')).toBe('0')
    expect(read('direct-blocks')).toBe('direct-prompt-1')
    expect(read('specenter-blocks')).toBe('')
    expect(read('idea')).toBe('1')
    expect(read('questions')).toBe('0')

    // Three more consecutive cycles stay synchronized and repeat exactly.
    for (let cycle = 1; cycle <= 3; cycle += 1) {
      expect(read('cycle')).toBe(String(cycle))
      await playCycle(1, false)
      expect(read('direct-outcome')).toBe('1')
      expect(read('specenter-outcome')).toBe('1')
      expect(read('direct-blocks')).toBe(completedDirect)
      expect(read('specenter-blocks')).toBe(completedSpecenter)

      for (const panel of ['direct-blocks', 'specenter-blocks']) {
        const ids = read(panel).split(' ').filter(Boolean)
        expect(new Set(ids).size).toBe(ids.length)
      }

      await advance(FINAL_STATE_HOLD)
    }
    expect(read('cycle')).toBe('4')
  })

  it('freezes while inactive and resumes from the same beat', async () => {
    const probe = await mountProbe({ active: true })
    await advance(steps[1]!.hold)
    const frozenDirect = read('direct-blocks')
    const frozenSpecenter = read('specenter-blocks')

    await probe.render({ active: false })
    await advance(600_000)
    expect(read('direct-blocks')).toBe(frozenDirect)
    expect(read('specenter-blocks')).toBe(frozenSpecenter)
    expect(read('cycle')).toBe('0')
    expect(vi.getTimerCount()).toBe(0)

    await probe.render({ active: true })
    await playCycle(2, false)
    expect(read('direct-outcome')).toBe('1')
    expect(read('specenter-outcome')).toBe('1')
  })

  it('shows the completed comparison for reduced motion without scheduling timers', async () => {
    await mountProbe({ active: true, reducedMotion: true })

    expect(read('direct-outcome')).toBe('1')
    expect(read('specenter-outcome')).toBe('1')
    expect(read('questions')).toBe('4')
    expect(read('artifacts')).toBe('1')
    expect(vi.getTimerCount()).toBe(0)

    await advance(600_000)
    expect(read('cycle')).toBe('0')
    expect(read('direct-outcome')).toBe('1')
  })

  it('keeps a single timer while active and clears it on unmount', async () => {
    const probe = await mountProbe({ active: true })
    expect(vi.getTimerCount()).toBe(1)

    await advance(steps[1]!.hold)
    expect(vi.getTimerCount()).toBe(1)

    await probe.unmount()
    harness = null
    expect(vi.getTimerCount()).toBe(0)
  })
})
