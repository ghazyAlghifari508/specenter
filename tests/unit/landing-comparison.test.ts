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
  FINAL_STATE_HOLD,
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

  it('gives every beat a unique id, keeps the story between 20 and 30 seconds, and holds the final state for 2-4 seconds', () => {
    const ids = steps.map((step) => step.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(steps.length).toBeGreaterThan(30)

    const storyboard = steps.reduce((sum, step) => sum + step.hold, 0)
    expect(storyboard).toBeGreaterThanOrEqual(20_000)
    expect(storyboard).toBeLessThanOrEqual(30_000)

    // The completed comparison is held by the loop, not by a no-op step: 2–4 s
    // is long enough to read the outcome and short enough to keep the loop live.
    expect(FINAL_STATE_HOLD).toBeGreaterThanOrEqual(2_000)
    expect(FINAL_STATE_HOLD).toBeLessThanOrEqual(4_000)
    expect(storyboard + FINAL_STATE_HOLD).toBeLessThanOrEqual(30_000)
  })

  it('ends on a real beat so the restart never renders an empty hold frame', () => {
    for (const step of steps) {
      expect(Boolean(step.direct) || Boolean(step.specenter)).toBe(true)
    }
    expect(steps.at(-1)?.id).toBe('specenter-outcome')
    expect(steps.at(-1)?.specenter).toEqual({ kind: 'outcome' })
  })

  it('restarts from a complete initial scene and replays identical cycles', () => {
    const completed = JSON.stringify(runSteps())

    for (let cycle = 0; cycle < 3; cycle += 1) {
      expect(JSON.stringify(runSteps())).toBe(completed)
    }

    // Both panels keep their own starting content, so a restart is a real scene
    // (shared prompt plus the idea card) and not a cleared/blank frame.
    const restarted = steps.slice(0, 1).reduce(applyComparisonStep, initialComparisonState())
    expect(restarted.direct.blocks.map((block) => block.id)).toEqual(['direct-prompt-1'])
    expect(restarted.direct.outcome).toBe(false)
    expect(restarted.specenter.idea).toBe(true)
    expect(restarted.specenter.questions).toHaveLength(0)
    expect(restarted.specenter.artifacts).toBe(false)
    expect(restarted.specenter.blocks).toHaveLength(0)
    expect(restarted.specenter.outcome).toBe(false)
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
      'read spec.md',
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
