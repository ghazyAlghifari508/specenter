import {
  buildCharacterTimeline,
  characterSlice,
  nextRevealTime,
  revealedCharacterCount,
  type CharacterTimeline,
} from './character-stream'
import { SHOWCASE_FEATURES, tasksForFeature } from './hierarchy'

/**
 * One deterministic simulation drives both the agent transcript and the
 * implementation board. Nothing here talks to a network, a CLI, or the actual
 * workspace: every event is illustrative data.
 */
export type SimulationTaskStatus = 'pending' | 'in_progress' | 'completed' | 'failed'

export interface SimulationTask {
  readonly id: string
  readonly featureId: string
  readonly subfeatureId: string
  readonly title: string
  readonly status: SimulationTaskStatus
}

export type SimulationToolStatus = 'running' | 'success' | 'error'

export interface SimulationToolCall {
  readonly id: string
  /** Tool identifier, e.g. `read`, `task.list`, `create`, `edit`. */
  readonly tool: string
  readonly target: string
  readonly detail?: string
  readonly status: SimulationToolStatus
  readonly taskId?: string
}

/** A file operation the scripted agent performs, reported on its tool row. */
interface ScriptedFileOperation {
  readonly path: string
  readonly status: 'added' | 'modified'
  readonly additions: number
  readonly deletions: number
}

export interface SimulationVerification {
  readonly id: string
  readonly label: string
  readonly ok: boolean
  readonly lines: readonly string[]
  readonly taskId?: string
}

/**
 * One conversation entry. The transcript is a single ordered list of these, so
 * every tool call, assistant answer, and verification result keeps the order in
 * which it actually happened instead of being regrouped by kind.
 */
export type SimulationBlock =
  | {
      readonly id: string
      readonly kind: 'text'
      readonly role: 'user' | 'assistant'
      readonly content: string
      readonly streaming: boolean
    }
  | { readonly id: string; readonly kind: 'tool'; readonly call: SimulationToolCall }
  | {
      readonly id: string
      readonly kind: 'verification'
      readonly verification: SimulationVerification
    }

export type SimulationEventKind =
  | 'document-read'
  | 'agent-message'
  | 'task-start'
  | 'file-change'
  | 'verification'
  | 'task-failed'
  | 'task-retry'
  | 'task-completed'

export interface SimulationEvent {
  readonly id: string
  readonly kind: SimulationEventKind
  /** Time the event stays on screen before the next one applies, in ms. */
  readonly hold: number
  readonly taskId?: string
  /** Status strip after this event applies. */
  readonly status: SimulationStatus
  readonly message?: {
    readonly id: string
    readonly role: 'user' | 'assistant'
  }
  readonly text?: string
  /** Last chunk of a streamed message; always true for a character stream. */
  readonly final?: boolean
  /**
   * Character timeline of a streamed assistant message. The playback clock
   * reveals `text` through it, so the response accumulates character by
   * character inside its own content block.
   */
  readonly streamTimeline?: CharacterTimeline
  readonly activity?: {
    readonly tool: string
    readonly target: string
    readonly detail?: string
    readonly status: SimulationToolStatus
  }
  readonly verification?: {
    readonly label: string
    readonly ok: boolean
    readonly lines: readonly string[]
  }
}

export interface SimulationStatus {
  readonly label: string
  readonly detail?: string
  readonly state: 'working' | 'done' | 'error'
}

export interface SimulationState {
  readonly tasks: readonly SimulationTask[]
  readonly timeline: readonly SimulationBlock[]
  readonly status: SimulationStatus
}

export const SIMULATION_COLUMNS: readonly {
  readonly status: SimulationTaskStatus
  readonly label: string
}[] = [
  { status: 'pending', label: 'Pending' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'completed', label: 'Completed' },
  { status: 'failed', label: 'Failed' },
]

function taskList(): SimulationTask[] {
  return SHOWCASE_FEATURES.flatMap((feature) =>
    tasksForFeature(feature.id).map((task) => ({
      id: task.id,
      featureId: feature.id,
      subfeatureId: task.subfeatureId,
      title: task.label,
      status: 'pending' as const,
    })),
  )
}

