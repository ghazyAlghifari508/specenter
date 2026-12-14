import {
  canAdvanceQuestion,
  createEmptyAnswer,
  formatDiscoveryAnswerForReview,
  isAnswerProvided,
  resolveAnswerLabels,
  type ConfirmedDiscoveryContext,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'

/**
 * R39.4: derived Project Brief presentation model.
 *
 * The brief is a read-only projection of the canonical Discovery answers
 * (questions + answers). Nothing here is persisted and no answer is
 * re-interpreted: values come from `resolveAnswerLabels()` /
 * `formatDiscoveryAnswerForReview()` exactly as the review already showed
 * them, grouped into the brief's document sections.
 */
export type ProjectBriefDecisionState =
  | 'answered'
  | 'uncertain'
  | 'missing-required'
  | 'optional-declined'
  | 'not-provided'
  | 'recommended-unconfirmed'

export interface ProjectBriefDecision {
  sourceQuestionId: string
  code: string
  /** Concise brief label (baseline) or the source prompt (adaptive). */
  label: string
  prompt: string
  sectionTitle: string
  /** Structured answer values; never derived by splitting a formatted string. */
  values: string[]
  /** Existing review formatting for the same answer (single-string form). */
  displayValue: string
  state: ProjectBriefDecisionState
  required: boolean
  /** The question was reset by answer reconciliation since the last edit. */
  changed: boolean
}

export interface ProjectBriefDecisionGroup {
  id: string
  /** Adaptive subgroup heading; omitted for the neutral Product decisions group. */
  title?: string
  decisions: ProjectBriefDecision[]
}

export type ProjectBriefSectionId =
  | 'product-direction'
  | 'first-release'
  | 'product-decisions'
  | 'constraints'
  | 'open-decisions'

export interface ProjectBriefSection {
  id: ProjectBriefSectionId
  title: string
  groups: ProjectBriefDecisionGroup[]
  decisions: ProjectBriefDecision[]
}

export type ProjectBriefSourceKind = 'editable-draft' | 'confirmed' | 'draft-fallback'

export interface ProjectBriefModel {
  projectName: string
  /** Analysis-derived overview text, or null when there is nothing distinct to show. */
  overview: string | null
  /** Always 'analysis-summary' when `overview` is set: never user-confirmed copy. */
  overviewSource: 'analysis-summary' | null
  ideaText: string
  sourceKind: ProjectBriefSourceKind
  sections: ProjectBriefSection[]
  openDecisions: ProjectBriefDecision[]
}

const BASELINE_DIRECTION_LABELS: Record<string, string> = {
  BL01: 'Target users & problem',
  BL02: 'Current approach',
  BL03: 'Primary outcome',
}

const BASELINE_FIRST_RELEASE_LABELS: Record<string, string> = {
  BL04: 'Essential capabilities',
  BL05: 'Product priorities',
}

const BASELINE_CONSTRAINT_ID = 'BL06'
const NO_ADDITIONAL_REQUIREMENTS_LABEL = 'No additional requirements'

/** Section titles that carry no grouping meaning beyond the brief itself. */
const NEUTRAL_SECTION_TITLES: Record<string, true> = {
  '': true,
  'project basics': true,
  'project details': true,
  'product decisions': true,
  discovery: true,
}

function isTextQuestion(question: DiscoveryQuestion): boolean {
  return (
    question.type === 'free-text' || question.type === 'short-text' || question.type === 'long-text'
  )
}

/**
 * Structured display values for an answer. Choice answers reuse the existing
 * label resolution (selected options, custom items, Other text — including
 * the BL04 newline convention); text answers use their free text. A formatted
 * display string is never split to invent individual values.
 */
export function resolveBriefDecisionValues(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
): string[] {
  if (!answer || answer.uncertain) {
    return []
  }

  if (isTextQuestion(question)) {
    const trimmed = answer.freeText.trim()
    return trimmed.length > 0 ? [trimmed] : []
  }

  const labels = resolveAnswerLabels(question, answer)
  if (labels.length > 0) {
    return labels
  }

  // Legacy drafts could keep an answer only in freeText even on a choice
  // question; surface it rather than claiming the question is unanswered.
  const trimmed = answer.freeText.trim()
  return trimmed.length > 0 ? [trimmed] : []
}

function deriveDecisionState(
  question: DiscoveryQuestion,
  answer: DiscoveryAnswer | undefined,
  values: string[],
): ProjectBriefDecisionState {
  if (answer?.uncertain) {
    return 'uncertain'
  }
  if (question.required && !canAdvanceQuestion(question, answer)) {
    return 'missing-required'
  }
  if (answer?.optionalDeclined) {
    return 'optional-declined'
  }
  if (
    answer?.provenance === 'recommended' &&
    answer.recommendationConfirmed !== true &&
    isAnswerProvided(question, answer)
  ) {
    return 'recommended-unconfirmed'
  }
  if (values.length > 0) {
    return 'answered'
  }
  return 'not-provided'
}

function toDecision(options: {
  question: DiscoveryQuestion
  answer: DiscoveryAnswer | undefined
  label: string
  changedIds: ReadonlySet<string>
  /** Confirmed items without a matched question keep their persisted display value. */
  fallbackDisplayValue?: string
}): ProjectBriefDecision {
  const { question, answer, label, changedIds, fallbackDisplayValue } = options
  const values =
    fallbackDisplayValue !== undefined
      ? answer?.uncertain || fallbackDisplayValue.trim().length === 0
        ? []
        : [fallbackDisplayValue]
      : resolveBriefDecisionValues(question, answer)
  const state =
    fallbackDisplayValue !== undefined
      ? answer?.uncertain
        ? 'uncertain'
        : answer?.optionalDeclined
          ? 'optional-declined'
          : values.length > 0
            ? 'answered'
            : 'not-provided'
      : deriveDecisionState(question, answer, values)

  return {
    sourceQuestionId: question.id,
    code: question.code,
    label,
    prompt: question.prompt,
    sectionTitle: question.sectionTitle,
    values,
    displayValue: fallbackDisplayValue ?? formatDiscoveryAnswerForReview(question, answer),
    state,
    required: question.required,
    changed: changedIds.has(question.id),
  }
}

/**
 * Whether a BL06 value explicitly excludes something. Only negation-led
 * wording that the user actually selected/wrote counts; merely not selecting
 * a capability (BL04) never does (R39.4 §12).
 */
export function isExplicitExclusionValue(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.toLowerCase() === NO_ADDITIONAL_REQUIREMENTS_LABEL.toLowerCase()) {
    return false
  }
  return (
    /^no\s+\S/i.test(trimmed) ||
    /^do\s+not\b/i.test(trimmed) ||
    /^never\s+/i.test(trimmed) ||
    /^not\s+(?:include|integrate|support|offer|provide|add)\b/i.test(trimmed) ||
    /\bdo\s+not\s+(?:integrate|include|support|offer|provide|add)\b/i.test(trimmed)
  )
}

