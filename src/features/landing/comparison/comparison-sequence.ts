import { useEffect, useMemo, useState } from 'react'
import type { SimulationBlock } from '../artifacts/agent-simulation'
import {
  COMPARISON_IDEA,
  DIRECT_SCRIPT,
  SPECENTER_SCRIPT,
  type ComparisonQuestion,
  type DirectScriptEntry,
  type SpecenterScriptEntry,
} from './comparison-content'

/** A clarifying question plus whether its answer has been recorded yet. */
export interface PlannedQuestion {
  readonly question: ComparisonQuestion
  readonly answered: boolean
}

export interface DirectWorkflowState {
  readonly blocks: readonly SimulationBlock[]
  readonly outcome: boolean
}

export interface SpecenterWorkflowState {
  readonly idea: boolean
  readonly questions: readonly PlannedQuestion[]
  readonly artifacts: boolean
  readonly blocks: readonly SimulationBlock[]
  readonly outcome: boolean
}

/**
 * One state object for the whole comparison. Both panels render from it, so the
 * two workflows can never disagree about what has happened.
 */
export interface ComparisonState {
  readonly direct: DirectWorkflowState
  readonly specenter: SpecenterWorkflowState
}

type DirectEvent =
  | { readonly kind: 'prompt'; readonly id: string; readonly text: string }
  | { readonly kind: 'answer'; readonly id: string; readonly text: string; readonly final: boolean }
  | { readonly kind: 'tool'; readonly id: string; readonly tool: string; readonly target: string }
  | { readonly kind: 'outcome' }

type SpecenterEvent =
  | { readonly kind: 'idea' }
  | { readonly kind: 'question'; readonly question: ComparisonQuestion }
  | { readonly kind: 'answer-selected'; readonly questionId: string }
  | { readonly kind: 'artifacts' }
  | { readonly kind: 'tool'; readonly id: string; readonly tool: string; readonly target: string }
  | { readonly kind: 'answer'; readonly id: string; readonly text: string; readonly final: boolean }
  | { readonly kind: 'outcome' }

/** One beat of the coordinated storyboard; a beat may advance either side. */
export interface ComparisonStep {
  readonly id: string
  readonly hold: number
  readonly direct?: DirectEvent
  readonly specenter?: SpecenterEvent
}

const CHUNK_HOLD = 90
const MESSAGE_HOLD = 620
const TOOL_HOLD = 680
const PROMPT_HOLD = 780
const QUESTION_HOLD = 900
const SELECTION_HOLD = 520
const ARTIFACTS_HOLD = 1300
const OUTCOME_HOLD = 900
/**
 * Final-state hold: both workflows stay complete and readable for this long
 * before the storyboard restarts. Kept short (2–4 s) so the showcase keeps
 * moving, and inside the "pause or stop" window WCAG asks for.
 */
export const FINAL_STATE_HOLD = 3200

interface TextChunk {
  readonly index: number
  readonly hold: number
  readonly text: string
  readonly final: boolean
}

/** Deterministic 4–6 word chunks, so the same text always streams the same way. */
function chunkMessage(text: string): readonly TextChunk[] {
  const words = text.split(/\s+/).filter(Boolean)
  const chunks: TextChunk[] = []
  let cursor = 0
  let chunk = 0
  while (cursor < words.length) {
    const size = 4 + ((chunk + words.length) % 3)
    const slice = words.slice(cursor, cursor + size)
    cursor += size
    const final = cursor >= words.length
    chunks.push({
      index: chunk,
      hold: final ? MESSAGE_HOLD : CHUNK_HOLD,
      text: slice.join(' ') + (final ? '' : ' '),
      final,
    })
    chunk += 1
  }
  return chunks
}

function directBeats(): readonly ComparisonStep[] {
  const steps: ComparisonStep[] = []

  for (const entry of DIRECT_SCRIPT as readonly DirectScriptEntry[]) {
    if (entry.kind === 'prompt') {
      steps.push({
        id: entry.id,
        hold: PROMPT_HOLD,
        direct: { kind: 'prompt', id: entry.id, text: entry.text },
      })
      continue
    }
    if (entry.kind === 'tool') {
      steps.push({
        id: entry.id,
        hold: TOOL_HOLD,
        direct: { kind: 'tool', id: entry.id, tool: entry.tool, target: entry.target },
      })
      continue
    }
    for (const chunk of chunkMessage(entry.text)) {
      steps.push({
        id: `${entry.id}-${chunk.index}`,
        hold: chunk.hold,
        direct: {
          kind: 'answer',
          id: entry.id,
          text: chunk.text,
          final: chunk.final,
        },
      })
    }
  }

  steps.push({ id: 'direct-outcome', hold: OUTCOME_HOLD, direct: { kind: 'outcome' } })
  return steps
}