export function initialSimulationState(): SimulationState {
  return {
    tasks: taskList(),
    timeline: [],
    status: { label: 'Waiting for implementation instruction', state: 'working' },
  }
}

/**
 * Appends one conversation entry. Text chunks merge into their own block,
 * running tool calls for the same task are closed in place, and nothing already
 * rendered is ever reordered.
 */
function appendBlock(
  timeline: readonly SimulationBlock[],
  event: SimulationEvent,
): readonly SimulationBlock[] {
  const closesTask = event.taskId !== undefined || event.kind === 'task-completed'
  const settled: readonly SimulationBlock[] = closesTask
    ? timeline.map((block) => {
        if (block.kind !== 'tool' || block.call.status !== 'running') {
          return block
        }
        if (event.taskId !== undefined && block.call.taskId !== event.taskId) {
          return block
        }
        return { ...block, call: { ...block.call, status: 'success' as const } }
      })
    : timeline

  if (event.kind === 'agent-message' && event.message && event.text) {
    const id = event.message.id
    const existing = settled.some((block) => block.id === id)
    if (existing) {
      return settled.map((block) =>
        block.id === id && block.kind === 'text'
          ? { ...block, content: block.content + event.text, streaming: !event.final }
          : block,
      )
    }
    return [
      ...settled,
      {
        id,
        kind: 'text',
        role: event.message.role,
        content: event.text,
        streaming: !event.final,
      },
    ]
  }

  if (event.verification) {
    return [
      ...settled,
      {
        id: event.id,
        kind: 'verification',
        verification: { id: event.id, taskId: event.taskId, ...event.verification },
      },
    ]
  }

  if (event.activity) {
    return [
      ...settled,
      {
        id: event.id,
        kind: 'tool',
        call: { id: event.id, taskId: event.taskId, ...event.activity },
      },
    ]
  }

  return settled
}

export function applySimulationEvent(
  state: SimulationState,
  event: SimulationEvent,
): SimulationState {
  const tasks =
    event.taskId !== undefined
      ? state.tasks.map((task) => {
          if (task.id !== event.taskId) {
            return task
          }
          if (event.kind === 'task-start' || event.kind === 'task-retry') {
            return { ...task, status: 'in_progress' as const }
          }
          if (event.kind === 'task-failed') {
            return { ...task, status: 'failed' as const }
          }
          if (event.kind === 'task-completed') {
            return { ...task, status: 'completed' as const }
          }
          return task
        })
      : state.tasks

  return {
    tasks,
    timeline: appendBlock(state.timeline, event),
    status: event.status,
  }
}

export function simulationColumns(state: SimulationState) {
  return SIMULATION_COLUMNS.map((column) => ({
    ...column,
    tasks: state.tasks.filter((task) => task.status === column.status),
  }))
}

export function simulationProgress(state: SimulationState) {
  return {
    completed: state.tasks.filter((task) => task.status === 'completed').length,
    total: state.tasks.length,
  }
}

/** Assistant copy: one short plan, a mid-build note, the failure/retry pair, and the summary. */
const USER_INSTRUCTION =
  'Implement Expense Tracker using the Specenter planning documents and implementation tasks. Verify the relevant acceptance criteria and keep the board synchronized.'

const PLAN_TEXT =
  "I've reviewed the product requirements and acceptance criteria. I'll start with the expense model, then the expense API and entry form, before moving on to budgets and reports."

const MODEL_NOTE =
  'Expense model verified. Category assignment and the expense API can share the same monetary precision.'

const FAILURE_TEXT =
  "Validation failed: zero amounts are accepted. AC-1.1 requires a positive amount. I'll correct the validation and retry."

const PASS_TEXT = 'Validation passed. The expense form now rejects zero and invalid amounts.'

const BUDGET_NOTE =
  'Monthly budgets now recalculate the remaining limit whenever an expense is created, edited, or deleted.'

const FINAL_TEXT =
  'All planned implementation tasks are complete in this example. Expense validation, recurring transactions, budget calculations, report totals, and export behavior were verified against the associated acceptance criteria.'

/** Reading beat after a streamed message finishes, before the next event. */
const MESSAGE_SETTLE_MS = 800