function constraintDecisions(decision: ProjectBriefDecision | undefined): ProjectBriefDecision[] {
  if (!decision) {
    return []
  }

  const meaningful = decision.values.filter(
    (value) => value.trim().toLowerCase() !== NO_ADDITIONAL_REQUIREMENTS_LABEL.toLowerCase(),
  )
  if (meaningful.length === 0) {
    // An explicitly declined optional constraints answer stays visible as its
    // own state; only the "No additional requirements" selection is omitted.
    return decision.state === 'optional-declined'
      ? [{ ...decision, label: 'Additional requirements' }]
      : []
  }

  const excluded = meaningful.filter(isExplicitExclusionValue)
  const additional = meaningful.filter((value) => !isExplicitExclusionValue(value))
  const decisions: ProjectBriefDecision[] = []

  if (additional.length > 0) {
    decisions.push({ ...decision, label: 'Additional requirements', values: additional })
  }
  if (excluded.length > 0) {
    decisions.push({ ...decision, label: 'Explicitly excluded', values: excluded })
  }
  return decisions
}

function section(
  id: ProjectBriefSectionId,
  title: string,
  groups: ProjectBriefDecisionGroup[],
): ProjectBriefSection {
  return { id, title, groups, decisions: groups.flatMap((group) => group.decisions) }
}

