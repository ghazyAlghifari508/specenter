import {
  buildContextualDefaultQuestions,
  detectDiscoveryConflicts,
} from '@/features/discovery/content/discovery-fixtures'
import {
  buildConfirmedDiscoveryContext,
  canAdvanceQuestion,
  type ConfirmedDiscoveryContext,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'
import { buildDiscoverySequence } from './discovery-sequence'

export type DiscoveryDraftValidationCode =
  | 'duplicate-question'
  | 'duplicate-option'
  | 'invalid-answer-reference'
  | 'invalid-option-reference'
  | 'invalid-single-choice'
  | 'missing-required-answers'
  | 'unresolved-conflicts'

export type DiscoveryDraftValidationResult =
  | { ok: true; sequence: DiscoveryQuestion[] }
  | { ok: false; code: DiscoveryDraftValidationCode }

export type DiscoveryCompletionValidationResult =
  | { ok: true; sequence: DiscoveryQuestion[] }
  | { ok: false; code: DiscoveryDraftValidationCode }

export function getDiscoverySequenceForDraft(
  draft: DiscoveryDraft,
  platform?: ProjectPlatform,
): DiscoveryQuestion[] {
  const baselineQuestions = buildContextualDefaultQuestions({
    ideaText: draft.ideaText,
    answers: draft.answers,
    ...(platform ? { platform } : {}),
  })
  return buildDiscoverySequence({
    baselineQuestions,
    adaptiveQuestions: draft.questions,
  })
}

/**
 * Validates the persisted Discovery draft structure against the live sequence.
 * Historical answer keys retained by legacy normalization are tolerated; every
 * answer that matches a live question must reference real options and satisfy
 * single-choice cardinality.
 */
export function validateDiscoveryDraftContent(
  draft: DiscoveryDraft,
  platform?: ProjectPlatform,
): DiscoveryDraftValidationResult {
  const baselineQuestions = buildContextualDefaultQuestions({
    ideaText: draft.ideaText,
    answers: draft.answers,
    ...(platform ? { platform } : {}),
  })
  const baselineIds = new Set(baselineQuestions.map((question) => question.id))
  const adaptiveIds = new Set<string>()

  for (const question of draft.questions) {
    if (baselineIds.has(question.id) || adaptiveIds.has(question.id)) {
      return { ok: false, code: 'duplicate-question' }
    }
    adaptiveIds.add(question.id)
    const optionIds = new Set<string>()
    for (const option of question.options) {
      if (optionIds.has(option.id)) {
        return { ok: false, code: 'duplicate-option' }
      }
      optionIds.add(option.id)
    }
  }

  const sequence = buildDiscoverySequence({
    baselineQuestions,
    adaptiveQuestions: draft.questions,
  })
  const questionById = new Map(sequence.map((question) => [question.id, question]))

  for (const [questionId, answer] of Object.entries(draft.answers)) {
    if (answer.questionId !== questionId) {
      return { ok: false, code: 'invalid-answer-reference' }
    }
    const question = questionById.get(questionId)
    if (!question) {
      // Legacy answers can outlive an adaptive sequence revision; they are
      // preserved but never contribute to the current confirmed context.
      continue
    }
    const allowedOptionIds = new Set(question.options.map((option) => option.id))
    if (answer.selectedIds.some((optionId) => !allowedOptionIds.has(optionId))) {
      return { ok: false, code: 'invalid-option-reference' }
    }
    if (question.type === 'single-choice' && answer.selectedIds.length > 1) {
      return { ok: false, code: 'invalid-single-choice' }
    }
  }

  return { ok: true, sequence }
}

/**
 * Applies the existing Discovery review completion rules: every required
 * question must be answerable/answered and every detected idea/answer conflict
 * must be resolved. No extra product requirement is introduced.
 */
export function validateDiscoveryForCompletion(
  draft: DiscoveryDraft,
  platform?: ProjectPlatform,
): DiscoveryCompletionValidationResult {
  const base = validateDiscoveryDraftContent(draft, platform)
  if (!base.ok) {
    return base
  }
  const { sequence } = base
  const hasMissingRequired = sequence.some(
    (question) => question.required && !canAdvanceQuestion(question, draft.answers[question.id]),
  )
  if (hasMissingRequired) {
    return { ok: false, code: 'missing-required-answers' }
  }
  const resolved = new Set(draft.resolvedConflictIds ?? [])
  const unresolved = detectDiscoveryConflicts({
    ideaText: draft.ideaText,
    questions: sequence,
    answers: draft.answers,
  }).filter((conflict) => !resolved.has(conflict.id))
  if (unresolved.length > 0) {
    return { ok: false, code: 'unresolved-conflicts' }
  }
  return { ok: true, sequence }
}

/** Builds the canonical confirmed context from the validated draft and project. */
export function buildCanonicalConfirmedDiscovery(options: {
  projectId: string
  projectName: string
  draft: DiscoveryDraft
  platform?: ProjectPlatform
  nowIso: string
}): ConfirmedDiscoveryContext {
  const defaultQuestions = buildContextualDefaultQuestions({
    ideaText: options.draft.ideaText,
    answers: options.draft.answers,
    ...(options.platform ? { platform: options.platform } : {}),
  })
  return buildConfirmedDiscoveryContext({
    projectId: options.projectId,
    projectName: options.projectName,
    draft: options.draft,
    defaultQuestions,
    confirmedAt: options.nowIso,
  })
}
