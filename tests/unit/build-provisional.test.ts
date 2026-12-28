import { describe, expect, it } from 'vitest'
import { provisionalBuildPlanFromPartial } from '@/server/ai/build-generation'
import {
  boundBuildProvisional,
  type BuildProvisionalDocument,
} from '@/features/tasks/domain/generation/provisional-plan'
import { validateAndBuildBuildPlan } from '@/features/tasks/domain/generation/build-plan'
import { AcceptanceCriterionSchema } from '@/schemas/ac'

const featureNodes = [
  { id: 'root', kind: 'project' as const, parentId: null, title: 'LedgerLeaf' },
  { id: 'mod_tx', kind: 'module' as const, parentId: 'root', title: 'Transactions' },
  { id: 'feat_add', kind: 'feature' as const, parentId: 'mod_tx', title: 'Record expense' },
  {
    id: 'sub_form',
    kind: 'subfeature' as const,
    parentId: 'feat_add',
    title: 'Enter expense details',
  },
]

const criterion = AcceptanceCriterionSchema.parse({
  id: 'AC-001',
  displayId: 'AC-001',
  projectId: 'proj_build',
  featureId: 'feat_add',
  moduleTitle: 'Transactions',
  sourceRequirementIds: ['sec_overview'],
  title: 'Record an expense',
  givenText: 'The ledger is open.',
  whenText: 'The user records an expense.',
  thenText: 'The expense is saved.',
  createdAt: '2026-12-25T00:00:00.000Z',
  updatedAt: '2026-12-25T00:00:00.000Z',
})

const source = {
  projectId: 'proj_build',
  featureNodes,
  requirements: [{ id: 'sec_overview', text: 'Overview' }],
  criteria: [criterion],
  designScreens: [],
}

const phases = [
  { key: 'p1', title: 'Foundation' },
  { key: 'p2', title: 'Expense workflows' },
]

function task(key: string, phaseKey: string, dependsOn: string[] = [], overrides = {}) {
  return {
    key,
    phaseKey,
    title: `Task ${key}`,
    objective: 'Deliver the described implementation outcome for this project.',
    implementationScope: ['Implement the task scope'],
    verificationRequirements: ['Verify the task outcome'],
    featureIds: [],
    subfeatureIds: [],
    requirementIds: [],
    criterionIds: [],
    designScreenIds: [],
    dependsOn,
    ...overrides,
  }
}

const generatedAt = '2026-12-25T00:00:00.000Z'

describe('provisional Build plan extraction', () => {
  it('keeps validated phases and tasks whose dependencies are satisfied', () => {
    const provisional = provisionalBuildPlanFromPartial(
      {
        summary: 'Build the ledger in two phases.',
        phases,
        tasks: [
          task('t1', 'p1'),
          task('t2', 'p2', ['t1'], {
            featureIds: ['feat_add'],
            subfeatureIds: ['sub_form', 'invented_subfeature'],
            criterionIds: ['AC-001', 'display-id-not-canonical'],
            designScreenIds: ['invented_screen'],
          }),
          task('t3', 'p2', ['missing_dependency']),
          task('t4', 'p1', [], { featureIds: ['invented_feature'] }),
          task('t5', 'p2', ['t2']),
        ],
      },
      source,
      generatedAt,
    )
    if (!provisional) throw new Error('Expected a provisional Build plan.')
    expect(provisional.summary).toBe('Build the ledger in two phases.')
    expect(provisional.phases.map((phase) => phase.title)).toEqual([
      'Foundation',
      'Expense workflows',
    ])
    expect(provisional.tasks.map((item) => item.displayId)).toEqual([
      'T-001',
      'T-002',
      'T-003',
      'T-004',
    ])
    expect(provisional.tasks.map((item) => item.title)).toEqual([
      'Task t1',
      'Task t2',
      'Task t4',
      'Task t5',
    ])
    const t2 = provisional.tasks[1]
    if (!t2) throw new Error('Expected the second task.')
    expect(t2.prerequisiteTaskIds).toEqual([provisional.tasks[0]?.id])
    expect(t2.status).toBe('To do')
    // Unknown provider references are filtered exactly like final acceptance;
    // valid subfeatures imply their owning feature.
    expect(t2.featureIds).toEqual(['feat_add'])
    expect(t2.subfeatureIds).toEqual(['sub_form'])
    expect(t2.sourceCriterionIds).toEqual(['AC-001'])
    expect(provisional.tasks[2]?.featureIds).toEqual([])
  })

  it('keeps identities stable as more tasks stream in', () => {
    const first = provisionalBuildPlanFromPartial(
      { summary: 'Plan', phases, tasks: [task('t1', 'p1'), task('t2', 'p1', ['t1'])] },
      source,
      generatedAt,
    )
    const second = provisionalBuildPlanFromPartial(
      {
        summary: 'Plan',
        phases,
        tasks: [task('t1', 'p1'), task('t2', 'p1', ['t1']), task('t3', 'p2')],
      },
      source,
      generatedAt,
    )
    if (!first || !second) throw new Error('Expected provisional plans.')
    expect(second.tasks.slice(0, 2).map((item) => item.id)).toEqual(
      first.tasks.map((item) => item.id),
    )
  })

  it('stops at an incomplete phase and drops tasks that reference it', () => {
    const provisional = provisionalBuildPlanFromPartial(
      {
        summary: 'Plan',
        phases: [phases[0], { key: 'p2' }],
        tasks: [task('t1', 'p1'), task('t2', 'p2')],
      },
      source,
      generatedAt,
    )
    if (!provisional) throw new Error('Expected a provisional Build plan.')
    expect(provisional.phases.map((phase) => phase.title)).toEqual(['Foundation'])
    expect(provisional.tasks.map((item) => item.title)).toEqual(['Task t1'])
  })

  it('returns null when no phase or task is valid', () => {
    expect(
      provisionalBuildPlanFromPartial({ phases: [], tasks: [] }, source, generatedAt),
    ).toBeNull()
    expect(
      provisionalBuildPlanFromPartial(
        { summary: 'Plan', phases, tasks: [task('t1', 'p1', ['unknown'])] },
        source,
        generatedAt,
      ),
    ).toBeNull()
    expect(provisionalBuildPlanFromPartial(null, source, generatedAt)).toBeNull()
  })

  it('bounds the preview and preserves dependency closure when trimming', () => {
    const tasks = Array.from({ length: 60 }, (_, index) =>
      task(`t${index}`, index % 2 === 0 ? 'p1' : 'p2', index === 0 ? [] : [`t${index - 1}`], {
        objective: 'A long implementation objective. '.repeat(100),
      }),
    )
    const built = validateAndBuildBuildPlan(
      { summary: 'Large plan', phases, tasks },
      source,
      generatedAt,
    )
    if (!built.ok) throw new Error(`Expected a valid plan: ${built.errors.join(' ')}`)
    const document: BuildProvisionalDocument = {
      summary: 'Large plan',
      phases: built.plan.phases,
      tasks: built.plan.tasks,
      updatedAt: generatedAt,
    }
    const bounded = boundBuildProvisional(document)
    if (!bounded) throw new Error('Expected a bounded Build preview.')
    expect(bounded.tasks.length).toBeLessThan(60)
    expect(new TextEncoder().encode(JSON.stringify(bounded)).byteLength).toBeLessThanOrEqual(
      64 * 1024,
    )
    const ids = new Set(bounded.tasks.map((item) => item.id))
    for (const item of bounded.tasks) {
      expect(item.prerequisiteTaskIds.every((dependency) => ids.has(dependency))).toBe(true)
    }
  })
})