function groupAdaptiveDecisions(decisions: ProjectBriefDecision[]): ProjectBriefDecisionGroup[] {
  const groups: ProjectBriefDecisionGroup[] = []
  const groupByKey = new Map<string, ProjectBriefDecisionGroup>()

  for (const decision of decisions) {
    const title = decision.sectionTitle.trim()
    const isNeutral = NEUTRAL_SECTION_TITLES[title.toLowerCase()] === true
    const key = isNeutral ? 'neutral' : `section:${title.toLowerCase()}`
    let group = groupByKey.get(key)
    if (!group) {
      group = isNeutral
        ? { id: 'product-decisions', decisions: [] }
        : { id: `product-decisions:${title}`, title, decisions: [] }
      groupByKey.set(key, group)
      groups.push(group)
    }
    group.decisions.push(decision)
  }
  return groups
}

function isOpenDecision(decision: ProjectBriefDecision): boolean {
  return (
    decision.state === 'uncertain' ||
    decision.state === 'missing-required' ||
    decision.state === 'recommended-unconfirmed'
  )
}

function assembleSections(decisionsByQuestionId: Map<string, ProjectBriefDecision>): {
  sections: ProjectBriefSection[]
  openDecisions: ProjectBriefDecision[]
  orderedDecisions: ProjectBriefDecision[]
} {
  const orderedDecisions = [...decisionsByQuestionId.values()]
  const sections: ProjectBriefSection[] = []

  const directionDecisions = Object.keys(BASELINE_DIRECTION_LABELS)
    .map((id) => decisionsByQuestionId.get(id))
    .filter((decision): decision is ProjectBriefDecision => Boolean(decision))
  if (directionDecisions.length > 0) {
    sections.push(
      section('product-direction', 'Product direction', [
        { id: 'product-direction', decisions: directionDecisions },
      ]),
    )
  }

  const firstReleaseDecisions = Object.keys(BASELINE_FIRST_RELEASE_LABELS)
    .map((id) => decisionsByQuestionId.get(id))
    .filter((decision): decision is ProjectBriefDecision => Boolean(decision))
  if (firstReleaseDecisions.length > 0) {
    sections.push(
      section('first-release', 'First release', [
        { id: 'first-release', decisions: firstReleaseDecisions },
      ]),
    )
  }

  const adaptiveDecisions = orderedDecisions.filter(
    (decision) =>
      !(decision.sourceQuestionId in BASELINE_DIRECTION_LABELS) &&
      !(decision.sourceQuestionId in BASELINE_FIRST_RELEASE_LABELS) &&
      decision.sourceQuestionId !== BASELINE_CONSTRAINT_ID,
  )
  if (adaptiveDecisions.length > 0) {
    sections.push(
      section('product-decisions', 'Product decisions', groupAdaptiveDecisions(adaptiveDecisions)),
    )
  }

  const constraintGroup = constraintDecisions(decisionsByQuestionId.get(BASELINE_CONSTRAINT_ID))
  if (constraintGroup.length > 0) {
    sections.push(
      section('constraints', 'Constraints & boundaries', [
        { id: 'constraints', decisions: constraintGroup },
      ]),
    )
  }

  const openDecisions = orderedDecisions.filter(isOpenDecision)
  if (openDecisions.length > 0) {
    sections.push(
      section('open-decisions', 'Open decisions', [
        { id: 'open-decisions', decisions: openDecisions },
      ]),
    )
  }

  return { sections, openDecisions, orderedDecisions }
}

function resolveOverview(analysisSummary: string | undefined, ideaText: string): string | null {
  const overview = analysisSummary?.trim() ?? ''
  if (overview.length === 0 || overview === ideaText.trim()) {
    return null
  }
  return overview
}

/**
 * Builds the brief from the live editable Discovery draft: the unified
 * question sequence plus the latest answers.
 */
