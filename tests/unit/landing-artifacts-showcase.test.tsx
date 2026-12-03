// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FOOTER_COLUMNS } from '@/components/layout/public/public-navigation'
import {
  ArtifactPlaybackProvider,
  useArtifactSequence,
} from '@/features/landing/artifacts/sequence'
import { TaskCanvasIllustration } from '@/features/landing/artifacts/task-canvas-illustration'
import { ArtifactsSection } from '@/features/landing/sections/artifacts-section'
import { SHOWCASE_FEATURES, tasksForFeature } from '@/features/landing/artifacts/hierarchy'

// React needs the act environment flag on the shared global in this jsdom suite.
const reactTestGlobal = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
reactTestGlobal.IS_REACT_ACT_ENVIRONMENT = true

const mounted: Array<() => void> = []

function mount(ui: ReactNode) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => root.render(ui))
  const unmount = () => {
    act(() => root.unmount())
    container.remove()
  }
  mounted.push(unmount)
  return container
}

/** The task canvas build only advances when React flushes between beats. */
function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function matchMediaMock(reducedMotion: boolean) {
  return vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', matchMediaMock(true))
})

afterEach(() => {
  for (const unmount of mounted.splice(0)) {
    unmount()
  }
  vi.unstubAllGlobals()
})

describe('planning artifacts showcase', () => {
  it('centers the approved copy and renders the four approved cards in order', () => {
    const container = mount(<ArtifactsSection />)
    const heading = container.querySelector('#artifacts-section-heading')
    expect(heading?.textContent).toBe('From idea to implementation')
    expect(heading?.parentElement?.className).toContain('text-center')
    expect(container.textContent).toContain(
      'Define requirements, plan implementation tasks, and hand everything off to your coding agent.',
    )

    const cards = [...container.querySelectorAll('article[id]')]
    expect(cards.map((card) => card.querySelector('h3')?.textContent)).toEqual([
      'Product requirements',
      'Acceptance criteria',
      'Task Canvas',
      'Agent Handoff',
    ])
    expect(container.textContent).not.toContain('Feature Canvas')
    expect(container.querySelector('#feature-canvas')).toBeNull()
  })

  it('drops the artifact numbering and the visible pause animations control', () => {
    const container = mount(<ArtifactsSection />)
    for (const label of ['01', '02', '03', '04']) {
      expect(container.textContent).not.toMatch(new RegExp(`(^|\\s)${label}(\\s|$)`))
    }
    expect(container.textContent).not.toContain('Pause animations')
    expect(container.textContent).not.toContain('Play animations')
  })

  it('offers the ask-for-it pause control the looping showcase requires', () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal('matchMedia', matchMediaMock(false))
      const container = mount(<ArtifactsSection />)
      const control = container.querySelector('button')

      expect(control?.getAttribute('aria-pressed')).toBe('false')
      expect(control?.textContent).toBe('Pause showcase animation')
      // Revealed on hover or keyboard focus, never a permanent toolbar.
      expect(control?.className).toContain('opacity-0')
      expect(control?.className).toContain('group-hover:opacity-100')
      expect(control?.className).toContain('focus:opacity-100')

      act(() => {
        control?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      })
      expect(control?.getAttribute('aria-pressed')).toBe('true')
      expect(control?.textContent).toBe('Resume showcase animation')
    } finally {
      vi.useRealTimers()
    }
  })

  it('lays the cards out as an asymmetric bento with in-card headings', () => {
    const container = mount(<ArtifactsSection />)
    const grid = container.querySelector('article[id]')?.parentElement
    expect(grid?.className).toContain('lg:grid-cols-[42fr_58fr]')

    const prd = container.querySelector('#product-requirements')!
    const acceptance = container.querySelector('#acceptance-criteria')!
    const canvas = container.querySelector('#task-canvas')!
    const handoff = container.querySelector('#agent-handoff')!

    expect(prd.className).toContain('lg:col-start-1')
    expect(prd.className).toContain('lg:row-start-1')
    expect(acceptance.className).toContain('lg:row-start-2')
    expect(canvas.className).toContain('lg:row-span-2')
    expect(canvas.className).toContain('lg:col-start-2')
    expect(handoff.className).toContain('lg:col-span-2')

    // Every card owns its heading and description instead of sharing them.
    for (const card of [prd, acceptance, canvas, handoff]) {
      expect(card.querySelector('h3')).not.toBeNull()
      expect(card.querySelector('p')).not.toBeNull()
    }
  })

  it('keeps public anchors valid with no staggered column offset', () => {
    const container = mount(<ArtifactsSection />)
    for (const card of container.querySelectorAll('article[id]')) {
      expect(card.className).not.toContain('lg:mt-10')
      expect(card.id).not.toBe('')
    }

    const featurePlanning = FOOTER_COLUMNS.find((column) => column.id === 'product')?.links.find(
      (link) => link.label === 'Feature planning',
    )
    expect(featurePlanning?.hash).toBe('task-canvas')
    expect(container.querySelector(`#${featurePlanning?.hash}`)).not.toBeNull()
  })

  it('shows complete readable documents under reduced motion without a form scenario', () => {
    const container = mount(<ArtifactsSection />)
    const prd = container.querySelector('#product-requirements')
    const acceptance = container.querySelector('#acceptance-criteria')

    expect(prd?.textContent).toContain('Expense Tracker')
    expect(prd?.textContent).toContain('1. Product overview')
    expect(prd?.textContent).toContain('3. Budget management')
    expect(prd?.textContent).toContain('filtered transaction exports')

    expect(acceptance?.textContent).toContain('Acceptance Criteria — Expense Tracker')
    expect(acceptance?.textContent).toContain('AC-1.1 — Create expense')
    expect(acceptance?.textContent).toContain('AC-3.1 — Spending summary')
    expect(acceptance?.textContent).not.toContain('Save expense')
    expect(acceptance?.textContent).not.toContain('New expense')
  })

  it('renders every shared implementation task on the handoff board', () => {
    const container = mount(<ArtifactsSection />)
    const handoff = container.querySelector('#agent-handoff')
    expect(handoff?.textContent).toContain('Coding agent')
    expect(handoff?.textContent).toContain('Example simulation')
    expect(handoff?.textContent).toContain('Pending')
    expect(handoff?.textContent).toContain('In progress')
    expect(handoff?.textContent).toContain('Completed')
    expect(handoff?.textContent).toContain('Failed')

    for (const feature of SHOWCASE_FEATURES) {
      for (const task of tasksForFeature(feature.id)) {
        expect(handoff?.textContent).toContain(task.label)
      }
    }
    expect(handoff?.textContent).toContain('11/11 verified')
  })
})

