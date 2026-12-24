import { stableJson } from '@/lib/stable-json'
import {
  createEmptyAnswer,
  type DiscoveryAnswer,
  type DiscoveryDraft,
  type DiscoveryPhase,
  type DiscoveryQuestion,
} from '@/schemas/discovery'

/**
 * R01: Discovery runs two explicit phases. Version 3 indexes the question
 * within `phase`; the six basic questions are always available locally and the
 * follow-up batch is generated once from the completed basic answers.
 */
export const DISCOVERY_SEQUENCE_VERSION = 3 as const

export const DISCOVERY_PHASE_LABELS = {
  basic: 'Basic questions',
  'follow-up': 'Follow-up questions',
} satisfies Record<DiscoveryPhase, string>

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

export function getPhaseQuestions(options: {
  phase: DiscoveryPhase
  baselineQuestions: readonly DiscoveryQuestion[]
  followUpQuestions: readonly DiscoveryQuestion[]
}): DiscoveryQuestion[] {
  return options.phase === 'basic' ? [...options.baselineQuestions] : [...options.followUpQuestions]
}

export function getSequenceSection(
  phase: DiscoveryPhase,
): NonNullable<DiscoveryDraft['currentSection']> {
  return phase === 'basic' ? 'basics' : 'details'
}

export function findQuestionIndex(
  sequence: readonly DiscoveryQuestion[],
  questionId: string,
): number {
  return sequence.findIndex((question) => question.id === questionId)
}

export interface PersistedDiscoveryPosition {
  phase: DiscoveryPhase
  questionIndex: number
  viewMode: DiscoveryDraft['viewMode']
}

/**
 * Resolves the persisted phase/index. Version 3 stores a phase-relative index.
 * Version 2 and older drafts indexed the former unified sequence (or a section
 * relative position) and are mapped by stable identity/section.
 */
export function resolvePersistedDiscoveryPosition(options: {
  draft: DiscoveryDraft
  baselineQuestions: readonly DiscoveryQuestion[]
  followUpQuestions: readonly DiscoveryQuestion[]
}): PersistedDiscoveryPosition {
  const { draft, baselineQuestions, followUpQuestions } = options
  if (draft.sequenceVersion === DISCOVERY_SEQUENCE_VERSION && draft.phase) {
    const total = draft.phase === 'basic' ? baselineQuestions.length : followUpQuestions.length
    return {
      phase: draft.phase,
      questionIndex: clampQuestionIndex(draft.currentQuestionIndex, total),
      viewMode: draft.viewMode,
    }
  }

  if (draft.sequenceVersion === 2) {
    if (draft.currentQuestionIndex < baselineQuestions.length) {
      return {
        phase: 'basic',
        questionIndex: clampQuestionIndex(draft.currentQuestionIndex, baselineQuestions.length),
        viewMode: draft.viewMode,
      }
    }
    return {
      phase: 'follow-up',
      questionIndex: clampQuestionIndex(
        draft.currentQuestionIndex - baselineQuestions.length,
        followUpQuestions.length,
      ),
      viewMode: followUpQuestions.length > 0 ? draft.viewMode : 'review',
    }
  }

  // Pre-versioned drafts indexed either the basics or the former adaptive list.
  if (draft.currentSection === 'details') {
    return {
      phase: 'follow-up',
      questionIndex: clampQuestionIndex(draft.currentQuestionIndex, followUpQuestions.length),
      viewMode: followUpQuestions.length > 0 ? draft.viewMode : 'review',
    }
  }
  return {
    phase: 'basic',
    questionIndex: clampQuestionIndex(draft.currentQuestionIndex, baselineQuestions.length),
    viewMode: draft.viewMode,
  }
}

/** Baseline answers used by generation, with every id defined. */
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

/**
 * Deterministic fingerprint of the meaningful inputs of one follow-up batch.
 * Equivalent autosaves and navigation produce the same value; a real change to
 * the idea, basic question definitions or basic answers produces a new value.
 */
export function computeFollowUpSourceFingerprint(options: {
  ideaText: string
  baselineQuestions: readonly DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
}): string {
  const payload = stableJson({
    ideaText: options.ideaText.trim(),
    questions: options.baselineQuestions.map((question) => ({
      id: question.id,
      type: question.type,
      prompt: question.prompt,
      options: question.options.map((option) => option.id),
      required: question.required,
    })),
    answers: resolveBaselineAnswers(options.baselineQuestions, options.answers),
  })
  let hash = 2166136261
  for (let index = 0; index < payload.length; index += 1) {
    hash ^= payload.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `fu_${(hash >>> 0).toString(36)}`
}