export function buildProjectBriefFromDraft(options: {
  questions: readonly DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
  projectName: string
  ideaText: string
  analysisSummary?: string
  reconciledChangedIds?: readonly string[]
}): ProjectBriefModel {
  const changedIds = new Set(options.reconciledChangedIds ?? [])
  const decisionsByQuestionId = new Map<string, ProjectBriefDecision>()

  for (const question of options.questions) {
    const answer = options.answers[question.id] ?? createEmptyAnswer(question.id)
    const label =
      BASELINE_DIRECTION_LABELS[question.id] ??
      BASELINE_FIRST_RELEASE_LABELS[question.id] ??
      question.prompt
    decisionsByQuestionId.set(question.id, toDecision({ question, answer, label, changedIds }))
  }

  const { sections, openDecisions } = assembleSections(decisionsByQuestionId)
  const overview = resolveOverview(options.analysisSummary, options.ideaText)

  return {
    projectName: options.projectName,
    overview,
    overviewSource: overview ? 'analysis-summary' : null,
    ideaText: options.ideaText,
    sourceKind: 'editable-draft',
    sections,
    openDecisions,
  }
}

/**
 * Resolves the questions shown in reference "All answers" mode: the persisted
 * confirmed items, matched back to the live sequence by stable question id
 * where available so their option labels stay resolvable. Confirmed items
 * from an older sequence keep a stub question built from the item itself.
 */
export function resolveConfirmedBriefQuestions(
  confirmed: ConfirmedDiscoveryContext,
  questions: readonly DiscoveryQuestion[],
): DiscoveryQuestion[] {
  const questionById = new Map(questions.map((question) => [question.id, question]))
  return confirmed.items.map((item) => {
    const matched = questionById.get(item.questionId)
    if (matched) {
      return matched
    }
    return {
      id: item.questionId,
      code: item.code,
      sectionTitle: item.sectionTitle,
      prompt: item.prompt,
      helperText: '',
      type: 'free-text',
      presentation: 'rows',
      required: false,
      allowOther: false,
      allowAddFeature: false,
      allowNotSureYet: false,
      allowNothingElse: false,
      options: [],
    }
  })
}

/**
 * Builds the read-only reference brief purely from the persisted confirmed
 * Discovery context. Newer unconfirmed draft answers never leak in: only
 * confirmed items become decisions, using their original display values
 * whenever the live sequence cannot resolve structured labels for them.
 */
export function buildProjectBriefFromConfirmed(options: {
  confirmed: ConfirmedDiscoveryContext
  questions: readonly DiscoveryQuestion[]
  reconciledChangedIds?: readonly string[]
}): ProjectBriefModel {
  const { confirmed } = options
  const changedIds = new Set(options.reconciledChangedIds ?? [])
  const questionById = new Map(options.questions.map((question) => [question.id, question]))
  const decisionsByQuestionId = new Map<string, ProjectBriefDecision>()

  for (const item of confirmed.items) {
    const matched = questionById.get(item.questionId)
    const question: DiscoveryQuestion = matched ?? {
      id: item.questionId,
      code: item.code,
      sectionTitle: item.sectionTitle,
      prompt: item.prompt,
      helperText: '',
      type: 'free-text',
      presentation: 'rows',
      required: false,
      allowOther: false,
      allowAddFeature: false,
      allowNotSureYet: false,
      allowNothingElse: false,
      options: [],
    }
    const label =
      BASELINE_DIRECTION_LABELS[item.questionId] ??
      BASELINE_FIRST_RELEASE_LABELS[item.questionId] ??
      item.prompt
    decisionsByQuestionId.set(
      item.questionId,
      toDecision({
        question,
        answer: item.rawAnswer,
        label,
        changedIds,
        // Without a matched question there are no option labels to resolve;
        // keep the persisted display value verbatim instead of guessing.
        fallbackDisplayValue: matched ? undefined : item.displayValue,
      }),
    )
  }

  const { sections, openDecisions } = assembleSections(decisionsByQuestionId)
  const overview = resolveOverview(confirmed.analysisSummary, confirmed.ideaText)

  return {
    projectName: confirmed.projectName,
    overview,
    overviewSource: overview ? 'analysis-summary' : null,
    ideaText: confirmed.ideaText,
    sourceKind: 'confirmed',
    sections,
    openDecisions,
  }
}
