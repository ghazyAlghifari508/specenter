// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnswerOptionList } from '@/features/discovery/components/answer-option-list'
import {
  buildAdaptiveFollowUpQuestionFixtures,
  buildDiscoveryRecommendation,
  classifyIdea,
} from '@/features/discovery/content/discovery-fixtures'
import {
  MAX_RECOMMENDATION_ROUNDS,
  normalizeRecommendedAnswer,
  orchestrateRecommendAllAnswers,
  type RecommendationEngine,
} from '@/features/discovery/domain/discovery-recommendations'
import { resolvePersistedQuestionIndex } from '@/features/discovery/domain/discovery-sequence'
import {
  buildConfirmedDiscoveryContext,
  canAdvanceQuestion,
  createEmptyAnswer,
  DiscoveryQuestionSchema,
  isAnswerProvided,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const ROOT_CLEANUPS: Array<() => Promise<void>> = []

async function renderAnswerList(question: DiscoveryQuestion, answer: DiscoveryAnswer) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  await act(async () => {
    root.render(<AnswerOptionList question={question} answer={answer} onChange={() => {}} />)
  })
  ROOT_CLEANUPS.push(async () => {
    await act(async () => root.unmount())
    container.remove()
  })
  return container
}

function choiceQuestion(overrides: Partial<DiscoveryQuestion> & { id: string }) {
  return DiscoveryQuestionSchema.parse({
    code: overrides.id,
    sectionTitle: 'Discovery',
    prompt: 'Choose one',
    helperText: '',
    type: 'single-choice',
    presentation: 'chips',
    required: true,
    allowOther: true,
    options: [
      { id: 'a', label: 'Option A' },
      { id: 'b', label: 'Option B' },
    ],
    ...overrides,
  })
}

function baselineQuestions(count: number): DiscoveryQuestion[] {
  return Array.from({ length: count }, (_, index) => choiceQuestion({ id: `BASE-${index}` }))
}

function draftForPosition(options: {
  currentSection: 'basics' | 'details'
  currentQuestionIndex: number
  sequenceVersion?: 2
}): DiscoveryDraft {
  return {
    ideaText: 'An appointment booking app for independent salons.',
    categoryKey: 'appointments',
    inferredName: 'Bookwise',
    analysisSummary: '',
    viewMode: 'questions',
    questions: [],
    answers: {},
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...options,
  }
}

beforeEach(() => {
  vi.restoreAllMocks()
})

afterEach(async () => {
  while (ROOT_CLEANUPS.length > 0) {
    const cleanup = ROOT_CLEANUPS.pop()
    if (cleanup) {
      await cleanup()
    }
  }
})

describe('single-choice presentation normalization (R38.39 §3)', () => {
  it('renders a chip-configured single-choice question with the standard option rows', async () => {
    const question = choiceQuestion({ id: 'TEST-CHIPS-SINGLE' })
    const container = await renderAnswerList(question, createEmptyAnswer(question.id))

    expect(container.querySelector('[data-presentation="rows"]')).not.toBeNull()
    expect(container.querySelector('[data-presentation="chips"]')).toBeNull()
    expect(container.querySelectorAll('button[role="radio"]')).toHaveLength(3)
  })

  it('keeps the multi-select chip presentation for multiple-choice questions', async () => {
    const question = choiceQuestion({
      id: 'TEST-CHIPS-MULTI',
      type: 'multiple-choice',
      prompt: 'Choose several',
    })
    const container = await renderAnswerList(question, createEmptyAnswer(question.id))

    expect(container.querySelector('[data-presentation="chips"]')).not.toBeNull()
    expect(container.querySelector('[data-presentation="rows"]')).toBeNull()
    expect(container.querySelectorAll('button[role="checkbox"]')).toHaveLength(3)
  })
})

describe('legacy draft position migration (R38.39 §9)', () => {
  it('maps a former Project basics position to the same question in the unified sequence', () => {
    const index = resolvePersistedQuestionIndex({
      draft: draftForPosition({ currentSection: 'basics', currentQuestionIndex: 2 }),
      baselineQuestions: baselineQuestions(6),
      adaptiveQuestions: [choiceQuestion({ id: 'ADAPTIVE-ONE' })],
    })
    expect(index).toBe(2)
  })

  it('maps a former Project details position after the baseline questions', () => {
    const index = resolvePersistedQuestionIndex({
      draft: draftForPosition({ currentSection: 'details', currentQuestionIndex: 1 }),
      baselineQuestions: baselineQuestions(6),
      adaptiveQuestions: [
        choiceQuestion({ id: 'ADAPTIVE-ONE' }),
        choiceQuestion({ id: 'ADAPTIVE-TWO' }),
      ],
    })
    expect(index).toBe(7)
  })

  it('trusts unified indexes written by R38.39', () => {
    const index = resolvePersistedQuestionIndex({
      draft: draftForPosition({
        currentSection: 'details',
        currentQuestionIndex: 6,
        sequenceVersion: 2,
      }),
      baselineQuestions: baselineQuestions(6),
      adaptiveQuestions: [choiceQuestion({ id: 'ADAPTIVE-ONE' })],
    })
    expect(index).toBe(6)
  })

  it('keeps confirmed discovery artifacts readable with their answers', () => {
    const analysis = classifyIdea(
      'A personal finance web application for individuals to track expenses and budgets.',
    )
    const confirmed = buildConfirmedDiscoveryContext({
      projectId: 'proj_r3839',
      projectName: 'Fintrack',
      draft: {
        ...draftForPosition({ currentSection: 'details', currentQuestionIndex: 0 }),
        questions: analysis.questions,
        answers: {
          BL01: {
            ...createEmptyAnswer('BL01'),
            otherSelected: true,
            otherText: 'Individual budgeters',
          },
        },
      },
    })
    expect(confirmed.items.length).toBeGreaterThan(6)
    expect(confirmed.items[0]?.questionId).toBe('BL01')
    expect(confirmed.items[0]?.displayValue).toBe('Individual budgeters')
  })
})

