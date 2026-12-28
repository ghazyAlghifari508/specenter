import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DISCOVERY_QUESTIONS,
  DiscoveryDraftSchema,
  buildConfirmedDiscoveryContext,
  createEmptyAnswer,
  canAdvanceQuestion,
  formatDiscoveryAnswerForReview,
  isAnswerProvided,
  reconcileDiscoveryAnswers,
  type DiscoveryAnswer,
} from '@/schemas/discovery'
import { normalizeDiscoveryDraft } from '@/features/discovery/domain/discovery-draft'
import { validateDiscoveryDraftContent } from '@/features/discovery/domain/discovery-validation'
import {
  buildAdaptiveQuestionFixtures,
  buildAdaptiveFollowUpQuestionFixtures,
  buildContextualDefaultQuestions,
  buildDiscoveryRecommendation,
  classifyIdea,
  detectDiscoveryConflicts,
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
      'single-choice',
      'single-choice',
      'single-choice',
      'multiple-choice',
      'multiple-choice',
      'multiple-choice',
    ])
    expect(DEFAULT_DISCOVERY_QUESTIONS.map((question) => question.presentation)).toEqual([
      'chips',
      'rows',
      'rows',
      'chips',
      'chips',
      'chips',
    ])
    expect(DEFAULT_DISCOVERY_QUESTIONS.slice(0, 6).map((question) => question.allowOther)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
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
    expect(DEFAULT_DISCOVERY_QUESTIONS[5]?.allowNothingElse).toBe(true)
    expect(new Set(DEFAULT_DISCOVERY_QUESTIONS.map((question) => question.id)).size).toBe(6)
  })

  it('builds finance, booking, and marketplace bubbles from the current idea and answers', () => {
    const finance = buildContextualDefaultQuestions({
      ideaText:
        'A mobile-first personal finance app for university students to track expenses and budgets on Android.',
      answers: {
        BL01: answer('BL01', { selectedIds: ['finance-student-expenses'] }),
      },
    })
    const booking = buildContextualDefaultQuestions({
      ideaText: 'An appointment booking app for salons replacing bookings through messaging apps.',
      answers: {},
    })
    const marketplace = buildContextualDefaultQuestions({
      ideaText: 'A multi-vendor marketplace for independent makers to sell handmade products.',
      answers: {},
    })
    const financeCapabilities = finance[3]!.options.map((option) => option.label).join(' ')
    const financeConstraints = finance[5]!.options.map((option) => option.label).join(' ')

    expect(finance[0]!.options.map((option) => option.label).join(' ')).toContain('students')
    expect(financeCapabilities).toContain('Income and expense tracking')
    expect(financeCapabilities).not.toContain('seller')
    expect(financeConstraints).toContain('No bank synchronization')
    expect(
      booking[0]!.options
        .map((option) => option.label)
        .join(' ')
        .toLowerCase(),
    ).toContain('salon')
    expect(booking[3]!.options.map((option) => option.label).join(' ')).toContain('appointment')
    const bookingWithExclusions = buildContextualDefaultQuestions({
      ideaText:
        'Plan a booking application for independent beauty salons that may not use marketplace discovery or multi-branch management. Customers book appointments with staff and pay at the salon without online payments.',
      answers: {},
    })
    const bookingExclusionOptions = bookingWithExclusions[0]!.options
      .map((option) => option.label)
      .join(' ')
    expect(bookingExclusionOptions).toContain('Salon owners')
    expect(bookingExclusionOptions).not.toContain('Independent sellers')
    expect(bookingWithExclusions[3]!.options.map((option) => option.label).join(' ')).toContain(
      'appointment',
    )
    expect(marketplace[3]!.options.map((option) => option.label).join(' ')).toContain(
      'Product catalog',
    )
    expect(marketplace[3]!.options.map((option) => option.label).join(' ')).toContain(
      'Seller management',
    )
    expect(finance[0]!.options.map((option) => option.id)).toContain('finance-student-expenses')
    expect(finance[3]!.options.map((option) => option.id)).not.toEqual(
      booking[3]!.options.map((option) => option.id),
    )
    const financeDetails = buildAdaptiveQuestionFixtures({
      ideaText:
        'A mobile personal finance app for university students on Android and Flutter to track expenses.',
      answers: {},
    })
    expect(financeDetails.map((question) => question.id).join(' ')).not.toMatch(/LEARN|CAMPUS/i)
  })

  it('keeps single-vendor constraint options stable when capability ids contain a marketplace prefix', () => {
    const ideaText =
      'Build an online storefront for an independent furniture maker. Customers browse a product catalog, add items to a cart, and complete checkout. The owner manages products, inventory, and orders.'
    const answers: Record<string, DiscoveryAnswer> = {
      BL01: answer('BL01', { selectedIds: ['store-small-business'], provenance: 'recommended' }),
      BL02: answer('BL02', { selectedIds: ['manual-process'], provenance: 'manual' }),
      BL03: answer('BL03', {
        selectedIds: ['enable-new-capability'],
        provenance: 'recommended',
      }),
      BL04: answer('BL04', {
        selectedIds: [
          'marketplace-product-catalog',
          'marketplace-product-search',
          'marketplace-shopping-cart',
          'marketplace-checkout',
          'marketplace-inventory',
        ],
        provenance: 'recommended',
      }),
      BL05: answer('BL05', {
        selectedIds: ['ease-of-use', 'mobile-experience'],
        provenance: 'recommended',
      }),
      BL06: answer('BL06', { selectedIds: ['store-single-vendor'], provenance: 'recommended' }),
    }
    const questions = buildContextualDefaultQuestions({ ideaText, answers })
    const constraints = questions.find((question) => question.id === 'BL06')
    expect(constraints?.options.map((option) => option.id)).toContain('store-single-vendor')
    expect(constraints?.options.map((option) => option.id)).not.toContain(
      'marketplace-seller-approval',
    )

    const draft = {
      ideaText,
      categoryKey: 'ecommerce' as const,
      inferredName: 'Artisan Furniture Storefront',
      analysisSummary: 'An online storefront for a furniture maker.',
      currentQuestionIndex: 2,
      currentSection: 'basics' as const,
      sequenceVersion: 3 as const,
      phase: 'basic' as const,
      viewMode: 'questions' as const,
      questions: [],
      answers,
      updatedAt: NOW,
    }
    expect(validateDiscoveryDraftContent(draft)).toMatchObject({ ok: true })
  })

  it('requires a non-empty custom answer and represents no additional requirements explicitly', () => {
    const [targetUsers, , , capabilities, , constraints] = buildContextualDefaultQuestions({
      ideaText: 'A personal finance app for students.',
      answers: {},
    })
    const nothingElse = answer('BL06', { selectedIds: ['no-additional-requirements'] })

    expect(canAdvanceQuestion(targetUsers!, answer('BL01', { otherSelected: true }))).toBe(false)
    expect(
      canAdvanceQuestion(
        capabilities!,
        answer('BL04', { selectedIds: [capabilities!.options[0]!.id], otherSelected: true }),
      ),
    ).toBe(false)
    expect(canAdvanceQuestion(constraints!, answer('BL06', { otherSelected: true }))).toBe(false)
    expect(isAnswerProvided(constraints!, nothingElse)).toBe(true)
    expect(canAdvanceQuestion(constraints!, nothingElse)).toBe(true)
    expect(formatDiscoveryAnswerForReview(constraints!, nothingElse)).toBe(
      'No additional requirements',
    )
  })

  it('recommends schema-valid answers for selectable and text questions', () => {
    const questions = buildContextualDefaultQuestions({
      ideaText: 'A personal finance app for university students to track income and expenses.',
      answers: {},
    })
    const basics = Object.fromEntries(
      questions.map((question) => [question.id, createEmptyAnswer(question.id)]),
    )
    const targetUsers = buildDiscoveryRecommendation({
      ideaText: 'A personal finance app for university students.',
      question: questions[0]!,
      answers: basics,
    })
    const capabilities = buildDiscoveryRecommendation({
      ideaText: 'A personal finance app for university students.',
      question: questions[3]!,
      answers: basics,
    })
    const adaptiveTextQuestion = classifyIdea('A personal finance app').questions.find(
      (question) => question.type === 'long-text',
    )!
    const textRecommendation = buildDiscoveryRecommendation({
      ideaText: 'A personal finance app for students to track monthly spending.',
      question: adaptiveTextQuestion,
      answers: basics,
    })

    expect(targetUsers.questionId).toBe('BL01')
    expect(targetUsers.selectedIds).toHaveLength(1)
    expect(questions[0]!.options.map((option) => option.id)).toContain(targetUsers.selectedIds[0])
    expect(capabilities.selectedIds.length).toBeGreaterThan(0)
    expect(capabilities.selectedIds.length).toBeLessThan(questions[3]!.options.length)
    expect(
      capabilities.selectedIds.every((id) =>
        questions[3]!.options.some((option) => option.id === id),
      ),
    ).toBe(true)
    expect(textRecommendation.freeText).toMatch(/preserve|continue|correct/i)
    expect(textRecommendation.provenance).toBe('recommended')
    expect(textRecommendation.recommendationConfirmed).toBe(false)

    const financeDetails = classifyIdea(
      'A personal finance app that supports recurring transactions.',
    ).questions
    const importQuestion = financeDetails.find((question) => question.id === 'FIN-IMPORTS')!
    const exclusionAnswers = {
      ...basics,
      BL06: answer('BL06', { otherSelected: true, otherText: 'No bank synchronization.' }),
    }
    const importRecommendation = buildDiscoveryRecommendation({
      ideaText: 'A personal finance app for students.',
      question: importQuestion,
      questions: [...questions, ...financeDetails],
      answers: exclusionAnswers,
    })
    expect(importRecommendation.selectedIds).not.toContain('bank-sync')

    const privacyQuestion = classifyIdea(
      'A personal finance app for individual accounts only.',
    ).questions.find((question) => question.id === 'DQ04')!
    const privacyRecommendation = buildDiscoveryRecommendation({
      ideaText: 'A personal finance app for individual accounts only.',
      question: privacyQuestion,
      answers: {},
    })
    expect(privacyRecommendation.selectedIds).toEqual(['private-records'])

    const customOnlyConstraints = buildDiscoveryRecommendation({
      ideaText: 'A personal finance app.',
      question: questions[5]!,
      answers: {
        BL06: answer('BL06', { otherSelected: true, otherText: 'Offline access' }),
      },
    })
    expect(customOnlyConstraints.selectedIds).toEqual([])
    expect(customOnlyConstraints.otherSelected).toBe(true)
    expect(customOnlyConstraints.otherText).toBe('Offline access')
  })

  it('surfaces explicit conflicts between the idea and a later confirmed answer', () => {
    const ideaText =
      'A finance app that supports recurring transactions for individual accounts only.'
    const defaultQuestions = buildContextualDefaultQuestions({ ideaText, answers: {} })
    const adaptiveQuestions = classifyIdea(ideaText).questions
    const questions = [...defaultQuestions, ...adaptiveQuestions]
    const conflicts = detectDiscoveryConflicts({
      ideaText,
      questions,
      answers: {
        BL06: answer('BL06', { selectedIds: ['finance-no-recurring-transactions'] }),
        'FIN-PRIVACY': answer('FIN-PRIVACY', { selectedIds: ['shared-workspace'] }),
      },
    })

    expect(conflicts.map((conflict) => conflict.id)).toEqual([
      'recurring-transactions-updated',
      'individual-records-updated-to-shared',
    ])
    expect(
      detectDiscoveryConflicts({
        ideaText: 'A finance app with no recurring transactions.',
        questions,
        answers: {
          BL06: answer('BL06', { selectedIds: ['finance-no-recurring-transactions'] }),
        },
      }),
    ).toEqual([])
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
    expect(migrated.answers.BL04?.otherSelected).toBe(true)
    expect(migrated.answers.BL04?.otherText).toBe('Record income and recurring expenses')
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
    expect(migrated.answers.BL01?.otherSelected).toBe(true)
    expect(migrated.answers.BL01?.otherText).toBe('Families, Freelancers')
    expect(migrated.answers.BL03?.otherText).toBe('Personal expense tracking')
    expect(migrated.answers.BL04?.otherSelected).toBe(true)
    expect(migrated.answers.BL04?.otherText).toBe(
      'Categorize transactions\nExport transaction records',
    )
    expect(migrated.answers.BL05?.selectedIds).toEqual(['ease-of-use', 'privacy'])
    expect(migrated.answers.BL06?.otherText).toContain(
      'Each user manages their own private records',
    )
    expect(migrated.answers.BL06?.otherText).toContain('Monthly statement export')
    expect(migrated.answers.DQ01?.selectedIds).toEqual(['personal-expense-tracking'])
    expect(migrated.answers.DQ06?.freeText).toBe('Monthly statement export')
  })

  it('requires a capability answer and confirms Project basics with adaptive details', () => {
    const capabilityQuestion = buildContextualDefaultQuestions({
      ideaText: 'An e-commerce marketplace',
      answers: {},
    })[3]!
    expect(isAnswerProvided(capabilityQuestion, answer('BL04'))).toBe(false)
    expect(
      isAnswerProvided(
        capabilityQuestion,
        answer('BL04', { otherSelected: true, otherText: 'Export reports' }),
      ),
    ).toBe(true)
    const incompleteOther = reconcileDiscoveryAnswers({
      previousQuestions: [capabilityQuestion],
      previousAnswers: {
        BL04: answer('BL04', {
          selectedIds: [capabilityQuestion.options[0]!.id],
          otherSelected: true,
        }),
      },
      nextQuestions: [capabilityQuestion],
    }).answers.BL04!
    expect(incompleteOther.otherSelected).toBe(true)
    expect(canAdvanceQuestion(capabilityQuestion, incompleteOther)).toBe(false)

    const adaptiveQuestions = classifyIdea('An e-commerce marketplace').questions
    const defaultQuestions = buildContextualDefaultQuestions({
      ideaText: 'An e-commerce marketplace',
      answers: {},
    })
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
        BL01: answer('BL01', {
          otherSelected: true,
          otherText: 'Independent makers need a sales channel.',
        }),
        ...Object.fromEntries(
          defaultQuestions.slice(1).map((question) => [
            question.id,
            answer(question.id, {
              selectedIds:
                question.id === 'BL06'
                  ? ['no-additional-requirements']
                  : question.options[0]
                    ? [question.options[0].id]
                    : [],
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
      defaultQuestions,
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

  it('never marks a required adaptive question as declinable and repairs legacy drafts', () => {
    const adaptive = buildAdaptiveQuestionFixtures({
      ideaText: 'A personal finance app for daily expenses and monthly budgets.',
      answers: {},
    })
    expect(adaptive.length).toBeGreaterThan(0)
    expect(adaptive.some((question) => question.required && question.allowNothingElse)).toBe(false)

    const requiredFixture = adaptive.find((question) => question.required)
    if (!requiredFixture) {
      throw new Error('Expected at least one required adaptive fixture question')
    }
    // Legacy drafts were persisted before the flag derivation was corrected.
    const legacyQuestion = { ...requiredFixture, allowNothingElse: true }
    const legacyDraft = DiscoveryDraftSchema.parse({
      ideaText: 'A personal finance app',
      categoryKey: 'finance-fintrack',
      inferredName: 'Fintrack',
      analysisSummary: 'Finance planning',
      currentQuestionIndex: 0,
      viewMode: 'questions',
      questions: [legacyQuestion],
      answers: { [legacyQuestion.id]: answer(legacyQuestion.id, { freeText: 'Retained' }) },
      updatedAt: NOW,
    })

    const repaired = normalizeDiscoveryDraft(legacyDraft)
    expect(repaired.questions).toHaveLength(1)
    expect(repaired.questions[0]).toMatchObject({
      id: legacyQuestion.id,
      prompt: legacyQuestion.prompt,
      required: true,
      allowNothingElse: false,
    })
    expect(repaired.answers[legacyQuestion.id]?.freeText).toBe('Retained')
  })
})
