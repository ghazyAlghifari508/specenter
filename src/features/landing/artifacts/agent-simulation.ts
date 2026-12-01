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

export interface SimulationMessage {
  readonly id: string
  readonly role: 'user' | 'assistant'
  readonly text: string
}

export interface SimulationActivity {
  readonly id: string
  /** Tool identifier, e.g. `read`, `task.list`, `edit`. */
  readonly tool: string
  readonly target: string
  readonly detail?: string
  readonly status: 'running' | 'success' | 'error'
  readonly taskId?: string
}

export type SimulationFileStatus = 'added' | 'modified' | 'deleted'

export interface SimulationFileChange {
  readonly id: string
  readonly path: string
  readonly status: SimulationFileStatus
  readonly additions: number
  readonly deletions: number
  readonly taskId?: string
}

export interface SimulationVerification {
  readonly id: string
  readonly label: string
  readonly ok: boolean
  readonly lines: readonly string[]
  readonly taskId?: string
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
  readonly text?: string
  readonly message?: {
    readonly id: string
    readonly role: 'user' | 'assistant'
  }
  readonly activity?: {
    readonly tool: string
    readonly target: string
    readonly detail?: string
    readonly status: 'running' | 'success' | 'error'
  }
  readonly fileChange?: {
    readonly path: string
    readonly status: SimulationFileStatus
    readonly additions: number
    readonly deletions: number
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
  readonly messages: readonly SimulationMessage[]
  readonly activities: readonly SimulationActivity[]
  readonly fileChanges: readonly SimulationFileChange[]
  readonly verification: SimulationVerification | null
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
    messages: [],
    activities: [],
    fileChanges: [],
    verification: null,
    status: { label: 'Waiting for implementation instruction', state: 'working' },
  }
}

function statusFor(event: SimulationEvent, state: SimulationState): SimulationStatus {
  const task = event.taskId
    ? state.tasks.find((candidate) => candidate.id === event.taskId)
    : undefined
  switch (event.kind) {
    case 'document-read':
      return {
        label: 'Reading planning documents',
        detail: event.activity?.target,
        state: 'working',
      }
    case 'task-start':
      return { label: `Implementing ${task?.title ?? 'task'}`, state: 'working' }
    case 'file-change':
      return {
        label: 'Editing implementation files',
        detail: event.fileChange?.path ?? event.activity?.target,
        state: 'working',
      }
    case 'verification':
      return {
        label: event.verification?.ok ? 'Verifying acceptance criteria' : 'Running verification',
        detail: event.verification?.label,
        state: 'working',
      }
    case 'task-failed':
      return { label: `Verification failed for ${task?.title ?? 'task'}`, state: 'error' }
    case 'task-retry':
      return { label: `Retrying ${task?.title ?? 'task'}`, detail: 'AC-1.1', state: 'working' }
    case 'task-completed':
      return event.activity?.target === 'All 11 implementation tasks verified'
        ? { label: 'All 11 implementation tasks verified', state: 'done' }
        : { label: `Completed ${task?.title ?? 'task'}`, state: 'working' }
    case 'agent-message':
      return state.status
  }
}

