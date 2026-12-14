// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReviewSection } from '@/features/discovery/components/review-section'
import {
  DEFAULT_DISCOVERY_QUESTIONS,
  type ConfirmedDiscoveryContext,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const IDEA = 'A ledger app that supports recurring transactions for students.'

function answer(questionId: string, overrides: Partial<DiscoveryAnswer> = {}): DiscoveryAnswer {
  return {
    questionId,
    selectedIds: [],
    otherSelected: false,
    otherText: '',
    customItems: [],
    freeText: '',
    uncertain: false,
    optionalDeclined: false,
    ...overrides,
  }
}

function makeQuestions(): DiscoveryQuestion[] {
  return DEFAULT_DISCOVERY_QUESTIONS.map((question) => {
    if (question.id === 'BL04') {
      return {
        ...question,
        options: [
          { id: 'tracking', label: 'Income and expense tracking' },
          { id: 'recurring', label: 'Recurring transactions' },
        ],
      }
    }
    if (question.id === 'BL06') {
      return {
        ...question,
        options: [
          { id: 'no-additional-requirements', label: 'No additional requirements' },
          { id: 'offline', label: 'Offline access' },
        ],
      }
    }
    return question
  })
}

function makeAnswers(): Record<string, DiscoveryAnswer> {
  return {
    BL01: answer('BL01', { otherSelected: true, otherText: 'University students' }),
    BL02: answer('BL02', { selectedIds: ['spreadsheets-documents'] }),
    BL03: answer('BL03', { selectedIds: ['save-time'] }),
    BL04: answer('BL04', { selectedIds: ['tracking'] }),
    BL05: answer('BL05', { selectedIds: ['ease-of-use'] }),
    BL06: answer('BL06', { selectedIds: ['offline'] }),
  }
}

function makeDraft(
  answers: Record<string, DiscoveryAnswer>,
  questions: DiscoveryQuestion[],
  ideaText = IDEA,
): DiscoveryDraft {
  return {
    ideaText,
    categoryKey: 'generic',
    inferredName: 'Ledgerly',
    analysisSummary: '',
    currentQuestionIndex: questions.length - 1,
    sequenceVersion: 2,
    viewMode: 'review',
    questions,
    answers,
    resolvedConflictIds: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

let container: HTMLElement
let root: Root
const cleanups: Array<() => void> = []

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  cleanups.push(() => {
    root.unmount()
    container.remove()
  })
})

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup()
  }
})

