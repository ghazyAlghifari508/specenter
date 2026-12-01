import { describe, expect, it } from 'vitest'
import {
  ACCEPTANCE_CRITERIA_DOCUMENT,
  PRODUCT_REQUIREMENTS_DOCUMENT,
  countDocumentWords,
  documentWords,
} from '@/features/landing/artifacts/document-content'
import { buildDocumentLayout } from '@/features/landing/artifacts/document-streaming'
import { SHOWCASE_FEATURES, tasksForFeature } from '@/features/landing/artifacts/hierarchy'
import {
  applySimulationEvent,
  createAgentSimulationEvents,
  initialSimulationState,
  simulationColumns,
  simulationProgress,
} from '@/features/landing/artifacts/agent-simulation'

describe('showcase planning documents', () => {
  it('keeps the PRD substantive and structured with stable block ids', () => {
    const ids = PRODUCT_REQUIREMENTS_DOCUMENT.blocks.map((block) => block.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(
      PRODUCT_REQUIREMENTS_DOCUMENT.blocks.reduce(
        (total, block) => total + documentWords(block.text).length,
        0,
      ),
    ).toBeGreaterThanOrEqual(350)
    expect(countDocumentWords(PRODUCT_REQUIREMENTS_DOCUMENT)).toBeGreaterThanOrEqual(350)

    const text = PRODUCT_REQUIREMENTS_DOCUMENT.blocks.map((block) => block.text).join(' ')
    expect(text.toLowerCase()).not.toContain('lorem ipsum')
    expect(text).toContain('Expense Tracker')
    expect(text).toContain('Monthly budget')
    expect(text).toContain('Export report')

    const topLevel = PRODUCT_REQUIREMENTS_DOCUMENT.blocks.filter((block) => block.kind === 'h2')
    expect(topLevel).toHaveLength(5)
  })

  it('derives acceptance criteria from the same expense domain', () => {
    const text = ACCEPTANCE_CRITERIA_DOCUMENT.blocks.map((block) => block.text).join(' ')
    expect(countDocumentWords(ACCEPTANCE_CRITERIA_DOCUMENT)).toBeGreaterThanOrEqual(350)
    expect(text).toContain('AC-1.1 — Create expense')
    expect(text).toContain('AC-2.2 — Budget limits')
    expect(text).toContain('AC-3.3 — Export report')
    expect(text).toContain('Definition of done')
    expect(text.toLowerCase()).not.toContain('lorem ipsum')
  })

  it('shares one word stream per document without structural gaps', () => {
    const total = countDocumentWords(PRODUCT_REQUIREMENTS_DOCUMENT)
    const words = PRODUCT_REQUIREMENTS_DOCUMENT.blocks.flatMap((block) => documentWords(block.text))
    const layout = buildDocumentLayout(PRODUCT_REQUIREMENTS_DOCUMENT.blocks)
    expect(words).toHaveLength(total)
    expect(layout.total).toBe(total)
    expect(layout.entries.map((entry) => entry.end - entry.start)).toEqual(
      PRODUCT_REQUIREMENTS_DOCUMENT.blocks.map((block) => documentWords(block.text).length),
    )
    expect(layout.entries[0]?.start).toBe(0)
    expect(layout.entries.at(-1)?.end).toBe(total)
    expect(words.slice(0, 3)).toEqual(['1.', 'Product', 'overview'])
    expect(words.at(-1)).toBe('accounts.')
  })
})

describe('coding agent simulation', () => {
  const events = createAgentSimulationEvents()

  it('covers every shared showcase task exactly once', () => {
    const expected = SHOWCASE_FEATURES.flatMap((feature) =>
      tasksForFeature(feature.id).map((task) => task.id),
    )
    const known = new Set(
      SHOWCASE_FEATURES.flatMap((feature) => tasksForFeature(feature.id).map((task) => task.id)),
    )
    expect(expected).toHaveLength(11)
    expect(initialSimulationState().tasks).toHaveLength(11)
    expect(new Set(initialSimulationState().tasks.map((task) => task.id))).toEqual(
      new Set(expected),
    )

    for (const event of events) {
      if (!event.taskId) continue
      expect(known.has(event.taskId)).toBe(true)
    }
  })

  it('starts every task pending and finishes every task completed', () => {
    const initial = initialSimulationState()
    expect(initial.tasks.every((task) => task.status === 'pending')).toBe(true)
    expect(simulationProgress(initial)).toEqual({ completed: 0, total: 11 })

    const final = events.reduce(applySimulationEvent, initial)
    expect(final.tasks.every((task) => task.status === 'completed')).toBe(true)
    expect(simulationProgress(final)).toEqual({ completed: 11, total: 11 })
    expect(final.status).toEqual({ label: 'All 11 implementation tasks verified', state: 'done' })
    expect(
      final.messages.some(
        (message) =>
          message.role === 'assistant' &&
          message.text.includes(
            'The amount field currently accepts a zero value, which violates AC-1.1.',
          ),
      ),
    ).toBe(true)
  })

  it('recovers the expense form task through a failed verification without duplicating it', () => {
    const statuses: string[] = []
    let state = initialSimulationState()
    for (const event of events) {
      state = applySimulationEvent(state, event)
      if (event.taskId === 'task-expense-form') {
        const task = state.tasks.find((candidate) => candidate.id === 'task-expense-form')
        statuses.push(task?.status ?? 'missing')
      }
    }

    expect(statuses).toContain('in_progress')
    expect(statuses).toContain('failed')
    expect(state.tasks.filter((task) => task.id === 'task-expense-form')).toHaveLength(1)

    const formEvents = events.filter((event) => event.taskId === 'task-expense-form')
    const kinds = formEvents.map((event) => event.kind)
    expect(kinds).toEqual(
      expect.arrayContaining(['task-start', 'task-failed', 'task-retry', 'task-completed']),
    )
    expect(kinds.indexOf('task-failed')).toBeLessThan(kinds.indexOf('task-retry'))
    expect(kinds.indexOf('task-retry')).toBeLessThan(kinds.indexOf('task-completed'))
    const formChanges = state.fileChanges.filter((change) => change.taskId === 'task-expense-form')
    expect(formChanges).toHaveLength(2)
    expect(formChanges.at(-1)?.status).toBe('modified')

    const failure = formEvents.find((event) => event.kind === 'task-failed')
    expect(failure?.verification?.ok).toBe(false)
    expect(failure?.verification?.lines.join('\n')).toContain('Expected: zero amounts are rejected')

    const failedHold = events.find((event) => event.kind === 'task-failed')?.hold ?? 0
    expect(failedHold).toBeGreaterThanOrEqual(1200)
  })

  it('keeps agent activity, verification and kanban state on one event stream', () => {
    let state = initialSimulationState()
    for (const event of events) {
      state = applySimulationEvent(state, event)
    }

    expect(state.messages.some((message) => message.role === 'user')).toBe(true)
    expect(state.messages.some((message) => message.role === 'assistant')).toBe(true)
    expect(state.activities.some((activity) => activity.tool === 'read')).toBe(true)
    expect(state.fileChanges.length).toBeGreaterThan(5)
    expect(state.verification?.ok).toBe(true)

    const columns = simulationColumns(state)
    expect(columns.map((column) => column.status)).toEqual([
      'pending',
      'in_progress',
      'completed',
      'failed',
    ])
    expect(columns[0]?.tasks).toHaveLength(0)
    expect(columns[2]?.tasks).toHaveLength(11)

    const progress = simulationProgress(state)
    expect(progress.completed).toBe(11)
    expect(state.messages.every((message) => message.text.length > 0)).toBe(true)
  })

  it('uses professional agent copy without placeholder phrases', () => {
    const transcript = events
      .filter((event) => event.kind === 'agent-message')
      .map((event) => event.text ?? '')
      .join(' ')
    for (const banned of ['Thinking hard', 'Working magic', 'Almost there', 'amazing']) {
      expect(transcript).not.toContain(banned)
    }
    expect(transcript).toContain('AC-1.1')
  })
})
