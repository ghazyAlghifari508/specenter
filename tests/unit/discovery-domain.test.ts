import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DISCOVERY_QUESTIONS,
  DiscoveryDraftSchema,
  buildConfirmedDiscoveryContext,
  createEmptyAnswer,
  canAdvanceQuestion,
  formatDiscoveryAnswerForReview,
  isAnswerProvided,
  type DiscoveryAnswer,
} from '@/schemas/discovery'
import { normalizeDiscoveryDraft } from '@/features/discovery/domain/discovery-draft'
import {
  buildAdaptiveQuestionFixtures,
  buildAdaptiveFollowUpQuestionFixtures,
  classifyIdea,
  FINTRACK_QUESTIONS,
} from '@/features/discovery/content/discovery-fixtures'

const NOW = '2026-12-04T00:00:00.000Z'

function answer(questionId: string, values: Partial<DiscoveryAnswer> = {}): DiscoveryAnswer {
  return { ...createEmptyAnswer(questionId), ...values }
}

describe('Discovery question definitions and draft context', () => {
  it('defines all six fixed Project basics questions with the required response types and choices', () => {
    expect(DEFAULT_DISCOVERY_QUESTIONS.map((question) => question.prompt)).toEqual([
      'Who are you building this for, and what problem do they face?',
      'How do your users currently solve this problem?',
      'What is the main outcome your app should deliver?',
      'Which capabilities are essential for your first release?',
      'What matters most for your first release?',
      'Are there any additional requirements or constraints?',
    ])
    expect(DEFAULT_DISCOVERY_QUESTIONS.map((question) => question.type)).toEqual([
      'long-text',
      'single-choice',
      'single-choice',
      'editable-list',
      'multiple-choice',
      'long-text',
    ])
    expect(DEFAULT_DISCOVERY_QUESTIONS[0]?.placeholder).toBe(
      'Describe your intended users and their problem...',
    )
    expect(DEFAULT_DISCOVERY_QUESTIONS[1]?.options.map((option) => option.label)).toEqual([
      'Using an existing application',
      'Using spreadsheets or documents',
      'Through a manual process',
      "They don't have a solution yet",
    ])
    expect(DEFAULT_DISCOVERY_QUESTIONS[2]?.options.map((option) => option.label)).toEqual([
      'Make an existing process easier',
      'Save users time',
      'Reduce mistakes',
      'Enable something users cannot do today',
    ])
    expect(DEFAULT_DISCOVERY_QUESTIONS[4]?.options.map((option) => option.label)).toEqual([
      'Ease of use',
      'Performance',
      'Privacy',
      'Low cost',
      'Mobile experience',
    ])
    expect(DEFAULT_DISCOVERY_QUESTIONS[5]?.required).toBe(false)
    expect(DEFAULT_DISCOVERY_QUESTIONS[5]?.placeholder).toBe(
      'Budget, deadlines, integrations, or other constraints...',
    )
    expect(new Set(DEFAULT_DISCOVERY_QUESTIONS.map((question) => question.id)).size).toBe(6)
  })

  it('provides distinct contextual fixtures and keeps mentioned topics unresolved', () => {
    const finance = buildAdaptiveQuestionFixtures({
      ideaText: 'A personal finance app',
      answers: {},
    })
    const ecommerce = buildAdaptiveQuestionFixtures({
      ideaText: 'An e-commerce marketplace',
      answers: {},
    })
    const appointments = buildAdaptiveQuestionFixtures({
      ideaText: 'An appointment booking app',
      answers: {},
    })

    expect(finance.map((question) => question.prompt)).toEqual(
      expect.arrayContaining([
        'Which transaction types should be supported?',
        'Should recurring transactions be supported?',
      ]),
    )
    expect(ecommerce.map((question) => question.prompt)).toEqual(
      expect.arrayContaining([
        'Who will sell products on the platform?',
        'Which fulfillment methods should be supported?',
        'How should product inventory be managed?',
      ]),
    )
    expect(appointments.map((question) => question.prompt)).toEqual(
      expect.arrayContaining([
        'Should customers choose a specific staff member?',
        'Which scheduling rules should be supported?',
        'How should appointment cancellations be handled?',
        'How should customers pay for appointments?',
        'Which appointment notifications should be sent?',
        'How should missed appointments or late arrivals be handled?',
      ]),
    )
    expect(new Set(finance.map((question) => question.id)).size).toBe(finance.length)
    expect(new Set(ecommerce.map((question) => question.id)).size).toBe(ecommerce.length)
    expect(new Set(appointments.map((question) => question.id)).size).toBe(appointments.length)

    const coveredRecurring = buildAdaptiveQuestionFixtures({
      ideaText: 'A personal finance app',
      answers: {
        BL04: answer('BL04', { customItems: ['Recurring transactions'] }),
      },
    })
    expect(coveredRecurring.map((question) => question.prompt)).toContain(
      'Should recurring transactions be supported?',
    )
  })

  it('asks for policy details when a capability is only mentioned and accepts an explicit resolution', () => {
    const mentionedCancellation = buildAdaptiveQuestionFixtures({
      ideaText: 'Customers can cancel appointments in the booking application.',
      answers: {},
    })
    expect(mentionedCancellation.map((question) => question.id)).toContain('BOOKING-CANCELLATIONS')

    const resolvedCancellation = buildAdaptiveQuestionFixtures({
      ideaText:
        'Customers can cancel or reschedule appointments up to 24 hours before the booking.',
      answers: {},
    })
    expect(resolvedCancellation.map((question) => question.id)).not.toContain(
      'BOOKING-CANCELLATIONS',
    )
  })

  it('combines adaptive candidates from every relevant project domain', () => {
    const marketplaceBooking = buildAdaptiveQuestionFixtures({
      ideaText:
        'A marketplace for booking independent salon appointments with multiple service providers.',
      answers: {},
    })
    const ids = marketplaceBooking.map((question) => question.id)

    expect(ids).toContain('SHOP-SELLERS')
    expect(ids).toContain('BOOKING-CANCELLATIONS')
    expect(ids).toContain('BOOKING-STAFF')
  })

  it('adds only finite, unanswered follow-ups for material decisions', () => {
    const bookingQuestions = buildAdaptiveQuestionFixtures({
      ideaText: 'An appointment booking app',
      answers: {},
    })
    const bookingFollowUps = buildAdaptiveFollowUpQuestionFixtures({
      questions: bookingQuestions,
      answers: {
        'BOOKING-PAYMENTS': answer('BOOKING-PAYMENTS', { selectedIds: ['deposit'] }),
      },
    })
    expect(bookingFollowUps.map((question) => question.id)).toEqual([
      'BOOKING-DEPOSIT-CANCELLATION',
    ])
    expect(
      buildAdaptiveFollowUpQuestionFixtures({
        questions: [...bookingQuestions, ...bookingFollowUps],
        answers: {
          'BOOKING-PAYMENTS': answer('BOOKING-PAYMENTS', { selectedIds: ['deposit'] }),
        },
      }),
    ).toEqual([])
    expect(
      buildAdaptiveFollowUpQuestionFixtures({
        questions: bookingQuestions,
        answers: {
          'BOOKING-PAYMENTS': answer('BOOKING-PAYMENTS', {
            selectedIds: ['deposit'],
            uncertain: true,
          }),
        },
      }),
    ).toEqual([])
  })

  it('lets optional details stay empty and keeps legacy optional-decline review text', () => {
    const optionalQuestion = DEFAULT_DISCOVERY_QUESTIONS[5]!
    const empty = createEmptyAnswer(optionalQuestion.id)
    expect(canAdvanceQuestion(optionalQuestion, empty)).toBe(true)
    expect(isAnswerProvided(optionalQuestion, empty)).toBe(false)
    expect(formatDiscoveryAnswerForReview(optionalQuestion, empty)).toBe(
      'No additional details provided',
    )
    expect(
      formatDiscoveryAnswerForReview(optionalQuestion, {
        ...empty,
        optionalDeclined: true,
      }),
    ).toBe('Nothing else for now')
  })

  it('keeps idea classification questions adaptive and supports variable question counts', () => {
    const finance = classifyIdea('A personal finance app')
    const ecommerce = classifyIdea('An e-commerce marketplace')
    expect(finance.questions.length).toBeGreaterThan(0)
    expect(ecommerce.questions.length).toBeGreaterThan(0)
    expect(finance.questions.map((question) => question.id)).not.toEqual(
      ecommerce.questions.map((question) => question.id),
    )
    expect(DiscoveryDraftSchema.shape.questions.safeParse([]).success).toBe(true)
  })

  it('migrates old baseline free-text answers and retains adaptive answers', () => {
    const oldBaselineQuestions = DEFAULT_DISCOVERY_QUESTIONS.filter((question) =>
      ['BL02', 'BL04'].includes(question.id),
    ).map((question) => ({ ...question, type: 'free-text' as const }))
    const adaptiveQuestions = classifyIdea('A personal finance app').questions
    const legacyDraft = DiscoveryDraftSchema.parse({
      ideaText: 'A personal finance app',
      categoryKey: 'finance-fintrack',
      inferredName: 'Fintrack',
      analysisSummary: 'Finance planning',
      currentQuestionIndex: 2,
      viewMode: 'questions',
      questions: [...oldBaselineQuestions, ...adaptiveQuestions],
      answers: {
        BL02: answer('BL02', { freeText: 'Using a spreadsheet' }),
        BL04: answer('BL04', { freeText: 'Record income and recurring expenses' }),
        DQ01: answer('DQ01', { selectedIds: ['private-records'] }),
      },
      updatedAt: NOW,
    })

    const migrated = normalizeDiscoveryDraft(legacyDraft)
    expect(migrated.questions.map((question) => question.id)).toEqual(
      adaptiveQuestions.map((question) => question.id),
    )
    expect(migrated.answers.BL02?.otherText).toBe('Using a spreadsheet')
    expect(migrated.answers.BL04?.customItems).toEqual(['Record income and recurring expenses'])
    expect(migrated.answers.DQ01?.selectedIds).toEqual(['private-records'])
    expect(migrated.currentSection).toBe('basics')
  })

  it('maps legacy adaptive answers into visible fixed questions while retaining their source data', () => {
    const oldAdaptiveAnswers = {
      DQ01: answer('DQ01', { selectedIds: ['personal-expense-tracking'] }),
      DQ02: answer('DQ02', { selectedIds: ['families', 'freelancers'] }),
      DQ03: answer('DQ03', {
        selectedIds: ['categorize-transactions', 'export-transaction-records'],
      }),
      DQ04: answer('DQ04', { selectedIds: ['private-records'] }),
      DQ05: answer('DQ05', {
        selectedIds: ['simple-and-easy-interface', 'data-privacy'],
      }),
      DQ06: answer('DQ06', { freeText: 'Monthly statement export' }),
    }
    const legacyDraft = DiscoveryDraftSchema.parse({
      ideaText: 'A personal finance app',
      categoryKey: 'finance-fintrack',
      inferredName: 'Fintrack',
      analysisSummary: 'Finance planning',
      currentQuestionIndex: 5,
      viewMode: 'review',
      questions: FINTRACK_QUESTIONS,
      answers: oldAdaptiveAnswers,
      updatedAt: NOW,
    })

    const migrated = normalizeDiscoveryDraft(legacyDraft)
    expect(migrated.answers.BL01?.freeText).toBe('Families, Freelancers')
    expect(migrated.answers.BL03?.otherText).toBe('Personal expense tracking')
    expect(migrated.answers.BL04?.customItems).toEqual([
      'Categorize transactions',
      'Export transaction records',
    ])
    expect(migrated.answers.BL05?.selectedIds).toEqual(['ease-of-use', 'privacy'])
    expect(migrated.answers.BL06?.freeText).toContain('Each user manages their own private records')
    expect(migrated.answers.BL06?.freeText).toContain('Monthly statement export')
    expect(migrated.answers.DQ01?.selectedIds).toEqual(['personal-expense-tracking'])
    expect(migrated.answers.DQ06?.freeText).toBe('Monthly statement export')
  })

  it('requires an editable-list answer and confirms Project basics with adaptive details', () => {
    const capabilities = DEFAULT_DISCOVERY_QUESTIONS.find((question) => question.id === 'BL04')!
    expect(isAnswerProvided(capabilities, answer('BL04'))).toBe(false)
    expect(
      isAnswerProvided(capabilities, answer('BL04', { customItems: ['Export reports'] })),
    ).toBe(true)

    const adaptiveQuestions = classifyIdea('An e-commerce marketplace').questions
    const draft = DiscoveryDraftSchema.parse({
      ideaText: 'An e-commerce marketplace',
      categoryKey: 'ecommerce',
      inferredName: 'Cartflow',
      analysisSummary: 'Marketplace planning',
      currentQuestionIndex: 0,
      currentSection: 'details',
      viewMode: 'review',
      questions: adaptiveQuestions,
      answers: {
        BL01: answer('BL01', { freeText: 'Independent makers need a sales channel.' }),
        ...Object.fromEntries(
          DEFAULT_DISCOVERY_QUESTIONS.slice(1).map((question) => [
            question.id,
            answer(question.id, {
              selectedIds: question.type === 'single-choice' ? [question.options[0]!.id] : [],
              customItems: question.type === 'editable-list' ? ['Product catalog'] : [],
              freeText: question.type === 'long-text' ? 'No extra constraints.' : '',
            }),
          ]),
        ),
        ...Object.fromEntries(
          adaptiveQuestions.map((question) => [
            question.id,
            answer(question.id, { uncertain: true }),
          ]),
        ),
      },
      updatedAt: NOW,
    })

    const confirmed = buildConfirmedDiscoveryContext({
      projectId: 'proj_discovery_domain',
      projectName: 'Cartflow',
      draft,
    })
    expect(confirmed.items).toHaveLength(
      DEFAULT_DISCOVERY_QUESTIONS.length + adaptiveQuestions.length,
    )
    expect(confirmed.items.slice(0, 6).map((item) => item.questionId)).toEqual(
      DEFAULT_DISCOVERY_QUESTIONS.map((question) => question.id),
    )
    expect(confirmed.items.slice(6).map((item) => item.questionId)).toEqual(
      adaptiveQuestions.map((question) => question.id),
    )
    expect(confirmed.items[0]?.displayValue).toBe('Independent makers need a sales channel.')
  })
})
