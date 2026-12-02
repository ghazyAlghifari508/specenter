// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createComparisonSteps,
  FINAL_STATE_HOLD,
} from '@/features/landing/comparison/comparison-sequence'
import { ProblemSolutionSection } from '@/features/landing/sections/problem-solution-section'

const reactTestGlobal = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
reactTestGlobal.IS_REACT_ACT_ENVIRONMENT = true

const mounted: Array<() => void> = []

function createMatchMediaMock(reducedMotion: boolean) {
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

function mountSection() {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => root.render(<ProblemSolutionSection />))
  const unmount = () => {
    act(() => root.unmount())
    container.remove()
  }
  mounted.push(unmount)
  return container
}

/** Positions of every needle, asserting each exists and they appear in order. */
function expectOrder(text: string, needles: readonly string[]) {
  const positions = needles.map((needle) => text.indexOf(needle))
  expect(positions, `missing one of: ${needles.join(' | ')}`).not.toContain(-1)
  expect([...positions].sort((a, b) => a - b)).toEqual(positions)
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', createMatchMediaMock(true))
})

afterEach(() => {
  for (const unmount of mounted.splice(0)) {
    unmount()
  }
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('problem–solution showcase', () => {
  it('renders the approved heading, description, and both workflows', () => {
    const container = mountSection()
    const heading = container.querySelector('#problem-solution-heading')
    expect(heading?.textContent).toBe('Your idea is not an implementation plan.')
    expect(heading?.parentElement?.className).toContain('text-center')
    expect(container.textContent).toContain(
      'See the difference between coding from a vague prompt and building from a structured specification.',
    )

    for (const copy of [
      'Your starting idea',
      'Direct prompting',
      'Start building before the requirements are defined.',
      'Implementing on assumptions.',
      'Missing requirements can turn into repeated prompts and changes to existing code.',
      'With Specenter',
      'Clarify the product before implementation begins.',
      'Implementing with context.',
      'Your coding agent receives requirements, expected behavior, and structured tasks.',
    ]) {
      expect(container.textContent).toContain(copy)
    }
  })

  it('keeps the public how-it-works anchor and needs no visitor interaction', () => {
    const container = mountSection()
    expect(container.querySelector('section')?.id).toBe('how-it-works')
    expect(container.querySelectorAll('button, [role="tab"], input, textarea')).toHaveLength(0)
  })

  it('starts both workflows from the same shared idea', () => {
    const container = mountSection()
    // Shared composer, the direct workflow's prompt, and the planning idea field.
    expect(container.textContent?.split('I want to build a website.').length).toBe(4)
  })

  it('shows the direct workflow discovering requirements in order', () => {
    const container = mountSection()
    const text = container.textContent ?? ''
    expect(text).toContain('Coding agent')

    for (const copy of [
      "I'll create a responsive website with a landing page, services section, and contact form.",
      "It's supposed to be a salon booking website.",
      "I'll add appointment scheduling and a booking form so customers can choose a service and available time.",
      "Customers also need to choose a staff member, and appointments shouldn't overlap.",
      "I'll update the booking logic and data model to support staff availability and prevent scheduling conflicts.",
      'Different services have different durations too.',
      "I'll revise the availability calculation to account for service duration and existing staff bookings.",
      'Requirements discovered during coding',
      'Staff availability, service duration, and scheduling constraints required additional implementation changes.',
    ]) {
      expect(text).toContain(copy)
    }

    expectOrder(text, [
      "I'll create a responsive website",
      'src/pages/index.tsx',
      "It's supposed to be a salon booking website.",
      'booking-form.tsx',
      'appointment schema',
      'availability checks',
      'Requirements discovered during coding',
    ])
  })

  it('shows Specenter clarifying the product before the agent handoff', () => {
    const container = mountSection()
    const text = container.textContent ?? ''

    for (const copy of [
      'Project planning',
      'Your idea',
      'Clarifying questions',
      'What kind of website are you building?',
      'Company website',
      'Salon appointment booking',
      'Online store',
      'How should customers book appointments?',
      'Choose a service, staff member, and available time.',
      'Can multiple appointments overlap for the same staff member?',
      'Prevent overlapping appointments.',
      'Do all services have the same duration?',
      'No, each service has its own duration.',
      'Planning artifacts',
      'Product requirements',
      'Acceptance criteria',
      'Implementation tasks',
      'Structured implementation plan',
      'Agent handoff',
      "I'll implement appointment scheduling using the defined service durations, staff availability, and conflict prevention rules.",
      'Ready for agent handoff',
      'Staff selection, service duration, availability, and booking constraints are defined.',
    ]) {
      expect(text).toContain(copy)
    }

    expectOrder(text, [
      'What kind of website are you building?',
      'Salon appointment booking',
      'How should customers book appointments?',
      'Do all services have the same duration?',
      'Planning artifacts',
      'Agent handoff',
      "I'll implement appointment scheduling",
      'Ready for agent handoff',
    ])

    // The handoff reads the planning documents before the agent answers.
    const handoff = text.slice(
      text.indexOf('Agent handoff'),
      text.indexOf("I'll implement appointment scheduling"),
    )
    expectOrder(handoff, ['prd.md', 'ac.md', 'implementation tasks'])
  })

  it('holds the finished comparison, restarts the same storyboard, and keeps the panel frames', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', createMatchMediaMock(false))
    const container = mountSection()
    const section = container.querySelector('section')!
    const steps = createComparisonSteps()
    const frames = Array.from(section.querySelectorAll('[role="img"]'))
    expect(frames).toHaveLength(2)

    for (let index = 1; index < steps.length; index += 1) {
      act(() => {
        vi.advanceTimersByTime(steps[index]!.hold)
      })
    }
    expect(section.textContent).toContain('Requirements discovered during coding')
    expect(section.textContent).toContain('Ready for agent handoff')

    // The only control freezes the finished comparison for as long as needed.
    const pauseControl = section.querySelector('button')!
    act(() => {
      pauseControl.click()
    })
    expect(pauseControl.getAttribute('aria-pressed')).toBe('true')
    expect(pauseControl.textContent).toContain('Resume comparison animation')
    act(() => {
      vi.advanceTimersByTime(600_000)
    })
    expect(section.textContent).toContain('Requirements discovered during coding')

    // Resuming holds the outcome, then restarts from the shared idea.
    act(() => {
      pauseControl.click()
    })
    act(() => {
      vi.advanceTimersByTime(FINAL_STATE_HOLD)
    })
    expect(section.textContent).not.toContain('Requirements discovered during coding')
    expect(section.textContent).not.toContain('Ready for agent handoff')
    expect(section.textContent).toContain('I want to build a website.')

    const restartedFrames = Array.from(section.querySelectorAll('[role="img"]'))
    expect(restartedFrames).toHaveLength(frames.length)
    restartedFrames.forEach((frame, index) => {
      expect(frame).toBe(frames[index])
    })
  }, 20_000)

  it('streams progressively instead of jumping to the finished comparison', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', createMatchMediaMock(false))
    const container = mountSection()

    // The shared idea is visible immediately; the outcomes are not.
    expect(container.textContent).toContain('I want to build a website.')
    expect(container.textContent).not.toContain('Requirements discovered during coding')
    expect(container.textContent).not.toContain('Ready for agent handoff')

    act(() => {
      vi.advanceTimersByTime(2400)
    })
    expect(container.textContent).toContain("I'll create a responsive website")
    expect(container.textContent).not.toContain('Ready for agent handoff')

    // Each beat schedules the next one after React flushes, so walk the
    // storyboard until both outcomes are on screen.
    for (let beat = 0; beat < 150; beat += 1) {
      if (container.textContent?.includes('Ready for agent handoff')) {
        break
      }
      act(() => {
        vi.advanceTimersByTime(600)
      })
    }
    expect(container.textContent).toContain('Requirements discovered during coding')
    expect(container.textContent).toContain('Ready for agent handoff')
  })
})
