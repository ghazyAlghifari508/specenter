import { describe, expect, it } from 'vitest'
import type { DiscoveryQuestion } from '@/schemas/discovery'
import {
  validateFollowUpRecommendationBatch,
  validateRecommendationBatch,
} from '@/server/ai/discovery-operations'
import {
  validateGeneratedQuestion,
  validateQuestionList,
  validateRecommendedAnswer,
  type RecommendationAnswerModel,
} from '@/server/ai/discovery-schemas'

function answerFields(
  overrides: Partial<RecommendationAnswerModel> = {},
): RecommendationAnswerModel {
  return {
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

function question(
  id: string,
  type: DiscoveryQuestion['type'],
  overrides: Partial<DiscoveryQuestion> = {},
): DiscoveryQuestion {
  return {
    id,
    code: id,
    sectionTitle: 'Scope',
    prompt: `What should ${id} decide?`,
    helperText: '',
    type,
    presentation: 'rows',
    required: true,
    allowOther: false,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    options: [],
    ...overrides,
  }
}

const singleChoice = question('AQ-single', 'single-choice', {
  options: [{ id: 'web', label: 'Web application' }],
})
const multipleChoice = question('AQ-multiple', 'multiple-choice', {
  options: [
    { id: 'auth', label: 'Authentication' },
    { id: 'billing', label: 'Billing' },
  ],
  allowAddFeature: true,
})
const freeText = question('AQ-free', 'free-text')
const shortText = question('AQ-short', 'short-text')
const longText = question('AQ-long', 'long-text')
const editableList = question('AQ-list', 'editable-list')

const validAnswers: Array<[DiscoveryQuestion, RecommendationAnswerModel]> = [
  [singleChoice, answerFields({ selectedIds: ['web'] })],
  [multipleChoice, answerFields({ selectedIds: ['auth'], customItems: ['Usage export'] })],
  [freeText, answerFields({ freeText: 'Track household spending.' })],
  [shortText, answerFields({ freeText: 'Independent consultants' })],
  [longText, answerFields({ freeText: 'Users can review expenses before submitting them.' })],
  [editableList, answerFields({ customItems: ['Expense entry', 'Budget review'] })],
]

describe('Discovery recommendation model contract', () => {
  it.each(validAnswers)('accepts and normalizes a valid %s recommendation', (target, candidate) => {
    const result = validateRecommendedAnswer(target, candidate)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value).toMatchObject({
        questionId: target.id,
        provenance: 'recommended',
        recommendationConfirmed: false,
      })
      expect(result.value.uncertain).toBe(false)
    }
  })

  it('rejects a model-supplied identity that conflicts with the target question', () => {
    const result = validateRecommendedAnswer(singleChoice, {
      ...answerFields(),
      selectedIds: ['web'],
      questionId: 'AQ-other',
    })

    expect(result.ok).toBe(false)
  })

  it('does not allow model output to claim manual provenance', () => {
    const result = validateRecommendedAnswer(singleChoice, {
      ...answerFields(),
      selectedIds: ['web'],
      questionId: singleChoice.id,
      provenance: 'manual',
    })

    expect(result.ok).toBe(false)
  })

  it('rejects nonexistent and duplicate option references', () => {
    const missing = validateRecommendedAnswer(singleChoice, {
      ...answerFields(),
      selectedIds: ['mobile'],
    })
    const duplicate = validateRecommendedAnswer(multipleChoice, {
      ...answerFields(),
      selectedIds: ['auth', 'auth'],
    })

    expect(missing.ok).toBe(false)
    expect(duplicate.ok).toBe(false)
  })

  it('rejects a declined answer unless the optional question permits nothing else', () => {
    const optional = question('AQ-optional', 'single-choice', {
      required: false,
      allowNothingElse: true,
      options: [{ id: 'web', label: 'Web application' }],
    })
    const declined = validateRecommendedAnswer(optional, {
      ...answerFields(),
      optionalDeclined: true,
    })
    const notPermitted = validateRecommendedAnswer(
      { ...optional, allowNothingElse: false },
      { ...answerFields(), optionalDeclined: true },
    )

    expect(declined.ok).toBe(true)
    expect(notPermitted.ok).toBe(false)
  })

  it('requires a complete recommendation for every requested batch question', () => {
    const output = {
      recommendations: [
        { questionId: singleChoice.id, answer: answerFields({ selectedIds: ['web'] }) },
      ],
      followUpQuestions: [],
    }

    const result = validateRecommendationBatch(
      output,
      [singleChoice, shortText],
      [singleChoice, shortText],
    )

    expect(result.ok).toBe(false)
  })

  it('requires follow-up recommendations to be complete and atomic', () => {
    const output = {
      recommendations: [
        { questionId: shortText.id, answer: answerFields({ freeText: 'Consultants' }) },
      ],
    }

    const result = validateFollowUpRecommendationBatch(output, [shortText, longText])

    expect(result.ok).toBe(false)
  })

  it('accepts a complete recommend-all batch and assigns canonical provenance', () => {
    const output = {
      recommendations: validAnswers.map(([target, candidate]) => ({
        questionId: target.id,
        answer: candidate,
      })),
      followUpQuestions: [],
    }

    const result = validateRecommendationBatch(
      output,
      validAnswers.map(([target]) => target),
      validAnswers.map(([target]) => target),
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.recommendations).toHaveLength(validAnswers.length)
      expect(
        result.value.recommendations.every(
          (recommendation) => recommendation.answer.provenance === 'recommended',
        ),
      ).toBe(true)
    }
  })

  it('rejects malformed generated questions and duplicate identifiers', () => {
    const invalid = question('BL99', 'single-choice', {
      options: [{ id: 'Web App', label: '' }],
    })
    const duplicate = validateQuestionList([singleChoice, singleChoice], { min: 2, max: 2 })

    expect(validateGeneratedQuestion(invalid)).not.toEqual([])
    expect(duplicate.ok).toBe(false)
  })
})
