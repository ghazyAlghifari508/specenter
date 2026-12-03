// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildSimulationWindows,
  createAgentSimulationEvents,
  simulationColumns,
  simulationProgress,
  simulationStateAt,
  type SimulationState,
} from '@/features/landing/artifacts/agent-simulation'
import {
  buildCharacterTimeline,
  characterSlice,
  revealedCharacterCount,
} from '@/features/landing/artifacts/character-stream'
import { PRODUCT_REQUIREMENTS_DOCUMENT } from '@/features/landing/artifacts/document-content'
import {
  buildDocumentLayout,
  useDocumentStream,
} from '@/features/landing/artifacts/document-streaming'
import { PrdIllustration } from '@/features/landing/artifacts/prd-illustration'
import { ArtifactPlaybackProvider } from '@/features/landing/artifacts/sequence'
import { TaskCanvasIllustration } from '@/features/landing/artifacts/task-canvas-illustration'
import { AgentStatus } from '@/features/landing/artifacts/tuffui/agent-status'
import { useAgentSimulation } from '@/features/landing/artifacts/use-agent-simulation'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const mounted: Array<() => void> = []

function mount(ui: ReactNode) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => root.render(ui))
  mounted.push(() => {
    act(() => root.unmount())
    container.remove()
  })
  return container
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function text(container: HTMLElement, testId: string) {
  return container.querySelector(`[data-testid="${testId}"]`)?.textContent ?? ''
}

afterEach(() => {
  for (const unmount of mounted.splice(0)) {
    unmount()
  }
  vi.useRealTimers()
})

describe('character-level reveal', () => {
  it('produces partial words instead of whole-word jumps', () => {
    const timeline = buildCharacterTimeline([{ text: 'example word' }])
    const states = timeline.revealTimes.map((time) =>
      characterSlice(timeline, 0, revealedCharacterCount(timeline, time)),
    )

    expect(states.slice(0, 7)).toEqual(['e', 'ex', 'exa', 'exam', 'examp', 'exampl', 'example'])
    expect(states[7]).toBe('example ')
    expect(states[8]).toBe('example w')
    expect(states.at(-1)).toBe('example word')

    // Every step adds exactly one character and never loses one.
    for (let index = 1; index < states.length; index += 1) {
      expect(states[index]?.slice(0, -1)).toBe(states[index - 1])
    }
  })

  it('keeps whitespace, formatting, and graphemes intact', () => {
    const source = 'cafe\u0301 —  two  spaces'
    const timeline = buildCharacterTimeline([{ text: source }])

    expect(timeline.characters.join('')).toBe(source)
    expect(timeline.characters).toEqual([
      'c',
      'a',
      'f',
      'e\u0301',
      ' ',
      '—',
      ' ',
      ' ',
      't',
      'w',
      'o',
      ' ',
      ' ',
      's',
      'p',
      'a',
      'c',
      'e',
      's',
    ])
  })

  it('holds a beat after a sentence ending and at a paragraph boundary', () => {
    const timeline = buildCharacterTimeline([{ text: 'Ok. Go' }])
    const times = timeline.revealTimes
    const sentence = (times[3] ?? 0) - (times[2] ?? 0)
    const plain = (times[1] ?? 0) - (times[0] ?? 0)
    expect(sentence).toBeGreaterThan(plain)

    const paragraphs = buildCharacterTimeline([{ text: 'One' }, { text: 'Two', leadMs: 200 }])
    expect(paragraphs.bounds).toEqual([
      { start: 0, end: 3 },
      { start: 3, end: 6 },
    ])
    expect(characterSlice(paragraphs, 0, 3)).toBe('One')
    expect(
      (paragraphs.revealTimes[3] ?? 0) - (paragraphs.revealTimes[2] ?? 0),
    ).toBeGreaterThanOrEqual(200)
  })

  it('resolves a completed (and a not yet started) reveal without a timer', () => {
    const timeline = buildCharacterTimeline([{ text: 'example' }])

    expect(revealedCharacterCount(timeline, Number.POSITIVE_INFINITY)).toBe(7)
    expect(revealedCharacterCount(timeline, -1)).toBe(0)
  })
})

