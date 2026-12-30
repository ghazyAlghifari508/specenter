import { stripSectionNumber } from '@/features/prd/domain/document-identity'
import type { WorkspaceSuggestion } from '@/schemas/ai'
import type {
  ProjectAssistantArtifactTarget,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'

/** A suggestion as the assistant shows it: an editable starting point. */
export interface ContextualShortcut extends WorkspaceSuggestion {
  id: string
  target: ProjectAssistantArtifactTarget
}

export const MAX_SUGGESTIONS = 4
/** Fewer than this is not a useful set; the request is repaired instead. */
export const MIN_SUGGESTIONS = 2
export const MAX_SUGGESTION_LABEL_LENGTH = 32
const MIN_PROMPT_LENGTH = 40
export const MAX_SUGGESTION_PROMPT_LENGTH = 600

/** What a suggestion must not repeat or contradict. Titles as the user sees them. */
export interface SuggestionBoundaries {
  /** Scope, sections, criteria, screens and tasks the project already has. */
  existingTitles: readonly string[]
  /** Capabilities the user explicitly left out of Scope. */
  excludedTitles: readonly string[]
}

/**
 * Checking an artifact is the job of generation and validation, never a task
 * for the user. These openings and phrases describe such a check.
 */
const AUDIT_OPENING =
  /^(?:analy[sz]e|assess|audit|check|detect|ensure|find|identify|inspect|list|review|revise|verify)\b/i
const AUDIT_PHRASE =
  /\b(?:conflicting|duplicated?|inconsistent|missing|overlapping|redundant|uncovered|untested)\s+(?:[\w-]+\s+){0,2}(?:acceptance|artifacts?|coverage|criteri(?:a|on)|features?|frames?|requirements?|screens?|sections?|tasks?)\b|\bcoverage (?:gaps?|of (?:the )?(?:scope|spec|requirements?|criteria))\b/i
/** Openings that improve something existing, so naming it is not a repetition. */
const REFINING_OPENING =
  /^(?:clarify|enhance|expand|extend|improve|optimi[sz]e|polish|redesign|refine|reorgani[sz]e|simplify|speed|streamline|strengthen)\b/i
const INTERNAL_IDENTIFIER =
  /\b(?:feat|sub|mod|node|screen|task|crit|req|sec|blk|proj)_[a-z0-9]|\b(?:AC|T)-\d+\b/i
const UNFINISHED_TEXT = /…|\.{3}|\[[^\]]*\]|<[^>]*>|\{[^}]*\}/

const FILLER_WORDS = new Set(['a', 'an', 'and', 'for', 'in', 'of', 'on', 'the', 'to', 'with'])

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** The meaningful words of a title, independent of order, case and plural. */
function subjectWords(value: string): string[] {
  const words =
    stripSectionNumber(value)
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  return [
    ...new Set(
      words
        .filter((word) => !FILLER_WORDS.has(word))
        .map((word) => (word.length > 3 ? word.replace(/(?<!s)s$/, '') : word)),
    ),
  ].sort()
}

function subjectOf(label: string): string {
  return subjectWords(label.replace(/^\S+\s*/, '')).join(' ')
}

/** Why a suggestion cannot be shown, or null when it can. */
function suggestionProblem(
  { label, prompt }: WorkspaceSuggestion,
  boundaries: { existing: ReadonlySet<string>; excluded: readonly string[][] },
): string | null {
  if (!label || label.length > MAX_SUGGESTION_LABEL_LENGTH || UNFINISHED_TEXT.test(label)) {
    return `needs a complete label of at most ${MAX_SUGGESTION_LABEL_LENGTH} characters`
  }
  if (AUDIT_OPENING.test(label) || AUDIT_PHRASE.test(label) || AUDIT_PHRASE.test(prompt)) {
    return 'asks for a check of the artifact instead of a product improvement'
  }
  if (
    prompt.length < Math.max(MIN_PROMPT_LENGTH, label.length + 1) ||
    prompt.length > MAX_SUGGESTION_PROMPT_LENGTH ||
    UNFINISHED_TEXT.test(prompt) ||
    !/[.?!]$/.test(prompt)
  ) {
    return `needs a complete prompt of ${MIN_PROMPT_LENGTH} to ${MAX_SUGGESTION_PROMPT_LENGTH} characters that ends as a sentence`
  }
  if (INTERNAL_IDENTIFIER.test(`${label} ${prompt}`)) return 'mentions an internal identifier'
  const words = new Set(subjectWords(label))
  if (boundaries.excluded.some((title) => title.every((word) => words.has(word)))) {
    return 'proposes something the user excluded from Scope'
  }
  if (!REFINING_OPENING.test(label) && boundaries.existing.has(subjectOf(label))) {
    return 'repeats something the project already has'
  }
  return null
}

