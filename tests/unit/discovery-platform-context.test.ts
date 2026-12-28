import { describe, expect, it } from 'vitest'
import { buildContextualDefaultQuestions } from '@/features/discovery/content/discovery-fixtures'
import { normalizeDiscoveryDraft } from '@/features/discovery/domain/discovery-draft'
import {
  buildCanonicalConfirmedDiscovery,
  validateDiscoveryDraftContent,
} from '@/features/discovery/domain/discovery-validation'
import { createEmptyAnswer, type DiscoveryDraft } from '@/schemas/discovery'

const IDEA_TEXT = 'A personal finance app for university students to track expenses and budgets.'
const NOW = '2026-12-29T00:00:00.000Z'

function makeDraft(answers: DiscoveryDraft['answers'] = {}): DiscoveryDraft {
  return {
    ideaText: IDEA_TEXT,
    categoryKey: 'finance-fintrack',
    inferredName: 'Fintrack',
    analysisSummary: 'Personal finance planning.',
    currentQuestionIndex: 4,
    currentSection: 'basics',
    sequenceVersion: 3,
    phase: 'basic',
    viewMode: 'questions',
    questions: [],
    answers,
    updatedAt: NOW,
  }
}

describe('platform-aware basic Discovery questions', () => {
  it('adapts only platform-sensitive basic question options while keeping shared prompts and ids stable', () => {
    const webQuestions = buildContextualDefaultQuestions({
      ideaText: IDEA_TEXT,
      answers: {},
      platform: 'web',
    })
    const mobileQuestions = buildContextualDefaultQuestions({
      ideaText: IDEA_TEXT,
      answers: {},
      platform: 'mobile',
    })
    const legacyQuestions = buildContextualDefaultQuestions({
      ideaText: IDEA_TEXT,
      answers: {},
    })

    expect(webQuestions.map((question) => question.id)).toEqual([
      'BL01',
      'BL02',
      'BL03',
      'BL04',
      'BL05',
      'BL06',
    ])
    expect(mobileQuestions.map((question) => question.id)).toEqual(
      webQuestions.map((question) => question.id),
    )
    expect(webQuestions.map((question) => question.prompt)).toEqual(
      mobileQuestions.map((question) => question.prompt),
    )

    const webCapabilities = webQuestions.find((question) => question.id === 'BL04')!.options
    const mobileCapabilities = mobileQuestions.find((question) => question.id === 'BL04')!.options
    expect(webCapabilities.map((option) => option.id)).toContain(
      'platform-web-responsive-accessibility',
    )
    expect(webCapabilities.map((option) => option.id)).not.toContain(
      'platform-mobile-offline-device',
    )
    expect(mobileCapabilities.map((option) => option.id)).toContain(
      'platform-mobile-offline-device',
    )
    expect(mobileCapabilities.map((option) => option.id)).not.toContain(
      'platform-web-responsive-accessibility',
    )

    const webPriority = webQuestions
      .find((question) => question.id === 'BL05')!
      .options.find((option) => option.id === 'mobile-experience')
    const mobilePriority = mobileQuestions
      .find((question) => question.id === 'BL05')!
      .options.find((option) => option.id === 'mobile-experience')
    expect(webPriority?.label).toBe('Responsive web experience')
    expect(mobilePriority?.label).toBe('Mobile experience')
    expect(legacyQuestions.find((question) => question.id === 'BL05')?.options).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'mobile-experience', label: 'Mobile experience' }),
      ]),
    )

    expect(webQuestions.find((question) => question.id === 'BL06')?.placeholder).toContain(
      'browser support',
    )
    expect(mobileQuestions.find((question) => question.id === 'BL06')?.placeholder).toContain(
      'offline needs',
    )
  })

  it('validates and preserves legacy and platform-specific answers through draft restoration and completion', () => {
    const draft = makeDraft({
      BL04: {
        ...createEmptyAnswer('BL04'),
        selectedIds: ['platform-web-responsive-accessibility'],
      },
      BL05: {
        ...createEmptyAnswer('BL05'),
        selectedIds: ['mobile-experience'],
      },
    })

    expect(validateDiscoveryDraftContent(draft, 'web')).toMatchObject({ ok: true })
    expect(validateDiscoveryDraftContent(draft, 'mobile')).toEqual({
      ok: false,
      code: 'invalid-option-reference',
    })
    expect(normalizeDiscoveryDraft(draft, 'web').answers.BL04?.selectedIds).toEqual([
      'platform-web-responsive-accessibility',
    ])

    const confirmed = buildCanonicalConfirmedDiscovery({
      projectId: 'proj_platform_discovery',
      projectName: 'Fintrack',
      draft,
      platform: 'web',
      nowIso: NOW,
    })
    expect(confirmed.items.find((item) => item.questionId === 'BL04')?.displayValue).toBe(
      'Responsive and accessible browser experience',
    )
    expect(confirmed.items.find((item) => item.questionId === 'BL05')?.displayValue).toBe(
      'Responsive web experience',
    )
  })
})
