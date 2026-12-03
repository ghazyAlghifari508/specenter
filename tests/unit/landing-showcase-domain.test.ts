import { describe, expect, it } from 'vitest'
import {
  ACCEPTANCE_CRITERIA_DOCUMENT,
  PRODUCT_REQUIREMENTS_DOCUMENT,
} from '@/features/landing/artifacts/document-content'
import { buildDocumentLayout } from '@/features/landing/artifacts/document-streaming'
import { SHOWCASE_FEATURES, tasksForFeature } from '@/features/landing/artifacts/hierarchy'
import {
  applySimulationEvent,
  createAgentSimulationEvents,
  initialSimulationState,
  simulationColumns,
  simulationProgress,
  type SimulationBlock,
} from '@/features/landing/artifacts/agent-simulation'

describe('showcase planning documents', () => {
  it('keeps the PRD a short, structured expense excerpt with stable block ids', () => {
    const ids = PRODUCT_REQUIREMENTS_DOCUMENT.blocks.map((block) => block.id)
    expect(new Set(ids).size).toBe(ids.length)

    const characters = buildDocumentLayout(PRODUCT_REQUIREMENTS_DOCUMENT.blocks).total
    expect(characters).toBeGreaterThanOrEqual(850)
    expect(characters).toBeLessThanOrEqual(1050)

    const text = PRODUCT_REQUIREMENTS_DOCUMENT.blocks.map((block) => block.text).join(' ')
    expect(text.toLowerCase()).not.toContain('lorem ipsum')
    expect(text).toContain('Expense Tracker')
    expect(text).toContain('Recurring expenses')
    expect(text).toContain('Budget management')
    expect(text).toContain('filtered transaction exports')

    const topLevel = PRODUCT_REQUIREMENTS_DOCUMENT.blocks.filter((block) => block.kind === 'h2')
    expect(topLevel).toHaveLength(4)
  })

  it('derives acceptance criteria from the same expense domain at excerpt length', () => {
    const text = ACCEPTANCE_CRITERIA_DOCUMENT.blocks.map((block) => block.text).join(' ')
    const characters = buildDocumentLayout(ACCEPTANCE_CRITERIA_DOCUMENT.blocks).total
    expect(characters).toBeGreaterThanOrEqual(740)
    expect(characters).toBeLessThanOrEqual(900)

    expect(text).toContain('AC-1.1 — Create expense')
    expect(text).toContain('AC-1.2 — Recurring expenses')
    expect(text).toContain('AC-2.1 — Budget limits')
    expect(text).toContain('AC-3.1 — Spending summary')
    expect(text.toLowerCase()).not.toContain('lorem ipsum')
  })

  it('shares one character stream per document without structural gaps', () => {
    const blocks = PRODUCT_REQUIREMENTS_DOCUMENT.blocks
    const layout = buildDocumentLayout(blocks)
    const characters = blocks.flatMap((block) => [...block.text])

    expect(layout.total).toBe(characters.length)
    expect(layout.timeline.characters.join('')).toBe(characters.join(''))
    expect(layout.entries.map((entry) => entry.bound.end - entry.bound.start)).toEqual(
      blocks.map((block) => [...block.text].length),
    )
    expect(layout.entries[0]?.bound.start).toBe(0)
    expect(layout.entries.at(-1)?.bound.end).toBe(layout.total)
    expect(layout.timeline.characters.slice(0, 3).join('')).toBe('1. ')
    expect(layout.timeline.characters.at(-1)).toBe('.')

    // Every character becomes visible exactly once, in order, and the completed
    // reveal is the whole document.
    const times = layout.timeline.revealTimes
    expect(times).toHaveLength(layout.total)
    expect(times.every((time, index) => index === 0 || time > (times[index - 1] ?? 0))).toBe(true)
    expect(times[0]).toBeGreaterThan(0)
    expect(layout.durationMs).toBe(times.at(-1))
    expect(layout.restartAtMs).toBe(layout.durationMs + 2400)
  })
})