/**
 * One assistant message that streams into its own content block. The event holds
 * the full text plus the character timeline for it, so the block grows one
 * character at a time while the event is the current one — never a block per
 * character, and never a whole word at a time.
 */
function streamingMessage(
  messageId: string,
  status: SimulationStatus,
  text: string,
): Omit<SimulationEvent, 'id'> {
  const streamTimeline = buildCharacterTimeline([{ text }])
  return {
    kind: 'agent-message',
    hold: streamTimeline.durationMs + MESSAGE_SETTLE_MS,
    status,
    message: { id: messageId, role: 'assistant' },
    text,
    final: true,
    streamTimeline,
  }
}

interface ScriptedTask {
  readonly taskId: string
  readonly file?: ScriptedFileOperation
  readonly verification?: {
    readonly label: string
    readonly ok: boolean
    readonly lines: readonly string[]
  }
  /** Second edit of the same file after a failed verification attempt. */
  readonly correction?: {
    readonly additions: number
    readonly deletions: number
  }
}

/**
 * The condensed build: a handful of meaningful file operations and verification
 * checks, while every shared implementation task still moves through the board.
 */
const SCRIPT: readonly ScriptedTask[] = [
  {
    taskId: 'task-expense-model',
    file: { path: 'src/domain/expense.ts', status: 'added', additions: 38, deletions: 0 },
    verification: {
      label: 'Expense model verification',
      ok: true,
      lines: [
        'Expense schema created',
        'Monetary precision set to two decimals',
        'Account ownership enforced',
      ],
    },
  },
  {
    taskId: 'task-expense-api',
    file: { path: 'src/server/expenses.ts', status: 'added', additions: 86, deletions: 0 },
    verification: {
      label: 'Expense API verification',
      ok: true,
      lines: ['Create, update and delete covered', 'Spending totals recalculated'],
    },
  },
  {
    taskId: 'task-expense-form',
    file: {
      path: 'src/features/expenses/expense-form.tsx',
      status: 'added',
      additions: 132,
      deletions: 0,
    },
    verification: {
      label: 'Run amount validation checks',
      ok: false,
      lines: [
        'Expected: zero amounts are rejected',
        'Actual: zero amount accepted',
        'Verification failed',
      ],
    },
    correction: {
      additions: 9,
      deletions: 3,
    },
  },
  {
    taskId: 'task-expense-categories',
    file: {
      path: 'src/domain/category.ts',
      status: 'modified',
      additions: 26,
      deletions: 4,
    },
  },
  {
    taskId: 'task-expense-recurrence',
    file: { path: 'src/server/recurrence.ts', status: 'added', additions: 74, deletions: 0 },
  },
  { taskId: 'task-budget-model' },
  {
    taskId: 'task-budget-validation',
    file: { path: 'src/server/budget-limits.ts', status: 'added', additions: 58, deletions: 0 },
    verification: {
      label: 'Budget calculation verification',
      ok: true,
      lines: ['Remaining budget matches expense totals', 'Expense edits recalculate limits'],
    },
  },
  { taskId: 'task-budget-notifications' },
  {
    taskId: 'task-report-queries',
    file: { path: 'src/server/reports.ts', status: 'added', additions: 91, deletions: 0 },
  },
  { taskId: 'task-report-interface' },
  {
    taskId: 'task-report-export',
    file: { path: 'src/server/report-export.ts', status: 'added', additions: 55, deletions: 0 },
    verification: {
      label: 'Export verification',
      ok: true,
      lines: ['Active filters applied', 'Account ownership enforced'],
    },
  },
]

/**
 * The full ordered scenario: read the plan, implement the shared tasks, fail and
 * recover the expense form, then report completion.
 */