function specenterBeats(): readonly ComparisonStep[] {
  const steps: ComparisonStep[] = []

  for (const entry of SPECENTER_SCRIPT as readonly SpecenterScriptEntry[]) {
    switch (entry.kind) {
      case 'question':
        steps.push({
          id: entry.question.id,
          hold: QUESTION_HOLD,
          specenter: { kind: 'question', question: entry.question },
        })
        break
      case 'answer-selected':
        steps.push({
          id: `${entry.questionId}-answer`,
          hold: SELECTION_HOLD,
          specenter: { kind: 'answer-selected', questionId: entry.questionId },
        })
        break
      case 'artifacts':
        steps.push({
          id: 'specenter-artifacts',
          hold: ARTIFACTS_HOLD,
          specenter: { kind: 'artifacts' },
        })
        break
      case 'tool':
        steps.push({
          id: entry.id,
          hold: TOOL_HOLD,
          specenter: { kind: 'tool', id: entry.id, tool: entry.tool, target: entry.target },
        })
        break
      case 'answer':
        for (const chunk of chunkMessage(entry.text)) {
          steps.push({
            id: `${entry.id}-${chunk.index}`,
            hold: chunk.hold,
            specenter: {
              kind: 'answer',
              id: entry.id,
              text: chunk.text,
              final: chunk.final,
            },
          })
        }
        break
    }
  }

  steps.push({ id: 'specenter-outcome', hold: OUTCOME_HOLD, specenter: { kind: 'outcome' } })
  return steps
}

/**
 * The coordinated storyboard: both workflows start from the same prompt, then
 * advance in proportion to reading time. A side without a beat keeps its
 * visible state, so the panels are never cleared while the other catches up.
 */
export function createComparisonSteps(): readonly ComparisonStep[] {
  const direct = directBeats()
  const specenter = specenterBeats()
  const steps: ComparisonStep[] = [
    {
      id: 'shared-idea',
      hold: PROMPT_HOLD,
      direct: { kind: 'prompt', id: 'direct-prompt-1', text: COMPARISON_IDEA },
      specenter: { kind: 'idea' },
    },
  ]

  let directIndex = 0
  let specenterIndex = 0
  let directClock = 0
  let specenterClock = 0

  while (directIndex < direct.length || specenterIndex < specenter.length) {
    const takeDirect =
      specenterIndex >= specenter.length ||
      (directIndex < direct.length && directClock <= specenterClock)

    if (takeDirect) {
      const step = direct[directIndex]
      directIndex += 1
      if (!step) {
        break
      }
      directClock += step.hold
      steps.push({ id: step.id, hold: step.hold, direct: step.direct })
      continue
    }

    const step = specenter[specenterIndex]
    specenterIndex += 1
    if (!step) {
      break
    }
    specenterClock += step.hold
    steps.push({ id: step.id, hold: step.hold, specenter: step.specenter })
  }

  // The closing hold is owned by the loop (`FINAL_STATE_HOLD`), so the storyboard
  // itself stops on the last real event and never carries a no-op hold step.
  return steps
}

export function initialComparisonState(): ComparisonState {
  return {
    direct: { blocks: [], outcome: false },
    specenter: { idea: false, questions: [], artifacts: false, blocks: [], outcome: false },
  }
}

function closeRunningTools(blocks: readonly SimulationBlock[]): readonly SimulationBlock[] {
  return blocks.map((block) =>
    block.kind === 'tool' && block.call.status === 'running'
      ? { ...block, call: { ...block.call, status: 'success' as const } }
      : block,
  )
}

type ConversationEvent =
  | {
      readonly kind: 'text'
      readonly id: string
      readonly role: 'user' | 'assistant'
      readonly text: string
      readonly final: boolean
    }
  | { readonly kind: 'tool'; readonly id: string; readonly tool: string; readonly target: string }

/**
 * Appends one conversation entry in event order: a new entry closes whatever the
 * side was still working on, and streamed text grows inside its own block.
 */