describe('document streaming', () => {
  function DocumentProbe() {
    const { revealed, cycle } = useDocumentStream({
      blocks: PRODUCT_REQUIREMENTS_DOCUMENT.blocks,
      active: true,
      reducedMotion: false,
      startDelayMs: 0,
    })
    return (
      <div>
        <span data-testid="revealed">{revealed}</span>
        <span data-testid="cycle">{cycle}</span>
      </div>
    )
  }

  it('streams the document character by character and repeats the same generation', () => {
    vi.useFakeTimers()
    const layout = buildDocumentLayout(PRODUCT_REQUIREMENTS_DOCUMENT.blocks)
    const container = mount(<DocumentProbe />)
    const revealed = () => Number(text(container, 'revealed'))
    const cycle = () => Number(text(container, 'cycle'))

    // Fake timers fire one chained timer per call, so one call plays exactly one
    // stop of the illustration's clock.
    const playStops = (count: number) => {
      for (let stop = 0; stop < count; stop += 1) {
        advance(60_000)
      }
    }

    expect(revealed()).toBe(0)

    // Every stop reveals exactly one more character, so a word is written in
    // pieces instead of appearing whole.
    playStops(1)
    expect(revealed()).toBe(1)
    for (let stop = 0; stop < 40; stop += 1) {
      const before = revealed()
      playStops(1)
      expect(revealed()).toBe(before + 1)
    }

    playStops(layout.total - revealed())
    expect(revealed()).toBe(layout.total)
    expect(cycle()).toBe(0)

    // The completed document holds for its reading beat, then restarts.
    playStops(1)
    expect(cycle()).toBe(1)
    expect(revealed()).toBe(0)

    // The second cycle reveals the identical document in the identical order.
    playStops(layout.total)
    expect(revealed()).toBe(layout.total)
    expect(cycle()).toBe(1)
    playStops(1)
    expect(cycle()).toBe(2)
    expect(revealed()).toBe(0)
  })

  it('writes partial words into the rendered document while its outline stays whole', () => {
    vi.useFakeTimers()
    const container = mount(
      <ArtifactPlaybackProvider value={{ reducedMotion: false, documentVisible: true }}>
        <PrdIllustration />
      </ArtifactPlaybackProvider>,
    )
    const heading = () =>
      container.querySelectorAll('[class*="overflow-y-auto"] p')[1]?.textContent ?? ''
    const headingText = '1. Product overview'
    const paragraphs = () => container.querySelectorAll('[class*="overflow-y-auto"] p').length
    const playStops = (count: number) => {
      for (let stop = 0; stop < count; stop += 1) {
        advance(60_000)
      }
    }

    // The PRD card starts after its stagger delay; the first character is a
    // partial heading, and the outline only lists the heading once it exists.
    expect(container.textContent).not.toContain('1. Product overview')

    playStops(1)
    expect(heading()).toBe('1')
    expect(container.textContent).toContain('1. Product overview')

    // A partial word is on screen: the heading is written piece by piece.
    playStops(4)
    expect(heading()).toBe('1. Pr')

    // Nineteen revealed characters still live in one element: the reveal never
    // creates a node per character.
    playStops(headingText.length - 5)
    expect(heading()).toBe(headingText)
    expect(paragraphs()).toBe(2)
  })
})