export function createAgentSimulationEvents(): readonly SimulationEvent[] {
  const events: SimulationEvent[] = []
  const nextId = () => `e${events.length + 1}`
  const push = (event: Omit<SimulationEvent, 'id'>) => {
    events.push({ id: nextId(), ...event })
  }

  push({
    kind: 'agent-message',
    hold: 1500,
    status: { label: 'Reading the implementation instruction', state: 'working' },
    message: { id: 'user-instruction', role: 'user' },
    text: USER_INSTRUCTION,
    final: true,
  })
  push({
    kind: 'document-read',
    hold: 780,
    status: { label: 'Reading planning documents', detail: 'spec.md', state: 'working' },
    activity: { tool: 'read', target: 'spec.md', status: 'success' },
  })
  push({
    kind: 'document-read',
    hold: 780,
    status: { label: 'Reading planning documents', detail: 'ac.md', state: 'working' },
    activity: { tool: 'read', target: 'ac.md', status: 'success' },
  })
  push({
    kind: 'document-read',
    hold: 900,
    status: {
      label: 'Retrieving implementation tasks',
      detail: '11 implementation tasks',
      state: 'working',
    },
    activity: { tool: 'task.list', target: '11 implementation tasks', status: 'success' },
  })

  const planStatus: SimulationStatus = {
    label: 'Planning the implementation order',
    state: 'working',
  }
  push(streamingMessage('plan', planStatus, PLAN_TEXT))

  const initialTasks = initialSimulationState().tasks
  for (const task of SCRIPT) {
    const title =
      initialTasks.find((candidate) => candidate.id === task.taskId)?.title ?? 'implementation task'
    const failed = task.verification ? !task.verification.ok : false

    push({
      kind: 'task-start',
      hold: 520,
      taskId: task.taskId,
      status: { label: `Implementing ${title}`, state: 'working' },
    })

    if (task.file) {
      push({
        kind: 'file-change',
        hold: 760,
        taskId: task.taskId,
        status: {
          label:
            task.file.status === 'added'
              ? 'Creating implementation file'
              : 'Editing implementation file',
          detail: task.file.path,
          state: 'working',
        },
        activity: {
          tool: task.file.status === 'added' ? 'create' : 'edit',
          target: task.file.path,
          detail: `+${task.file.additions} −${task.file.deletions}`,
          status: 'running',
        },
      })
    }

    if (task.verification) {
      push({
        kind: 'verification',
        hold: failed ? 1100 : 950,
        taskId: task.taskId,
        status: {
          label: failed ? 'Verification failed' : 'Verifying acceptance criteria',
          detail: task.verification.label,
          state: failed ? 'error' : 'working',
        },
        verification: task.verification,
      })
    }

    if (failed && task.verification) {
      push(
        streamingMessage(
          'failure',
          {
            label: 'Correcting the failed requirement',
            detail: 'AC-1.1',
            state: 'error',
          },
          FAILURE_TEXT,
        ),
      )
      push({
        kind: 'task-failed',
        hold: 1500,
        taskId: task.taskId,
        status: { label: `${title} failed verification`, detail: 'AC-1.1', state: 'error' },
      })
      push({
        kind: 'task-retry',
        hold: 640,
        taskId: task.taskId,
        status: { label: `Retrying ${title}`, detail: 'AC-1.1', state: 'working' },
      })
      if (task.correction) {
        push({
          kind: 'file-change',
          hold: 780,
          taskId: task.taskId,
          status: {
            label: 'Editing implementation file',
            detail: task.file?.path ?? 'expense form',
            state: 'working',
          },
          activity: {
            tool: 'edit',
            target: 'Reject zero and invalid amounts',
            detail: `+${task.correction.additions} −${task.correction.deletions}`,
            status: 'running',
          },
        })
      }
      push({
        kind: 'verification',
        hold: 950,
        taskId: task.taskId,
        status: {
          label: 'Verifying acceptance criteria',
          detail: task.verification.label,
          state: 'working',
        },
        verification: {
          label: 'Expense form validation',
          ok: true,
          lines: ['Zero amounts rejected', 'Decimal precision enforced', 'Verification passed'],
        },
      })
      push(
        streamingMessage(
          'pass',
          {
            label: `Completed ${title}`,
            state: 'working',
          },
          PASS_TEXT,
        ),
      )
    }

    if (task.taskId === 'task-budget-validation') {
      push(
        streamingMessage(
          'note-budgets',
          {
            label: `Implementing ${title}`,
            state: 'working',
          },
          BUDGET_NOTE,
        ),
      )
    }

    push({
      kind: 'task-completed',
      hold: 640,
      taskId: task.taskId,
      status: { label: `Completed ${title}`, state: 'working' },
    })

    if (task.taskId === 'task-expense-model') {
      push(
        streamingMessage(
          'note-model',
          {
            label: `Implementing ${title}`,
            state: 'working',
          },
          MODEL_NOTE,
        ),
      )
    }
  }

  push(
    streamingMessage(
      'summary',
      {
        label: 'Summarizing the implementation',
        state: 'working',
      },
      FINAL_TEXT,
    ),
  )
  push({
    kind: 'task-completed',
    hold: 640,
    status: { label: 'All 11 implementation tasks verified', state: 'done' },
  })

  return events
}