function appendConversation(
  blocks: readonly SimulationBlock[],
  event: ConversationEvent,
): readonly SimulationBlock[] {
  const settled = closeRunningTools(blocks)

  if (event.kind === 'tool') {
    return [
      ...settled,
      {
        id: event.id,
        kind: 'tool',
        call: { id: event.id, tool: event.tool, target: event.target, status: 'running' },
      },
    ]
  }

  if (settled.some((block) => block.id === event.id)) {
    return settled.map((block) =>
      block.id === event.id && block.kind === 'text'
        ? { ...block, content: block.content + event.text, streaming: !event.final }
        : block,
    )
  }

  return [
    ...settled,
    {
      id: event.id,
      kind: 'text',
      role: event.role,
      content: event.text,
      streaming: !event.final,
    },
  ]
}

function applyDirectEvent(side: DirectWorkflowState, event: DirectEvent): DirectWorkflowState {
  switch (event.kind) {
    case 'prompt':
      return {
        ...side,
        blocks: appendConversation(side.blocks, {
          kind: 'text',
          id: event.id,
          role: 'user',
          text: event.text,
          final: true,
        }),
      }
    case 'answer':
      return {
        ...side,
        blocks: appendConversation(side.blocks, {
          kind: 'text',
          id: event.id,
          role: 'assistant',
          text: event.text,
          final: event.final,
        }),
      }
    case 'tool':
      return {
        ...side,
        blocks: appendConversation(side.blocks, {
          kind: 'tool',
          id: event.id,
          tool: event.tool,
          target: event.target,
        }),
      }
    case 'outcome':
      return { outcome: true, blocks: closeRunningTools(side.blocks) }
  }
}

function applySpecenterEvent(
  side: SpecenterWorkflowState,
  event: SpecenterEvent,
): SpecenterWorkflowState {
  switch (event.kind) {
    case 'idea':
      return { ...side, idea: true }
    case 'question':
      return {
        ...side,
        questions: [...side.questions, { question: event.question, answered: false }],
      }
    case 'answer-selected':
      return {
        ...side,
        questions: side.questions.map((planned) =>
          planned.question.id === event.questionId ? { ...planned, answered: true } : planned,
        ),
      }
    case 'artifacts':
      return { ...side, artifacts: true }
    case 'tool':
      return {
        ...side,
        blocks: appendConversation(side.blocks, {
          kind: 'tool',
          id: event.id,
          tool: event.tool,
          target: event.target,
        }),
      }
    case 'answer':
      return {
        ...side,
        blocks: appendConversation(side.blocks, {
          kind: 'text',
          id: event.id,
          role: 'assistant',
          text: event.text,
          final: event.final,
        }),
      }
    case 'outcome':
      return { ...side, outcome: true, blocks: closeRunningTools(side.blocks) }
  }
}

export function applyComparisonStep(state: ComparisonState, step: ComparisonStep): ComparisonState {
  const direct = step.direct ? applyDirectEvent(state.direct, step.direct) : state.direct
  const specenter = step.specenter
    ? applySpecenterEvent(state.specenter, step.specenter)
    : state.specenter

  if (direct === state.direct && specenter === state.specenter) {
    return state
  }
  return { direct, specenter }
}

/**
 * Single timer for the comparison, looping forever. Each beat holds for its own
 * duration, then the next one applies; the completed comparison is held for
 * `FINAL_STATE_HOLD` and then the same coordinated storyboard restarts from the
 * shared idea. Leaving the viewport (or pausing) freezes the story where it
 * stands, and reduced motion jumps straight to the completed comparison.
 */
export function useComparisonSequence({
  active,
  reducedMotion,
}: {
  active: boolean
  reducedMotion: boolean
}) {
  const steps = useMemo<readonly ComparisonStep[]>(() => createComparisonSteps(), [])
  // The shared idea is the starting state, so neither panel is ever blank
  // before the sequence begins and no empty frame is shown when it restarts.
  const [applied, setApplied] = useState(1)
  const [cycle, setCycle] = useState(0)
  const visible = reducedMotion ? steps.length : applied

  useEffect(() => {
    if (reducedMotion || !active) {
      return
    }

    if (applied >= steps.length) {
      const restart = window.setTimeout(() => {
        setApplied(1)
        setCycle((current) => current + 1)
      }, FINAL_STATE_HOLD)
      return () => window.clearTimeout(restart)
    }

    const hold = steps[applied]?.hold ?? 700
    const timer = window.setTimeout(
      () => setApplied((current) => Math.min(steps.length, current + 1)),
      hold,
    )
    return () => window.clearTimeout(timer)
  }, [active, applied, reducedMotion, steps])

  const state = useMemo(
    () => steps.slice(0, visible).reduce(applyComparisonStep, initialComparisonState()),
    [steps, visible],
  )

  return { state, cycle }
}