describe('agent transcript streaming', () => {
  const events = createAgentSimulationEvents()
  const windows = buildSimulationWindows(events)
  const planIndex = events.findIndex((event) => event.message?.id === 'plan')

  function blockContent(state: SimulationState, id: string): string | null {
    const block = state.timeline.find((entry) => entry.id === id)
    return block?.kind === 'text' ? block.content : null
  }

  it('streams an assistant response character by character inside one block', () => {
    const plan = events[planIndex]
    const timeline = plan?.streamTimeline
    if (!plan || !timeline) {
      throw new Error('the plan message must stream character by character')
    }
    const start = windows.starts[planIndex] ?? 0
    const states = timeline.revealTimes.map((time) =>
      blockContent(simulationStateAt(events, windows, start + time), 'plan'),
    )

    expect(states.slice(0, 8)).toEqual([
      'I',
      "I'",
      "I'v",
      "I've",
      "I've ",
      "I've r",
      "I've re",
      "I've rev",
    ])
    expect(states.at(-1)).toBe(plan.text)
    for (let index = 1; index < states.length; index += 1) {
      expect(states[index]?.length).toBe((states[index - 1]?.length ?? 0) + 1)
    }
    expect(
      simulationStateAt(events, windows, start + timeline.durationMs).timeline.filter(
        (block) => block.id === 'plan',
      ),
    ).toHaveLength(1)
  })

  it('keeps the instruction, tool calls, and streamed responses in chronological order', () => {
    const complete = simulationStateAt(events, windows, windows.durationMs)
    const completeIds = complete.timeline.map((block) => block.id)
    expect(new Set(completeIds).size).toBe(completeIds.length)

    for (let elapsed = 0; elapsed <= windows.durationMs; elapsed += 500) {
      const state = simulationStateAt(events, windows, elapsed)
      const ids = state.timeline.map((block) => block.id)
      // Visible entries are always a prefix of the finished transcript, so no
      // later tool call can appear below an earlier response, and a streamed
      // response is never rewritten by a later one.
      expect(completeIds.slice(0, ids.length)).toEqual(ids)
      expect(new Set(state.tasks.map((task) => task.id)).size).toBe(11)
      expect(
        simulationColumns(state).reduce((total, column) => total + column.tasks.length, 0),
      ).toBe(11)
    }

    const readPositions = complete.timeline.flatMap((block, index) =>
      block.kind === 'tool' && block.call.tool === 'read' ? [index] : [],
    )
    const firstAssistant = complete.timeline.findIndex(
      (block) => block.kind === 'text' && block.role === 'assistant',
    )
    expect(readPositions.every((index) => index < firstAssistant)).toBe(true)
    expect(blockContent(simulationStateAt(events, windows, 0), 'user-instruction')).toBe(
      'Implement Expense Tracker using the Specenter planning documents and implementation tasks. Verify the relevant acceptance criteria and keep the board synchronized.',
    )
  })

  it('still fails, retries in place, and completes the recovered task', () => {
    const statusAt = (index: number) =>
      simulationStateAt(events, windows, windows.starts[index] ?? 0).tasks.find(
        (task) => task.id === 'task-expense-form',
      )?.status

    const failed = events.findIndex((event) => event.kind === 'task-failed')
    const retry = events.findIndex((event) => event.kind === 'task-retry')
    const corrected = events.findIndex(
      (event) => event.kind === 'task-completed' && event.taskId === 'task-expense-form',
    )

    expect(statusAt(failed)).toBe('failed')
    expect(statusAt(retry)).toBe('in_progress')
    expect(statusAt(corrected)).toBe('completed')
  })

  it('restarts from the initial snapshot with nothing left behind', () => {
    const complete = simulationStateAt(events, windows, windows.durationMs)
    expect(simulationProgress(complete)).toEqual({ completed: 11, total: 11 })

    const restarted = simulationStateAt(events, windows, 0)
    expect(simulationProgress(restarted)).toEqual({ completed: 0, total: 11 })
    expect(restarted.tasks.every((task) => task.status === 'pending')).toBe(true)
    expect(restarted.timeline.map((block) => block.id)).toEqual(['user-instruction'])
  })

  function AgentProbe() {
    const { state, progress, cycle } = useAgentSimulation({ active: true, reducedMotion: false })
    return (
      <div>
        <span data-testid="progress">
          {progress.completed}/{progress.total}
        </span>
        <span data-testid="cycle">{cycle}</span>
        <span data-testid="blocks">{state.timeline.map((block) => block.id).join(' ')}</span>
      </div>
    )
  }

  it('runs three consecutive cycles through the real clock without duplicate entries', () => {
    vi.useFakeTimers()
    const container = mount(<AgentProbe />)
    const blocks = () => text(container, 'blocks').split(' ').filter(Boolean)

    // Fake timers fire one chained timer per call, so one call plays exactly one
    // stop of the illustration's clock.
    const playUntil = (predicate: () => boolean) => {
      for (let stop = 0; stop < 4000 && !predicate(); stop += 1) {
        advance(60_000)
      }
      return predicate()
    }

    for (let cycle = 0; cycle < 3; cycle += 1) {
      expect(text(container, 'cycle')).toBe(String(cycle))
      expect(text(container, 'progress')).toBe('0/11')
      expect(blocks()).toEqual(['user-instruction'])

      expect(playUntil(() => text(container, 'progress') === '11/11')).toBe(true)
      const ids = blocks()
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids[0]).toBe('user-instruction')

      // The completed run holds, then the next cycle starts over.
      expect(playUntil(() => text(container, 'cycle') === String(cycle + 1))).toBe(true)
    }

    expect(text(container, 'progress')).toBe('0/11')
    expect(blocks()).toEqual(['user-instruction'])
  })
})

