import {
  createEmptyAnswer,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryQuestion,
} from '@/schemas/discovery'

/**
 * R38.39: Discovery runs one continuous question sequence. Baseline
 * (contextual) questions come first, then the project-specific adaptive
 * questions; the persisted draft still keeps them in separate arrays so
 * existing drafts and generation code stay compatible.
 */
export const DISCOVERY_SEQUENCE_VERSION = 2 as const

export const DISCOVERY_SEQUENCE_LABEL = 'Discovery'

export function buildDiscoverySequence(options: {
  baselineQuestions: readonly DiscoveryQuestion[]
  adaptiveQuestions: readonly DiscoveryQuestion[]
}): DiscoveryQuestion[] {
  const seen = new Set<string>()
  const sequence: DiscoveryQuestion[] = []
  for (const question of [...options.baselineQuestions, ...options.adaptiveQuestions]) {
    if (seen.has(question.id)) {
      continue
    }
    seen.add(question.id)
    sequence.push(question)
  }
  return sequence
}

export function clampQuestionIndex(index: number, total: number): number {
  if (total <= 0) {
    return 0
  }
  return Math.min(Math.max(0, Math.trunc(index)), total - 1)
}

export function getSequenceSection(
  index: number,
  baselineCount: number,
): DiscoveryDraft['currentSection'] {
  return index < baselineCount ? 'basics' : 'details'
}

export function findQuestionIndex(
  sequence: readonly DiscoveryQuestion[],
  questionId: string,
): number {
  return sequence.findIndex((question) => question.id === questionId)
}

/**
 * Reads the persisted index as a unified index when the draft was written by
 * R38.39, and otherwise maps the legacy section-relative position onto the
 * unified sequence by stable question identity.
 */
export function resolvePersistedQuestionIndex(options: {
  draft: DiscoveryDraft
  baselineQuestions: readonly DiscoveryQuestion[]
  adaptiveQuestions: readonly DiscoveryQuestion[]
}): number {
  const { draft, baselineQuestions, adaptiveQuestions } = options
  const sequence = buildDiscoverySequence({ baselineQuestions, adaptiveQuestions })
  if (sequence.length === 0) {
    return 0
  }
  if (draft.sequenceVersion === DISCOVERY_SEQUENCE_VERSION) {
    return clampQuestionIndex(draft.currentQuestionIndex, sequence.length)
  }

  const legacyQuestion =
    draft.currentSection === 'details'
      ? adaptiveQuestions[clampQuestionIndex(draft.currentQuestionIndex, adaptiveQuestions.length)]
      : baselineQuestions[clampQuestionIndex(draft.currentQuestionIndex, baselineQuestions.length)]
  const byId = legacyQuestion ? findQuestionIndex(sequence, legacyQuestion.id) : -1
  if (byId >= 0) {
    return byId
  }
  return clampQuestionIndex(baselineQuestions.length, sequence.length)
}

/** Baseline answers used by adaptive generation, with every id defined. */
export function resolveBaselineAnswers(
  baselineQuestions: readonly DiscoveryQuestion[],
  answers: Record<string, DiscoveryAnswer>,
): Record<string, DiscoveryAnswer> {
  return Object.fromEntries(
    baselineQuestions.map((question) => [
      question.id,
      answers[question.id] ?? createEmptyAnswer(question.id),
    ]),
  )
}