export function applySimulationEvent(
  state: SimulationState,
  event: SimulationEvent,
): SimulationState {
  const tasks = event.taskId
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

  let messages = state.messages
  if (event.kind === 'agent-message' && event.message && event.text) {
    const existing = messages.find((message) => message.id === event.message?.id)
    messages = existing
      ? messages.map((message) =>
          message.id === event.message?.id
            ? { ...message, text: message.text + event.text }
            : message,
        )
      : [...messages, { id: event.message.id, role: event.message.role, text: event.text }]
  }

  const activities =
    event.activity && event.kind !== 'agent-message'
      ? [
          ...state.activities.map((activity) =>
            activity.status === 'running' && activity.taskId === event.taskId
              ? { ...activity, status: 'success' as const }
              : activity,
          ),
          {
            id: event.id,
            taskId: event.taskId,
            ...event.activity,
          },
        ]
      : state.activities

  return {
    tasks,
    messages,
    activities,
    fileChanges: event.fileChange
      ? [...state.fileChanges, { id: event.id, taskId: event.taskId, ...event.fileChange }]
      : state.fileChanges,
    verification: event.verification
      ? { id: event.id, taskId: event.taskId, ...event.verification }
      : state.verification,
    status: statusFor(event, state),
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

const ASSISTANT_TEXT =
  "I've reviewed the product requirements, acceptance criteria, and eleven implementation tasks. I'll begin with the expense data model and category relationships, then implement the expense API and entry interface. Budget calculations and reports will use the same expense records to keep financial totals consistent."

const RETRY_TEXT =
  "AC-1.1 requires a positive amount before an expense can be saved. I'll update the form validation and repeat the affected verification checks before completing this task."

const FINAL_TEXT =
  'The planned implementation tasks are complete in this example. Expense validation, recurring transactions, budget calculations, report totals, and export behavior have been verified against the associated acceptance criteria.'

const USER_INSTRUCTION =
  'Implement Expense Tracker using the Specenter planning documents and implementation tasks. Verify the relevant acceptance criteria and keep task progress synchronized.'

function chunkedMessage(
  startId: number,
  messageId: string,
  text: string,
  hold = 78,
): SimulationEvent[] {
  const words = text.split(/\s+/).filter(Boolean)
  const events: SimulationEvent[] = []
  let index = 0
  let chunk = 0
  while (index < words.length) {
    const size = 3 + ((chunk + words.length) % 2)
    const slice = words.slice(index, index + size)
    index += size
    const last = index >= words.length
    events.push({
      id: `event-${startId + chunk}`,
      kind: 'agent-message',
      hold: last ? 700 : hold,
      message: { id: messageId, role: 'assistant' },
      text: slice.join(' ') + (last ? '' : ' '),
    })
    chunk += 1
  }
  return events
}

/**
 * The full ordered scenario: read the plan, implement the shared tasks, fail
 * and recover the expense form, then report completion.
 */
export function createAgentSimulationEvents(): readonly SimulationEvent[] {
  const events: SimulationEvent[] = []
  const nextId = () => `e${events.length + 1}`
  const push = (event: Omit<SimulationEvent, 'id'>) => {
    events.push({ id: nextId(), ...event })
  }

  push({
    kind: 'agent-message',
    hold: 1400,
    message: { id: 'user-instruction', role: 'user' },
    text: USER_INSTRUCTION,
  })
  push({
    kind: 'document-read',
    hold: 750,
    activity: { tool: 'read', target: 'prd.md', status: 'success' },
    text: 'Read prd.md',
  })
  push({
    kind: 'document-read',
    hold: 750,
    activity: { tool: 'read', target: 'ac.md', status: 'success' },
    text: 'Read ac.md',
  })
  push({
    kind: 'document-read',
    hold: 900,
    activity: { tool: 'task.list', target: '11 implementation tasks', status: 'success' },
  })
  events.push(...chunkedMessage(events.length + 1, 'plan', ASSISTANT_TEXT))

  const taskEvents: Array<{
    taskId: string
    title: string
    startHold?: number
    file: { path: string; status: SimulationFileStatus; additions: number; deletions: number }
    verify: { label: string; lines: string[] }
    message?: string
  }> = [
    {
      taskId: 'task-expense-model',
      title: 'Define expense model',
      file: { path: 'src/domain/expense.ts', status: 'added', additions: 38, deletions: 0 },
      verify: {
        label: 'Expense model verification',
        lines: [
          'Expense schema created',
          'Monetary precision set to two decimals',
          'Category relationship validated',
          'Account ownership constraint enforced',
        ],
      },
      message:
        'Expense model verified. Category assignment and the expense API can now share the same monetary precision.',
    },
    {
      taskId: 'task-expense-categories',
      title: 'Category assignment',
      file: {
        path: 'src/domain/category.ts',
        status: 'modified',
        additions: 26,
        deletions: 4,
      },
      verify: {
        label: 'Category assignment verification',
        lines: ['Default and custom categories resolved', 'Reassignment rule enforced'],
      },
    },
    {
      taskId: 'task-expense-api',
      title: 'Implement expense API',
      file: {
        path: 'src/server/expenses.ts',
        status: 'added',
        additions: 86,
        deletions: 0,
      },
      verify: {
        label: 'Expense API verification',
        lines: ['Create, update and delete covered', 'Spending totals recalculated'],
      },
      message: 'The expense API is verified. Beginning the expense entry interface.',
    },
    {
      taskId: 'task-expense-form',
      title: 'Build expense form',
      file: {
        path: 'src/features/expenses/expense-form.tsx',
        status: 'added',
        additions: 132,
        deletions: 0,
      },
      verify: {
        label: 'Expense form validation',
        lines: [
          'Expected: zero amounts are rejected',
          'Actual: zero amount accepted',
          'Verification failed',
        ],
      },
      startHold: 900,
    },
  ]

  const startTask = (task: (typeof taskEvents)[number]) => {
    push({
      kind: 'task-start',
      hold: task.startHold ?? 650,
      taskId: task.taskId,
      activity: { tool: 'edit', target: task.title, status: 'running' },
    })
    push({
      kind: 'file-change',
      hold: 900,
      taskId: task.taskId,
      fileChange: task.file,
      activity: {
        tool: task.file.status === 'added' ? 'create' : 'edit',
        target: task.file.path,
        detail: `+${task.file.additions} −${task.file.deletions}`,
        status: 'success',
      },
    })
  }

  for (const task of taskEvents) {
    startTask(task)
    if (task.taskId === 'task-expense-model') {
      for (const target of [
        'Define monetary precision',
        'Define category relationship',
        'Verify account ownership constraints',
      ]) {
        push({
          kind: 'file-change',
          hold: 560,
          taskId: task.taskId,
          activity: {
            tool: target.startsWith('Verify') ? 'verify' : 'edit',
            target,
            status: 'success',
          },
        })
      }
    }
    push({
      kind: 'verification',
      hold: 900,
      taskId: task.taskId,
      verification: {
        label: task.verify.label,
        ok: task.taskId !== 'task-expense-form',
        lines: task.verify.lines,
      },
      activity: {
        tool: 'verify',
        target: task.verify.label,
        status: task.taskId === 'task-expense-form' ? 'error' : 'success',
      },
    })
    if (task.taskId === 'task-expense-form') {
      const failureText =
        'Expense form verification failed. The amount field currently accepts a zero value, which violates AC-1.1.'
      events.push(...chunkedMessage(events.length + 1, 'failure', failureText, 70))
      push({
        kind: 'task-failed',
        hold: 2200,
        taskId: task.taskId,
        verification: {
          label: task.verify.label,
          ok: false,
          lines: task.verify.lines,
        },
        activity: { tool: 'verify', target: task.verify.label, status: 'error' },
      })
      events.push(...chunkedMessage(events.length + 1, 'retry', RETRY_TEXT, 70))
      push({
        kind: 'task-retry',
        hold: 700,
        taskId: task.taskId,
        activity: { tool: 'edit', target: 'Update amount validation', status: 'running' },
      })
      push({
        kind: 'file-change',
        hold: 900,
        taskId: task.taskId,
        fileChange: {
          path: 'src/features/expenses/expense-form.tsx',
          status: 'modified',
          additions: 9,
          deletions: 3,
        },
        activity: {
          tool: 'edit',
          target: 'Reject zero and invalid decimal values',
          detail: '+9 −3',
          status: 'success',
        },
      })
      push({
        kind: 'verification',
        hold: 900,
        taskId: task.taskId,
        verification: {
          label: 'Expense form validation',
          ok: true,
          lines: ['Zero amounts rejected', 'Decimal precision enforced', 'Verification passed'],
        },
        activity: { tool: 'verify', target: 'Expense form validation', status: 'success' },
      })
    }
    push({
      kind: 'task-completed',
      hold: 800,
      taskId: task.taskId,
      activity: { tool: 'check', target: `${task.title} completed`, status: 'success' },
    })
    if (task.message) {
      events.push(...chunkedMessage(events.length + 1, `note-${task.taskId}`, task.message, 70))
    }
  }

  const remaining: Array<{
    taskId: string
    title: string
    file: { path: string; status: SimulationFileStatus; additions: number; deletions: number }
    verify: { label: string; lines: string[] }
    note?: string
  }> = [
    {
      taskId: 'task-expense-recurrence',
      title: 'Recurrence rules',
      file: { path: 'src/server/recurrence.ts', status: 'added', additions: 74, deletions: 0 },
      verify: {
        label: 'Recurrence verification',
        lines: ['Weekly and monthly intervals scheduled', 'Duplicate occurrences prevented'],
      },
      note: 'Implementing recurrence rules and preventing duplicate scheduled expense records.',
    },
    {
      taskId: 'task-budget-model',
      title: 'Define budget schema',
      file: { path: 'src/domain/budget.ts', status: 'added', additions: 42, deletions: 0 },
      verify: {
        label: 'Budget schema verification',
        lines: ['Category and month uniqueness enforced', 'Spending limit requires positive value'],
      },
    },
    {
      taskId: 'task-budget-validation',
      title: 'Budget validation',
      file: { path: 'src/server/budget-limits.ts', status: 'added', additions: 58, deletions: 0 },
      verify: {
        label: 'Budget calculation verification',
        lines: ['Remaining budget matches expense totals', 'Expense edits recalculate limits'],
      },
      note: 'Updating monthly budget calculations against recorded expense totals.',
    },
    {
      taskId: 'task-budget-notifications',
      title: 'Notification behavior',
      file: {
        path: 'src/server/budget-notifications.ts',
        status: 'added',
        additions: 47,
        deletions: 0,
      },
      verify: {
        label: 'Notification verification',
        lines: ['Threshold notification sent once', 'Unchanged state does not repeat'],
      },
    },
    {
      taskId: 'task-report-queries',
      title: 'Aggregation queries',
      file: { path: 'src/server/reports.ts', status: 'added', additions: 91, deletions: 0 },
      verify: {
        label: 'Spending aggregation verification',
        lines: ['Summary matches eligible expenses', 'Date range totals reconciled'],
      },
      note: 'Verifying category report totals against the overall spending summary.',
    },
    {
      taskId: 'task-report-interface',
      title: 'Category report UI',
      file: {
        path: 'src/features/reports/category-report.tsx',
        status: 'added',
        additions: 68,
        deletions: 0,
      },
      verify: {
        label: 'Category report verification',
        lines: ['Category subtotals reconcile', 'Empty range shows an empty state'],
      },
    },
    {
      taskId: 'task-report-export',
      title: 'Export handler',
      file: { path: 'src/server/report-export.ts', status: 'added', additions: 55, deletions: 0 },
      verify: {
        label: 'Export verification',
        lines: ['Active filters applied', 'Account ownership enforced'],
      },
      note: 'Implementing export behavior using the active date and category filters.',
    },
  ]

  for (const task of remaining) {
    if (task.note) {
      events.push(...chunkedMessage(events.length + 1, `note-${task.taskId}`, task.note, 70))
    }
    push({
      kind: 'task-start',
      hold: 620,
      taskId: task.taskId,
      activity: { tool: 'edit', target: task.title, status: 'running' },
    })
    push({
      kind: 'file-change',
      hold: 820,
      taskId: task.taskId,
      fileChange: task.file,
      activity: {
        tool: task.file.status === 'added' ? 'create' : 'edit',
        target: task.file.path,
        detail: `+${task.file.additions} −${task.file.deletions}`,
        status: 'success',
      },
    })
    push({
      kind: 'verification',
      hold: 820,
      taskId: task.taskId,
      verification: { ...task.verify, ok: true },
      activity: { tool: 'verify', target: task.verify.label, status: 'success' },
    })
    push({
      kind: 'task-completed',
      hold: 760,
      taskId: task.taskId,
      activity: { tool: 'check', target: `${task.title} completed`, status: 'success' },
    })
  }

  events.push(...chunkedMessage(events.length + 1, 'summary', FINAL_TEXT, 80))
  push({
    kind: 'task-completed',
    hold: 5200,
    activity: {
      tool: 'check',
      target: 'All 11 implementation tasks verified',
      status: 'success',
    },
    text: 'All 11 implementation tasks verified.',
  })

  return events
}