describe('coding agent simulation', () => {
  const events = createAgentSimulationEvents()

  it('covers every shared showcase task exactly once', () => {
    const expected = SHOWCASE_FEATURES.flatMap((feature) =>
      tasksForFeature(feature.id).map((task) => task.id),
    )
    const known = new Set(expected)
    expect(expected).toHaveLength(11)
    expect(initialSimulationState().tasks).toHaveLength(11)
    expect(new Set(initialSimulationState().tasks.map((task) => task.id))).toEqual(known)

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
      final.timeline.some(
        (block) =>
          block.kind === 'text' &&
          block.role === 'assistant' &&
          block.content.includes('AC-1.1 requires a positive amount'),
      ),
    ).toBe(true)
  })

  it('renders conversation events in the order they happened', () => {
    let state = initialSimulationState()
    let rendered: string[] = []

    for (const event of events) {
      state = applySimulationEvent(state, event)
      const signature = state.timeline.map((block) => `${block.id}:${block.kind}`)
      // Previously rendered blocks keep their identity and position; new
      // content is only ever appended.
      expect(signature.slice(0, rendered.length)).toEqual(rendered)
      rendered = signature
    }

    const firstAssistant = state.timeline.findIndex(
      (block) => block.kind === 'text' && block.role === 'assistant',
    )
    const readPositions = state.timeline.flatMap((block, index) =>
      block.kind === 'tool' && block.call.tool === 'read' ? [index] : [],
    )
    expect(readPositions).toHaveLength(2)
    expect(readPositions.every((index) => index < firstAssistant)).toBe(true)

    // A verification failure is always followed by the retry narration, and the
    // failed check itself renders before the agent explains it.
    const failedVerification = state.timeline.findIndex(
      (block) => block.kind === 'verification' && !block.verification.ok,
    )
    const failureText = state.timeline.findIndex(
      (block) => block.kind === 'text' && block.content.includes('Validation failed'),
    )
    expect(failedVerification).toBeGreaterThan(-1)
    expect(failureText).toBeGreaterThan(failedVerification)
    expect(failureText).toBeGreaterThan(readPositions[1] ?? 0)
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
    const formToolCalls = state.timeline.filter(
      (block): block is Extract<SimulationBlock, { kind: 'tool' }> =>
        block.kind === 'tool' && block.call.taskId === 'task-expense-form',
    )
    expect(formToolCalls.map((block) => block.call.tool)).toEqual(['create', 'edit'])

    const failure = formEvents.find((event) => event.kind === 'task-failed')
    const failedCheck = formEvents.find((event) => event.verification && !event.verification.ok)
    expect(failure?.status.state).toBe('error')
    expect(failedCheck?.verification?.lines.join('\n')).toContain(
      'Expected: zero amounts are rejected',
    )

    const failedHold = events.find((event) => event.kind === 'task-failed')?.hold ?? 0
    expect(failedHold).toBeGreaterThanOrEqual(1200)
  })

  it('keeps agent activity, verification and kanban state on one event stream', () => {
    let state = initialSimulationState()
    for (const event of events) {
      state = applySimulationEvent(state, event)
    }

    expect(state.timeline.some((block) => block.kind === 'text' && block.role === 'user')).toBe(
      true,
    )
    expect(
      state.timeline.some((block) => block.kind === 'text' && block.role === 'assistant'),
    ).toBe(true)
    expect(
      state.timeline.some((block) => block.kind === 'tool' && block.call.tool === 'read'),
    ).toBe(true)
    const fileOperations = state.timeline.filter(
      (block): block is Extract<SimulationBlock, { kind: 'tool' }> =>
        block.kind === 'tool' && (block.call.tool === 'create' || block.call.tool === 'edit'),
    )
    expect(fileOperations.length).toBeGreaterThanOrEqual(8)

    const lastVerification = state.timeline.filter((block) => block.kind === 'verification').at(-1)
    expect(lastVerification?.kind === 'verification' && lastVerification.verification.ok).toBe(true)

    const columns = simulationColumns(state)
    expect(columns.map((column) => column.status)).toEqual([
      'pending',
      'in_progress',
      'completed',
      'failed',
    ])
    expect(columns[0]?.tasks).toHaveLength(0)
    expect(columns[2]?.tasks).toHaveLength(11)

    expect(simulationProgress(state)).toEqual({ completed: 11, total: 11 })
  })

  it('keeps the visible activity dense instead of replaying every internal step', () => {
    const final = events.reduce(applySimulationEvent, initialSimulationState())
    const toolCalls = final.timeline.filter(
      (block): block is Extract<SimulationBlock, { kind: 'tool' }> => block.kind === 'tool',
    )
    expect(toolCalls.length).toBeLessThanOrEqual(14)
    for (const call of toolCalls) {
      expect(call.call.status).not.toBe('running')
    }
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
