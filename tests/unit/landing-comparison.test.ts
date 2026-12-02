import { describe, expect, it } from 'vitest'
import {
  COMPARISON_IDEA,
  DIRECT_OUTCOME,
  DIRECT_SCRIPT,
  SPECENTER_OUTCOME,
  SPECENTER_SCRIPT,
} from '@/features/landing/comparison/comparison-content'
import {
  applyComparisonStep,
  createComparisonSteps,
  initialComparisonState,
  type ComparisonState,
} from '@/features/landing/comparison/comparison-sequence'
import type { SimulationBlock } from '@/features/landing/artifacts/agent-simulation'

const steps = createComparisonSteps()

function runSteps(): ComparisonState {
  return steps.reduce(applyComparisonStep, initialComparisonState())
}

function toolLabels(blocks: readonly SimulationBlock[]): string[] {
  return blocks.flatMap((block) =>
    block.kind === 'tool' ? `${block.call.tool} ${block.call.target}` : [],
  )
}

describe('comparison storyboard', () => {
  it('starts both workflows from the same vague idea', () => {
    const first = steps[0]
    expect(first?.id).toBe('shared-idea')
    expect(first?.direct).toEqual({ kind: 'prompt', id: 'direct-prompt-1', text: COMPARISON_IDEA })
    expect(first?.specenter).toEqual({ kind: 'idea' })
  })

  it('gives every beat a unique id and keeps the run between 20 and 30 seconds', () => {
    const ids = steps.map((step) => step.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(steps.length).toBeGreaterThan(30)

    const total = steps.reduce((sum, step) => sum + step.hold, 0)
    expect(total).toBeGreaterThanOrEqual(20_000)
    expect(total).toBeLessThanOrEqual(30_000)
  })

  it('keeps the direct workflow chronological', () => {
    const order: string[] = []
    for (const step of steps) {
      if (!step.direct) continue
      order.push(
        step.direct.kind === 'tool'
          ? `${step.direct.tool} ${step.direct.target}`
          : step.direct.kind,
      )
    }

    // Streamed answers arrive as several chunks, so collapse repeats.
    const collapsed = order.filter((entry, index) => entry !== order[index - 1])

    expect(collapsed).toEqual([
      'prompt',
      'answer',
      'create src/pages/index.tsx',
      'prompt',
      'answer',
      'create booking-form.tsx',
      'prompt',
      'answer',
      'update appointment schema',
      'prompt',
      'answer',
      'update availability checks',
      'outcome',
    ])
  })

  it('keeps the Specenter workflow chronological', () => {
    const order: string[] = []
    for (const step of steps) {
      if (!step.specenter) continue
      order.push(step.specenter.kind)
    }

    expect(order).toEqual(
      expect.arrayContaining([
        'idea',
        'question',
        'answer-selected',
        'artifacts',
        'tool',
        'answer',
        'outcome',
      ]),
    )
    expect(order[0]).toBe('idea')
    expect(order.at(-1)).toBe('outcome')

    const artifactsAt = order.indexOf('artifacts')
    const firstToolAt = order.indexOf('tool')
    const answerAt = order.indexOf('answer')
    expect(artifactsAt).toBeLessThan(firstToolAt)
    expect(firstToolAt).toBeLessThan(answerAt)
  })

  it('never reorders what a workflow has already shown', () => {
    let state = initialComparisonState()
    let directSignature: string[] = []
    let specenterSignature: string[] = []

    for (const step of steps) {
      state = applyComparisonStep(state, step)
      const nextDirect = state.direct.blocks.map((block) => `${block.id}:${block.kind}`)
      const nextSpecenter = state.specenter.blocks.map((block) => `${block.id}:${block.kind}`)
      expect(nextDirect.slice(0, directSignature.length)).toEqual(directSignature)
      expect(nextSpecenter.slice(0, specenterSignature.length)).toEqual(specenterSignature)
      directSignature = nextDirect
      specenterSignature = nextSpecenter
    }
  })

  it('finishes with both outcomes and no running activity left behind', () => {
    const final = runSteps()

    expect(final.direct.outcome).toBe(true)
    expect(final.specenter.outcome).toBe(true)
    expect(final.specenter.idea).toBe(true)
    expect(final.specenter.artifacts).toBe(true)
    expect(final.specenter.questions).toHaveLength(4)
    expect(final.specenter.questions.every((planned) => planned.answered)).toBe(true)

    const everyBlock = [...final.direct.blocks, ...final.specenter.blocks]
    expect(everyBlock.length).toBeGreaterThan(0)
    for (const block of everyBlock) {
      if (block.kind === 'tool') {
        expect(block.call.status).not.toBe('running')
      }
      if (block.kind === 'text') {
        expect(block.streaming).toBe(false)
        expect(block.content.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('hands the agent the planning documents before it answers', () => {
    const final = runSteps()
    expect(toolLabels(final.specenter.blocks)).toEqual([
      'read prd.md',
      'read ac.md',
      'load implementation tasks',
    ])

    const positions = final.specenter.blocks.map((block) => block.kind)
    expect(positions).toEqual(['tool', 'tool', 'tool', 'text'])
  })

  it('uses only the approved workflow copy', () => {
    const directText = finalDirectText()
    for (const sentence of [
      "I'll create a responsive website with a landing page, services section, and contact form.",
      "I'll add appointment scheduling and a booking form so customers can choose a service and available time.",
      "I'll update the booking logic and data model to support staff availability and prevent scheduling conflicts.",
      "I'll revise the availability calculation to account for service duration and existing staff bookings.",
    ]) {
      expect(directText).toContain(sentence)
    }

    const specenterText = finalSpecenterText()
    for (const sentence of [
      'What kind of website are you building?',
      'Salon appointment booking',
      'How should customers book appointments?',
      'Choose a service, staff member, and available time.',
      'Can multiple appointments overlap for the same staff member?',
      'Prevent overlapping appointments.',
      'Do all services have the same duration?',
      'No, each service has its own duration.',
      "I'll implement appointment scheduling using the defined service durations, staff availability, and conflict prevention rules.",
    ]) {
      expect(specenterText).toContain(sentence)
    }

    const banned = [
      'bad approach',
      'best approach',
      'guarantee',
      'bug-free',
      'token',
      'faster development',
    ]
    for (const phrase of banned) {
      expect(directText.toLowerCase()).not.toContain(phrase)
      expect(specenterText.toLowerCase()).not.toContain(phrase)
    }
  })

  it('keeps the approved outcome copy on both sides', () => {
    expect(DIRECT_OUTCOME.title).toBe('Requirements discovered during coding')
    expect(SPECENTER_OUTCOME.title).toBe('Ready for agent handoff')
    expect(DIRECT_SCRIPT.at(-1)?.kind).toBe('tool')
    expect(SPECENTER_SCRIPT.at(-1)?.kind).toBe('answer')
  })
})

function finalDirectText(): string {
  const final = runSteps()
  return final.direct.blocks
    .flatMap((block) => (block.kind === 'text' ? [block.content] : []))
    .join(' ')
}

function finalSpecenterText(): string {
  const final = runSteps()
  const questions = final.specenter.questions
    .flatMap((planned) => [
      planned.question.prompt,
      ...(planned.question.options ?? []).map((option) => option.label),
      planned.question.answer,
    ])
    .join(' ')
  const blocks = final.specenter.blocks
    .flatMap((block) => (block.kind === 'text' ? [block.content] : []))
    .join(' ')
  return `${questions} ${blocks}`
}
