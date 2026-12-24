// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnswerOptionList } from '@/features/discovery/components/answer-option-list'
import { normalizeDiscoveryDraft } from '@/features/discovery/domain/discovery-draft'
import { normalizeRecommendedAnswer } from '@/features/discovery/domain/discovery-recommendations'
import { classifyIdea } from '@/features/discovery/content/discovery-fixtures'
import {
  buildConfirmedDiscoveryContext,
  createEmptyAnswer,
  DiscoveryDraftSchema,
  DiscoveryQuestionSchema,
  type DiscoveryAnswer,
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

function draftForPosition(options: {
  currentSection: 'basics' | 'details'
  currentQuestionIndex: number
  sequenceVersion?: 2
}) {
  return DiscoveryDraftSchema.parse({
    ideaText: 'An appointment booking app for independent salons.',
    categoryKey: 'appointments',
    inferredName: 'Bookwise',
    analysisSummary: '',
    viewMode: 'questions',
    questions: [],
    answers: {},
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...options,
  })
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

describe('legacy draft phase migration', () => {
  it('maps a former unified basic index onto the basic phase', () => {
    const migrated = normalizeDiscoveryDraft(
      draftForPosition({ currentSection: 'basics', currentQuestionIndex: 2, sequenceVersion: 2 }),
    )
    expect(migrated.phase).toBe('basic')
    expect(migrated.currentQuestionIndex).toBe(2)
    expect(migrated.sequenceVersion).toBe(3)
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
    expect(migrated.phase).toBe('follow-up')
    expect(migrated.currentQuestionIndex).toBe(1)
    expect(migrated.viewMode).toBe('questions')
  })

  it('maps a pre-versioned adaptive position onto the follow-up phase', () => {
    const migrated = normalizeDiscoveryDraft(
      draftForPosition({ currentSection: 'details', currentQuestionIndex: 1 }),
    )
    expect(migrated.phase).toBe('follow-up')
    expect(migrated.currentQuestionIndex).toBe(0)
    expect(migrated.viewMode).toBe('review')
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

describe('recommendation normalization', () => {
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