describe('task canvas connections', () => {
  function mountCanvas() {
    return mount(
      <ArtifactPlaybackProvider value={{ reducedMotion: false, playing: true }}>
        <TaskCanvasIllustration />
      </ArtifactPlaybackProvider>,
    )
  }

  it('keeps all nine permanent cables and the travelling beams after the build', () => {
    vi.useFakeTimers()
    try {
      const container = mountCanvas()
      const cables = () => container.querySelector('[data-artifact-cables]')
      const beams = () => cables()?.querySelectorAll('path.artifact-beam').length ?? 0

      // The hierarchy frame is where the build starts, so no task beams yet.
      expect(beams()).toBe(6)
      advance(2100)
      advance(2600)
      advance(1500)
      advance(2000)

      expect(cables()?.querySelectorAll('path:not(.artifact-beam)')).toHaveLength(9)
      expect(beams()).toBe(9)
      expect(container.querySelector('[data-artifact-paused]')).toBeNull()
      expect(container.textContent).toContain('Expense Tracker')
      expect(container.textContent).toContain('Define expense model')
      expect(container.textContent).toContain('Export handler')
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows task-level beams only once the task cables exist', () => {
    vi.useFakeTimers()
    try {
      const container = mountCanvas()
      const beams = () =>
        container.querySelectorAll('[data-artifact-cables] path.artifact-beam').length

      expect(beams()).toBe(6)
      advance(2100)
      // Hierarchy only: no task level yet, so no task beams.
      expect(beams()).toBe(6)
      advance(2600)
      // Cables are extending but the task rows are not populated.
      expect(beams()).toBe(6)
      advance(1500)
      expect(beams()).toBe(9)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('showcase playback', () => {
  const PROBE_STEPS = [
    { scene: 0, hold: 100 },
    { scene: 1, hold: 100 },
  ] as const

  function SequenceProbe() {
    const { scene, cycle } = useArtifactSequence({
      steps: PROBE_STEPS,
      finalScene: 1,
      active: true,
      reducedMotion: false,
    })
    return <span data-scene={scene} data-cycle={cycle} />
  }

  it('repeats the build: the final scene holds, then the first scene returns', () => {
    vi.useFakeTimers()
    const container = document.createElement('div')
    const root = createRoot(container)
    const scene = () => container.querySelector('[data-scene]')?.getAttribute('data-scene')
    const cycle = () => container.querySelector('[data-cycle]')?.getAttribute('data-cycle')
    const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

    try {
      act(() => root.render(<SequenceProbe />))
      act(() => {
        vi.advanceTimersByTime(0)
      })
      expect(scene()).toBe('0')
      advance(100)
      expect(scene()).toBe('1')

      // The completed frame is held for its full duration before the restart.
      advance(99)
      expect(scene()).toBe('1')
      expect(cycle()).toBe('0')
      advance(1)
      expect(scene()).toBe('0')
      expect(cycle()).toBe('1')

      // Three more consecutive cycles repeat exactly, from the first scene.
      for (let round = 0; round < 3; round += 1) {
        advance(100)
        expect(scene()).toBe('1')
        advance(100)
        expect(scene()).toBe('0')
      }
      expect(cycle()).toBe('4')
    } finally {
      act(() => root.unmount())
      container.remove()
      vi.useRealTimers()
    }
  })
})