/**
 * Keeps the suggestions worth showing: complete, about the product, new to this
 * project and different from each other. `problems` explains every rejection so
 * a repair attempt can replace it.
 */
export function selectSuggestions(
  candidates: readonly WorkspaceSuggestion[],
  { existingTitles, excludedTitles }: SuggestionBoundaries,
): { suggestions: WorkspaceSuggestion[]; problems: string[] } {
  const boundaries = {
    existing: new Set(existingTitles.map((title) => subjectWords(title).join(' ')).filter(Boolean)),
    excluded: excludedTitles.map(subjectWords).filter((words) => words.length > 0),
  }
  const suggestions: WorkspaceSuggestion[] = []
  const problems: string[] = []
  const seen = new Set<string>()
  for (const candidate of candidates) {
    const suggestion = {
      ...candidate,
      label: normalizeSpaces(candidate.label).replace(/\.$/, ''),
      prompt: normalizeSpaces(candidate.prompt),
    }
    const subject = subjectOf(suggestion.label)
    const problem =
      suggestionProblem(suggestion, boundaries) ??
      (seen.has(subject) ? 'repeats another suggestion' : null)
    if (problem) {
      problems.push(`"${suggestion.label}" ${problem}.`)
      continue
    }
    seen.add(subject)
    suggestions.push(suggestion)
  }
  return { suggestions: suggestions.slice(0, MAX_SUGGESTIONS), problems }
}

export function toContextualShortcuts(
  target: ProjectAssistantArtifactTarget,
  suggestions: readonly WorkspaceSuggestion[],
): ContextualShortcut[] {
  return suggestions.map((suggestion) => ({
    ...suggestion,
    id: `${target}:${suggestion.label.toLowerCase()}`,
    target,
  }))
}

export interface SelectionAction {
  label: string
  action: 'clarity' | 'concise' | 'expand' | 'rewrite'
  prompt: string
}

/** One-step edits of the selected requirement or criterion. */
export function buildSelectionActions(
  selected: SelectedProjectAssistantContext | null,
): SelectionAction[] {
  if (selected?.target === 'prd') {
    const subject = `the selected requirement in the ${stripSectionNumber(selected.context.sectionTitle)} section of the Spec`
    return [
      {
        label: 'Clearer',
        action: 'clarity',
        prompt: `Clarify the wording of ${subject}. Replace vague terms with specific behavior and keep its meaning and scope.`,
      },
      {
        label: 'Concise',
        action: 'concise',
        prompt: `Shorten ${subject}. Remove repetition and filler while keeping every condition and constraint.`,
      },
      {
        label: 'Edge cases',
        action: 'expand',
        prompt: `Expand ${subject} with the validation rules, boundary conditions, and failure handling it needs, without adding new features.`,
      },
      {
        label: 'Testable',
        action: 'rewrite',
        prompt: `Rewrite ${subject} so it names the actor, the trigger, and an observable result that can be tested.`,
      },
    ]
  }
  if (selected?.target === 'ac') {
    const subject = `the selected acceptance criterion "${normalizeSpaces(selected.context.title)}"`
    return [
      {
        label: 'Clearer',
        action: 'clarity',
        prompt: `Clarify the wording of ${subject}. Make each condition unambiguous and keep the behavior it verifies.`,
      },
      {
        label: 'Concise',
        action: 'concise',
        prompt: `Shorten ${subject}. Remove repetition while keeping every condition and the expected result.`,
      },
      {
        label: 'Edge cases',
        action: 'expand',
        prompt: `Expand ${subject} with the validation and boundary conditions it does not verify yet, without changing the feature scope.`,
      },
      {
        label: 'Measurable',
        action: 'rewrite',
        prompt: `Rewrite ${subject} so its precondition, action, and expected result are observable and measurable.`,
      },
    ]
  }
  return []
}
