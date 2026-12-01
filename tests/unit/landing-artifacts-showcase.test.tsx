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

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  )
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

    expect(prd?.textContent).toContain('Expense Tracker — Product Requirements Document')
    expect(prd?.textContent).toContain('5. Data requirements and constraints')
    expect(prd?.textContent).toContain('The first release excludes bank synchronization')

    expect(acceptance?.textContent).toContain('Acceptance Criteria — Expense Tracker')
    expect(acceptance?.textContent).toContain('AC-1.1 — Create expense')
    expect(acceptance?.textContent).toContain('5. Definition of done')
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
  it('keeps all nine permanent cables after construction completes', () => {
    const container = mount(
      <ArtifactPlaybackProvider
        value={{ paused: false, reducedMotion: false, documentVisible: true }}
      >
        <TaskCanvasIllustration />
      </ArtifactPlaybackProvider>,
    )
    const cables = container.querySelector('[data-artifact-cables]')
    expect(cables?.querySelectorAll('path.artifact-beam')).toHaveLength(9)
    expect(cables?.querySelectorAll('path:not(.artifact-beam)')).toHaveLength(9)
    expect(container.textContent).toContain('Expense Tracker')
    expect(container.textContent).toContain('Define expense model')
    expect(container.textContent).toContain('Export handler')
  })

  it('shows task-level beams only once the task cables exist', () => {
    vi.useFakeTimers()
    try {
      const container = mount(
        <ArtifactPlaybackProvider
          value={{ paused: false, reducedMotion: false, documentVisible: true }}
        >
          <TaskCanvasIllustration />
        </ArtifactPlaybackProvider>,
      )
      const beams = () =>
        container.querySelectorAll('[data-artifact-cables] path.artifact-beam').length

      act(() => {
        vi.advanceTimersByTime(0)
      })
      // Before playback starts the completed illustration is on screen.
      expect(beams()).toBe(9)
      act(() => {
        vi.advanceTimersByTime(2100)
      })
      // Hierarchy only: no task level yet, so no task beams.
      expect(beams()).toBe(6)
      act(() => {
        vi.advanceTimersByTime(2600)
      })
      // Cables are extending but the task rows are not populated.
      expect(beams()).toBe(6)
      act(() => {
        vi.advanceTimersByTime(1500)
      })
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

  function SequenceProbe({ paused }: { paused: boolean }) {
    const scene = useArtifactSequence({
      steps: PROBE_STEPS,
      finalScene: 1,
      active: true,
      paused,
      reducedMotion: false,
    })
    return <span data-scene={scene} />
  }

  it('freezes every scene, including the reset frame, while paused', () => {
    vi.useFakeTimers()
    const container = document.createElement('div')
    const root = createRoot(container)
    const render = (paused: boolean) => act(() => root.render(<SequenceProbe paused={paused} />))
    const scene = () => container.querySelector('[data-scene]')?.getAttribute('data-scene')

    try {
      render(false)
      act(() => {
        vi.advanceTimersByTime(0)
      })
      expect(scene()).toBe('0')
      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(scene()).toBe('1')

      render(true)
      act(() => {
        vi.advanceTimersByTime(5000)
      })
      expect(scene()).toBe('1')

      render(false)
      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(scene()).toBe('0')
    } finally {
      act(() => root.unmount())
      container.remove()
      vi.useRealTimers()
    }
  })
})