async function flushUi(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function clickButtonContaining(text: string) {
  const button = Array.from(container.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.includes(text),
  )
  if (!button) {
    throw new Error(`Button containing "${text}" not found`)
  }
  await act(async () => {
    button.click()
  })
  await flushUi(2)
}

interface RenderOptions {
  answers?: Record<string, DiscoveryAnswer>
  ideaText?: string
  readOnly?: boolean
  confirmedContext?: ConfirmedDiscoveryContext | null
}

async function renderReview(options: RenderOptions = {}) {
  const questions = makeQuestions()
  const answers = options.answers ?? makeAnswers()
  const handlers = {
    onSaveAnswer: vi.fn(),
    onResolveConflict: vi.fn(),
    onBackToQuestions: vi.fn(),
    onConfirmDiscovery: vi.fn(),
  }
  await act(async () => {
    root.render(
      <ReviewSection
        draft={makeDraft(answers, questions, options.ideaText)}
        questions={questions}
        readOnly={options.readOnly ?? false}
        confirmedContext={options.confirmedContext ?? null}
        {...handlers}
      />,
    )
  })
  await flushUi()
  return { questions, answers, handlers }
}

describe('ReviewSection Project Brief (R39.4)', () => {
  it('shows the derived brief by default and toggles to All answers without mutating answers', async () => {
    const { answers, handlers } = await renderReview()
    const snapshot: unknown = JSON.parse(JSON.stringify(answers))

    expect(container.textContent).toContain('Project brief')
    expect(container.textContent).toContain('Target users & problem')
    expect(container.textContent).toContain('University students')
    expect(container.textContent).toContain('Essential capabilities')
    expect(container.textContent).not.toContain('Discovery answers')

    await clickButtonContaining('All answers')
    expect(container.textContent).toContain('Discovery answers')
    expect(container.textContent).toContain(
      'Which capabilities are essential for your first release?',
    )

    await clickButtonContaining('Brief')
    expect(container.textContent).toContain('Project brief')
    expect(container.textContent).toContain('University students')

    expect(handlers.onSaveAnswer).not.toHaveBeenCalled()
    expect(handlers.onConfirmDiscovery).not.toHaveBeenCalled()
    expect(JSON.parse(JSON.stringify(answers))).toEqual(snapshot)
  })

  it('opens the source editor from the brief and returns to the brief on Cancel without saving', async () => {
    const { handlers } = await renderReview()
    const briefEdit = container.querySelector<HTMLButtonElement>('[data-brief-edit="BL02"]')!
    expect(briefEdit).not.toBeNull()

    await act(async () => {
      briefEdit.click()
    })
    await flushUi()
    expect(container.textContent).toContain('Discovery answers')
    const saveButtons = Array.from(container.querySelectorAll('button')).filter(
      (button) => button.textContent?.trim() === 'Save',
    )
    expect(saveButtons).toHaveLength(1)

    await clickButtonContaining('Cancel')
    expect(container.textContent).toContain('Project brief')
    expect(container.textContent).toContain('Current approach')
    expect(container.textContent).not.toContain('Discovery answers')
    expect(handlers.onSaveAnswer).not.toHaveBeenCalled()
  })

  it('saves a brief edit through the existing inline editor handler', async () => {
    const { handlers } = await renderReview()
    const briefEdit = container.querySelector<HTMLButtonElement>('[data-brief-edit="BL02"]')!

    await act(async () => {
      briefEdit.click()
    })
    await flushUi()
    await clickButtonContaining('Through a manual process')
    await clickButtonContaining('Save')

    expect(handlers.onSaveAnswer).toHaveBeenCalledTimes(1)
    expect(handlers.onSaveAnswer).toHaveBeenCalledWith(
      'BL02',
      expect.objectContaining({ selectedIds: ['manual-process'] }),
    )
    expect(container.textContent).toContain('Project brief')
  })

  it('keeps the scope conflict visible in both presentations and blocks confirmation', async () => {
    const answers = makeAnswers()
    answers.BL04 = answer('BL04', {
      selectedIds: ['tracking'],
      otherSelected: true,
      otherText: 'No recurring transactions needed',
    })
    const { handlers } = await renderReview({ answers })

    expect(container.textContent).toContain('Your original idea included recurring transactions.')
    await clickButtonContaining('Continue to tech stack')
    expect(handlers.onConfirmDiscovery).not.toHaveBeenCalled()
    expect(container.textContent).toContain(
      'Confirm the updated requirement or revise the answer before continuing.',
    )

    await clickButtonContaining('All answers')
    expect(container.textContent).toContain('Your original idea included recurring transactions.')
    expect(container.textContent).toContain('Your current answer excludes recurring transactions.')
  })

  it('blocks confirmation on a missing required answer and opens its editor', async () => {
    const answers = makeAnswers()
    answers.BL03 = answer('BL03')
    const { handlers } = await renderReview({ answers })

    await clickButtonContaining('Continue to tech stack')

    expect(handlers.onConfirmDiscovery).not.toHaveBeenCalled()
    expect(container.textContent).toContain(
      'Complete the remaining required answers before choosing a tech stack.',
    )
    expect(container.textContent).toContain('Discovery answers')
    const saveButtons = Array.from(container.querySelectorAll('button')).filter(
      (button) => button.textContent?.trim() === 'Save',
    )
    expect(saveButtons).toHaveLength(1)
  })

  it('shows confirmed values only in read-only reference mode even when the draft differs', async () => {
    const answers = makeAnswers()
    answers.BL01 = answer('BL01', { otherSelected: true, otherText: 'Draft-only audience' })
    const confirmedContext: ConfirmedDiscoveryContext = {
      projectId: 'proj_1',
      projectName: 'Ledgerly',
      ideaText: IDEA,
      categoryKey: 'generic',
      analysisSummary: '',
      confirmedAt: '2026-01-01T00:00:00.000Z',
      items: [
        {
          questionId: 'BL01',
          code: 'BL01',
          sectionTitle: 'Project basics',
          prompt: 'Who are you building this for, and what problem do they face?',
          displayValue: 'University students',
          rawAnswer: answer('BL01', { otherSelected: true, otherText: 'University students' }),
        },
        {
          questionId: 'BL03',
          code: 'BL03',
          sectionTitle: 'Project basics',
          prompt: 'What is the main outcome your app should deliver?',
          displayValue: 'Save users time',
          rawAnswer: answer('BL03', { selectedIds: ['save-time'] }),
        },
      ],
    }
    await renderReview({ answers, readOnly: true, confirmedContext })

    expect(container.textContent).toContain('Project brief')
    expect(container.textContent).toContain('University students')
    expect(container.textContent).not.toContain('Draft-only audience')
    expect(container.querySelectorAll('button[aria-label^="Edit"]')).toHaveLength(0)
    expect(container.querySelectorAll('[data-brief-edit]')).toHaveLength(0)

    const confirmButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Continue to tech stack'),
    ) as HTMLButtonElement
    expect(confirmButton.disabled).toBe(true)

    await clickButtonContaining('All answers')
    expect(container.textContent).toContain('University students')
    expect(container.textContent).not.toContain('Draft-only audience')
  })
})