describe('playback lifecycle', () => {
  function LifecycleProbe({ active }: { active: boolean }) {
    const { revealed, cycle } = useDocumentStream({
      blocks: PRODUCT_REQUIREMENTS_DOCUMENT.blocks,
      active,
      reducedMotion: false,
      startDelayMs: 0,
    })
    return (
      <div>
        <span data-testid="revealed">{revealed}</span>
        <span data-testid="cycle">{cycle}</span>
      </div>
    )
  }

  it('keeps one timer while playing, freezes while inactive, and resumes in place', () => {
    vi.useFakeTimers()
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const render = (active: boolean) => act(() => root.render(<LifecycleProbe active={active} />))
    const revealed = () => Number(text(container, 'revealed'))
    let mountedRoot = true

    try {
      render(true)
      expect(vi.getTimerCount()).toBe(1)

      // Each stop re-arms exactly one timer; nothing accumulates.
      advance(60_000)
      expect(vi.getTimerCount()).toBe(1)
      const frozen = revealed()
      expect(frozen).toBeGreaterThan(0)

      // Offscreen or a hidden tab stops the work without losing the position.
      render(false)
      expect(vi.getTimerCount()).toBe(0)
      advance(600_000)
      expect(revealed()).toBe(frozen)

      render(true)
      advance(60_000)
      expect(revealed()).toBe(frozen + 1)

      act(() => {
        root.unmount()
        mountedRoot = false
      })
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      if (mountedRoot) {
        act(() => root.unmount())
      }
      container.remove()
      vi.useRealTimers()
    }
  })
})

describe('agent working indicator', () => {
  it('reports a working agent with a functional spinner instead of decorative dots', () => {
    const container = mount(
      <AgentStatus data={{ label: 'Creating implementation file', state: 'working' }} />,
    )

    expect(container.querySelectorAll('.lucide-loader-circle')).toHaveLength(1)
  })
})

describe('task canvas playback', () => {
  it('repeats the construction without duplicating cables or losing the beams', () => {
    vi.useFakeTimers()
    const container = mount(
      <ArtifactPlaybackProvider value={{ reducedMotion: false, documentVisible: true }}>
        <TaskCanvasIllustration />
      </ArtifactPlaybackProvider>,
    )
    const cables = () =>
      container.querySelectorAll('[data-artifact-cables] path:not(.artifact-beam)')
    const beams = () => container.querySelectorAll('[data-artifact-cables] path.artifact-beam')

    // The first build starts after the preview's stagger delay.
    advance(2100)

    for (let cycle = 0; cycle < 3; cycle += 1) {
      // Each cycle starts on the root node with its feature cables already in
      // place, never on an empty canvas.
      expect(cables()).toHaveLength(9)
      expect(beams()).toHaveLength(6)

      advance(2600)
      advance(1500)
      advance(2000)
      expect(cables()).toHaveLength(9)
      expect(beams()).toHaveLength(9)

      // The completed board holds, then the next build starts from the root.
      advance(3600)
    }

    expect(cables()).toHaveLength(9)
    expect(beams()).toHaveLength(6)
    expect(container.textContent).toContain('Define expense model')
    expect(container.textContent).toContain('Export handler')
    expect(container.textContent).toContain('Expense Tracker')
  })
})