/** The completed run stays readable this long before the loop starts again. */
export const SIMULATION_FINAL_HOLD_MS = 4200

export interface SimulationWindows {
  /** Cumulative start time of each event, in ms. */
  readonly starts: readonly number[]
  /** Cumulative end time of each event, in ms. */
  readonly ends: readonly number[]
  /** Elapsed ms when every event has been applied. */
  readonly durationMs: number
  /** Elapsed ms at which the whole run restarts from its initial snapshot. */
  readonly restartAtMs: number
}

/**
 * When each event is on screen. Everything the illustrations show — transcript,
 * tool calls, changed files, board columns, and the status strip — is derived
 * from one elapsed time against these windows, so the agent and the board can
 * never disagree and a reset is exactly "start from zero".
 */
export function buildSimulationWindows(events: readonly SimulationEvent[]): SimulationWindows {
  const starts: number[] = []
  const ends: number[] = []
  let elapsed = 0
  for (const event of events) {
    starts.push(elapsed)
    elapsed += event.hold
    ends.push(elapsed)
  }
  return {
    starts,
    ends,
    durationMs: elapsed,
    restartAtMs: elapsed + SIMULATION_FINAL_HOLD_MS,
  }
}

/** Index of the event playing at `elapsedMs`; one past the end once it is over. */
function eventIndexAt(windows: SimulationWindows, elapsedMs: number): number {
  if (elapsedMs >= windows.durationMs) {
    return windows.starts.length
  }
  let low = 0
  let high = windows.starts.length - 1
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if ((windows.starts[mid] ?? Number.POSITIVE_INFINITY) <= elapsedMs) {
      low = mid
    } else {
      high = mid - 1
    }
  }
  return low
}

/** The next moment the run changes: an event boundary or a streamed character. */
export function nextSimulationStop(
  events: readonly SimulationEvent[],
  windows: SimulationWindows,
  elapsedMs: number,
): number {
  if (elapsedMs >= windows.durationMs) {
    return windows.restartAtMs
  }
  const index = eventIndexAt(windows, elapsedMs)
  const start = windows.starts[index] ?? 0
  const end = windows.ends[index] ?? windows.durationMs
  const timeline = events[index]?.streamTimeline
  if (timeline) {
    const reveal = nextRevealTime(timeline, elapsedMs - start) + start
    if (reveal > elapsedMs) {
      return Math.min(reveal, end)
    }
  }
  return end
}

/**
 * The simulation frame at `elapsedMs`: every event whose window has started is
 * applied in order, and the event playing right now reveals only the characters
 * the clock has already reached. Rebuilding from the initial snapshot is what
 * makes the reset total — no task, event, or scroll position can survive it.
 */
export function simulationStateAt(
  events: readonly SimulationEvent[],
  windows: SimulationWindows,
  elapsedMs: number,
): SimulationState {
  let state = initialSimulationState()

  for (let index = 0; index < events.length; index += 1) {
    const start = windows.starts[index]
    if (start === undefined || start > elapsedMs) {
      break
    }
    const event = events[index]
    if (!event) {
      break
    }
    const end = windows.ends[index] ?? start
    const timeline = event.streamTimeline
    if (!timeline || elapsedMs >= end) {
      state = applySimulationEvent(state, event)
      continue
    }
    const visible = revealedCharacterCount(timeline, elapsedMs - start)
    state = applySimulationEvent(state, {
      ...event,
      text: characterSlice(timeline, 0, visible),
      final: false,
    })
  }

  return state
}