describe('batch recommendations (R38.39 §6)', () => {
  const ideaText =
    'A personal finance web application for individuals to track expenses and budgets.'

  function fixtureEngine(): RecommendationEngine {
    return {
      recommendAnswer: async ({ question, questions, answers }) =>
        buildDiscoveryRecommendation({ ideaText, question, questions, answers }),
      generateFollowUps: async ({ questions, answers }) =>
        buildAdaptiveFollowUpQuestionFixtures({ questions, answers }),
    }
  }

  it('fills unanswered questions while preserving manual and confirmed answers', async () => {
    const questions: DiscoveryQuestion[] = [
      choiceQuestion({ id: 'Q-MANUAL', required: true }),
      choiceQuestion({ id: 'Q-CONFIRMED', required: true }),
      choiceQuestion({ id: 'Q-OPEN', required: true }),
      choiceQuestion({ id: 'Q-OPTIONAL', required: false }),
    ]
    const manual: DiscoveryAnswer = {
      ...createEmptyAnswer('Q-MANUAL'),
      selectedIds: ['a'],
      provenance: 'manual',
    }
    const confirmed: DiscoveryAnswer = {
      ...createEmptyAnswer('Q-CONFIRMED'),
      selectedIds: ['b'],
      provenance: 'recommended',
      recommendationConfirmed: true,
    }
    const outcome = await orchestrateRecommendAllAnswers({
      baselineQuestions: questions,
      adaptiveQuestions: [],
      answers: { 'Q-MANUAL': manual, 'Q-CONFIRMED': confirmed },
      engine: fixtureEngine(),
    })

    expect(outcome.aborted).toBe(false)
    expect(outcome.answers['Q-MANUAL']).toEqual(manual)
    expect(outcome.answers['Q-CONFIRMED']).toEqual(confirmed)
    expect(outcome.recommendedQuestionIds).not.toContain('Q-MANUAL')
    expect(outcome.recommendedQuestionIds).not.toContain('Q-CONFIRMED')
    for (const question of questions) {
      expect(isAnswerProvided(question, outcome.answers[question.id])).toBe(true)
      expect(canAdvanceQuestion(question, outcome.answers[question.id])).toBe(true)
    }
    expect(outcome.answers['Q-OPEN']?.provenance).toBe('recommended')
  })

  it('recommends adaptive follow-ups introduced by its own answers without duplicates', async () => {
    const trigger = DiscoveryQuestionSchema.parse({
      id: 'BOOKING-PAYMENTS',
      code: 'BOOKING-PAYMENTS',
      sectionTitle: 'Payments',
      prompt: 'How should deposits be collected?',
      helperText: '',
      type: 'single-choice',
      presentation: 'rows',
      required: true,
      allowOther: false,
      options: [
        { id: 'deposit', label: 'Collect a deposit' },
        { id: 'none', label: 'No deposit' },
      ],
    })
    const outcome = await orchestrateRecommendAllAnswers({
      baselineQuestions: [trigger],
      adaptiveQuestions: [],
      answers: {
        'BOOKING-PAYMENTS': {
          ...createEmptyAnswer('BOOKING-PAYMENTS'),
          selectedIds: ['deposit'],
        },
      },
      engine: fixtureEngine(),
    })

    expect(outcome.questions.map((question) => question.id)).toContain(
      'BOOKING-DEPOSIT-CANCELLATION',
    )
    expect(outcome.answers['BOOKING-DEPOSIT-CANCELLATION']?.provenance).toBe('recommended')
    expect(new Set(outcome.questions.map((question) => question.id)).size).toBe(
      outcome.questions.length,
    )
  })

  it('stops after the bounded number of recommendation rounds', async () => {
    let generated = 0
    const outcome = await orchestrateRecommendAllAnswers({
      baselineQuestions: [choiceQuestion({ id: 'Q-ROOT' })],
      adaptiveQuestions: [],
      answers: {},
      engine: {
        recommendAnswer: async ({ question }) => ({
          ...createEmptyAnswer(question.id),
          selectedIds: [question.options[0]!.id],
        }),
        generateFollowUps: async () => {
          generated += 1
          return [choiceQuestion({ id: `FOLLOW-${generated}` })]
        },
      },
    })

    expect(outcome.questions.length).toBe(1 + MAX_RECOMMENDATION_ROUNDS)
  })

  it('rejects invalid engine answers instead of replacing existing values', () => {
    const question = choiceQuestion({ id: 'Q-INVALID' })
    expect(
      normalizeRecommendedAnswer(question, {
        ...createEmptyAnswer(question.id),
        selectedIds: ['not-an-option'],
      }),
    ).toBeNull()
    expect(
      normalizeRecommendedAnswer(question, {
        ...createEmptyAnswer(question.id),
        selectedIds: ['a', 'b'],
      })?.selectedIds,
    ).toEqual(['a'])
  })
})
