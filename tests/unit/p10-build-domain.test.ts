import { describe, expect, it } from 'vitest'
import {
  validateAndBuildBuildPlan,
  validateCanonicalBuildTasks,
  type BuildPlanValidationSource,
} from '@/features/tasks/domain/generation/build-plan'
import {
  BUILD_MAX_MODEL_TASKS,
  type BuildModelPlan,
} from '@/features/tasks/domain/generation/model-plan'
import { AcceptanceCriterionSchema } from '@/schemas/ac'
import type { ImplementationTask } from '@/schemas/task'
import { buildSourceNeedsReview } from '@/features/tasks/domain/content-revision'

const NOW = '2026-12-21T10:00:00.000Z'

const criterion = AcceptanceCriterionSchema.parse({
  id: 'ac_1',
  displayId: 'AC-001',
  projectId: 'proj_p10',
  featureId: 'feat_1',
  moduleTitle: 'Plots',
  sourceRequirementIds: ['req_1'],
  title: 'Reject an invalid plot size',
  givenText: 'The plot form is open.',
  whenText: 'The size is not positive.',
  thenText: 'The form shows a validation error.',
  createdAt: NOW,
  updatedAt: NOW,
})

function source(overrides: Partial<BuildPlanValidationSource> = {}): BuildPlanValidationSource {
  return {
    projectId: 'proj_p10',
    featureNodes: [
      { id: 'proj_p10', kind: 'project', parentId: null, title: 'Garden' },
      { id: 'mod_1', kind: 'module', parentId: 'proj_p10', title: 'Plots' },
      { id: 'feat_1', kind: 'feature', parentId: 'mod_1', title: 'Plot management' },
      { id: 'sub_1', kind: 'subfeature', parentId: 'feat_1', title: 'Add plot' },
    ],
    requirements: [
      { id: 'req_1', text: 'Plot requirements' },
      { id: 'req_2', text: 'Harvest requirements' },
    ],
    criteria: [criterion],
    designScreens: [
      {
        id: 'screen_1',
        name: 'Garden dashboard',
        featureIds: ['feat_1'],
        acceptanceCriterionIds: ['ac_1'],
      },
    ],
    designVersionId: 'designver_p10_1',
    ...overrides,
  }
}

function model(overrides: Partial<BuildModelPlan> = {}): BuildModelPlan {
  return {
    summary: 'Implement the garden planning workflow.',
    phases: [
      { key: 'foundation', title: 'Foundation' },
      { key: 'plots', title: 'Plot management' },
    ],
    tasks: [
      {
        key: 'setup',
        phaseKey: 'foundation',
        title: 'Initialize the garden application',
        objective: 'Create the application shell and baseline configuration.',
        implementationScope: ['Configure the application shell.'],
        verificationRequirements: ['Verify the application starts.'],
        featureIds: [],
        subfeatureIds: [],
        requirementIds: [],
        criterionIds: [],
        designScreenIds: [],
        dependsOn: [],
      },
      {
        key: 'plot-form',
        phaseKey: 'plots',
        title: 'Implement the plot form',
        objective: 'Add and validate a garden plot from the workspace.',
        implementationScope: ['Render the plot form.', 'Validate the plot size.'],
        verificationRequirements: ['Verify an invalid plot is rejected.'],
        featureIds: ['feat_1'],
        subfeatureIds: ['sub_1'],
        requirementIds: ['req_1'],
        criterionIds: ['ac_1'],
        designScreenIds: ['screen_1'],
        dependsOn: ['setup'],
      },
    ],
    ...overrides,
  }
}

function errorsOf(result: ReturnType<typeof validateAndBuildBuildPlan>): string[] {
  return result.ok ? [] : result.errors
}

describe('P10 Build plan semantic validation', () => {
  it('constructs canonical identities, initial status and Design references', () => {
    const result = validateAndBuildBuildPlan(model(), source(), NOW)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.plan.phases.map((phase) => phase.id)).toEqual(['phase-1', 'phase-2'])
    expect(result.plan.tasks.map((task) => task.id)).toEqual(['task_001', 'task_002'])
    expect(result.plan.tasks.map((task) => task.displayId)).toEqual(['T-001', 'T-002'])
    expect(result.plan.tasks.every((task) => task.status === 'To do')).toBe(true)
    expect(result.plan.tasks.every((task) => task.projectId === 'proj_p10')).toBe(true)
    expect(result.plan.tasks.every((task) => task.lastStatusUpdate === null)).toBe(true)
    expect(result.plan.tasks[1]?.prerequisiteTaskIds).toEqual(['task_001'])
    expect(result.plan.tasks[1]?.designReferences).toEqual([
      {
        designVersionId: 'designver_p10_1',
        screenId: 'screen_1',
        relationship: 'implements',
      },
    ])
    expect(result.plan.nextDisplayNumber).toBe(3)
  })

  it('prunes empty phases and keeps adaptive ordering', () => {
    const result = validateAndBuildBuildPlan(
      model({
        phases: [
          { key: 'empty', title: 'Empty phase' },
          { key: 'foundation', title: 'Foundation' },
          { key: 'plots', title: 'Plot management' },
        ],
      }),
      source(),
      NOW,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.plan.phases.map((phase) => phase.title)).toEqual([
      'Foundation',
      'Plot management',
    ])
    expect(result.plan.tasks[0]?.phaseId).toBe('phase-1')
  })

  it('rejects an unknown phase reference', () => {
    const valid = model()
    valid.tasks[0]!.phaseKey = 'missing'
    expect(errorsOf(validateAndBuildBuildPlan(valid, source(), NOW)).join(' ')).toMatch(
      /unknown phase key/,
    )
  })

  it('rejects unknown feature and subfeature references', () => {
    const feature = model()
    feature.tasks[1]!.featureIds = ['feat_missing']
    expect(errorsOf(validateAndBuildBuildPlan(feature, source(), NOW)).join(' ')).toMatch(
      /unknown feature id/,
    )
    const subfeature = model()
    subfeature.tasks[1]!.subfeatureIds = ['sub_missing']
    expect(errorsOf(validateAndBuildBuildPlan(subfeature, source(), NOW)).join(' ')).toMatch(
      /unknown subfeature id/,
    )
  })

  it('rejects a subfeature whose parent feature is not referenced', () => {
    const invalid = model()
    invalid.tasks[1]!.featureIds = ['feat_2']
    expect(
      errorsOf(
        validateAndBuildBuildPlan(
          invalid,
          source({
            featureNodes: [
              { id: 'proj_p10', kind: 'project', parentId: null, title: 'Garden' },
              { id: 'mod_1', kind: 'module', parentId: 'proj_p10', title: 'Plots' },
              { id: 'feat_1', kind: 'feature', parentId: 'mod_1', title: 'Plot management' },
              { id: 'feat_2', kind: 'feature', parentId: 'mod_1', title: 'Harvest management' },
              { id: 'sub_1', kind: 'subfeature', parentId: 'feat_1', title: 'Add plot' },
            ],
          }),
          NOW,
        ),
      ).join(' '),
    ).toMatch(/without referencing that feature/)
  })

  it('resolves requirements by exact id or unique heading text and rejects ambiguity', () => {
    const valid = model()
    valid.tasks[1]!.requirementIds = ['Plot requirements']
    const ok = validateAndBuildBuildPlan(valid, source(), NOW)
    expect(ok.ok).toBe(true)
    if (ok.ok) expect(ok.plan.tasks[1]?.sourceRequirementIds).toEqual(['req_1'])

    const ambiguous = model()
    ambiguous.tasks[1]!.requirementIds = ['Shared requirement']
    expect(
      errorsOf(
        validateAndBuildBuildPlan(
          ambiguous,
          source({
            requirements: [
              { id: 'req_1', text: 'Shared requirement' },
              { id: 'req_2', text: 'Shared requirement' },
            ],
          }),
          NOW,
        ),
      ).join(' '),
    ).toMatch(/ambiguous/)

    const unknown = model()
    unknown.tasks[1]!.requirementIds = ['req_missing']
    expect(errorsOf(validateAndBuildBuildPlan(unknown, source(), NOW)).join(' ')).toMatch(
      /unknown requirement/,
    )
  })

  it('rejects unknown acceptance criteria and Design screens', () => {
    const criterionModel = model()
    criterionModel.tasks[1]!.criterionIds = ['ac_missing']
    expect(errorsOf(validateAndBuildBuildPlan(criterionModel, source(), NOW)).join(' ')).toMatch(
      /unknown acceptance criterion/,
    )
    const screenModel = model()
    screenModel.tasks[1]!.designScreenIds = ['screen_missing']
    expect(errorsOf(validateAndBuildBuildPlan(screenModel, source(), NOW)).join(' ')).toMatch(
      /unknown Design screen/,
    )
    const noDesign = model()
    noDesign.tasks[1]!.designScreenIds = ['screen_1']
    expect(
      errorsOf(
        validateAndBuildBuildPlan(
          noDesign,
          source({ designScreens: [], designVersionId: undefined }),
          NOW,
        ),
      ).join(' '),
    ).toMatch(/unknown Design screen/)
  })

  it('rejects duplicate task keys', () => {
    const invalid = model()
    invalid.tasks[1]!.key = invalid.tasks[0]!.key
    expect(errorsOf(validateAndBuildBuildPlan(invalid, source(), NOW)).join(' ')).toMatch(
      /Duplicate task key/,
    )
  })

  it('rejects unknown, duplicate and self dependencies', () => {
    const unknown = model()
    unknown.tasks[1]!.dependsOn = ['missing']
    expect(errorsOf(validateAndBuildBuildPlan(unknown, source(), NOW)).join(' ')).toMatch(
      /unknown task key/,
    )
    const duplicate = model()
    duplicate.tasks[1]!.dependsOn = ['setup', 'setup']
    expect(errorsOf(validateAndBuildBuildPlan(duplicate, source(), NOW)).join(' ')).toMatch(
      /duplicate dependency/,
    )
    const self = model()
    self.tasks[1]!.dependsOn = ['plot-form']
    expect(errorsOf(validateAndBuildBuildPlan(self, source(), NOW)).join(' ')).toMatch(
      /cannot depend on itself/,
    )
  })

  it('rejects a dependency cycle after canonicalization', () => {
    const cycle = model()
    cycle.tasks[0]!.dependsOn = ['plot-form']
    const result = validateAndBuildBuildPlan(cycle, source(), NOW)
    // Canonicalization succeeds structurally; the complete graph check is
    // enforced on every canonical write (and by acceptance).
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const errors = validateCanonicalBuildTasks(result.plan.tasks, result.plan.phases, source())
    expect(errors.join(' ')).toMatch(/cycle/i)
  })

  it('rejects oversized plans instead of truncating them', () => {
    const huge = model()
    huge.tasks = Array.from({ length: BUILD_MAX_MODEL_TASKS + 1 }, (_, index) => ({
      ...model().tasks[0]!,
      key: `task-${index}`,
      title: `Task number ${index}`,
    }))
    expect(errorsOf(validateAndBuildBuildPlan(huge, source(), NOW)).join(' ')).toMatch(/at most/)
  })
})

describe('P10 canonical Build task validation', () => {
  function canonicalTasks(): ImplementationTask[] {
    const result = validateAndBuildBuildPlan(model(), source(), NOW)
    if (!result.ok) throw new Error('fixture invalid')
    return result.plan.tasks
  }

  it('accepts a valid canonical plan', () => {
    const result = validateAndBuildBuildPlan(model(), source(), NOW)
    if (!result.ok) throw new Error('fixture invalid')
    expect(validateCanonicalBuildTasks(result.plan.tasks, result.plan.phases, source())).toEqual([])
  })

  it('rejects duplicate identity, cross-project tasks and missing phases', () => {
    const tasks = canonicalTasks()
    const duplicated = [...tasks, { ...tasks[0]! }]
    const errors = validateCanonicalBuildTasks(
      duplicated,
      [{ id: 'phase-1', order: 1, title: 'Foundation' }],
      source(),
    )
    expect(errors.join(' ')).toMatch(/Duplicate task identity|Duplicate task display ID/)
    const crossProject = tasks.map((task, index) =>
      index === 0 ? { ...task, projectId: 'proj_other' } : task,
    )
    expect(
      validateCanonicalBuildTasks(
        crossProject,
        [
          { id: 'phase-1', order: 1, title: 'Foundation' },
          { id: 'phase-2', order: 2, title: 'Plots' },
        ],
        source(),
      ).join(' '),
    ).toMatch(/another project/)
    const missingPhase = tasks.map((task, index) =>
      index === 0 ? { ...task, phaseId: 'phase-missing' } : task,
    )
    expect(
      validateCanonicalBuildTasks(
        missingPhase,
        [
          { id: 'phase-1', order: 1, title: 'Foundation' },
          { id: 'phase-2', order: 2, title: 'Plots' },
        ],
        source(),
      ).join(' '),
    ).toMatch(/missing implementation phase/)
  })

  it('rejects cycles and dangling dependency references', () => {
    const base = canonicalTasks()
    const cyclic = base.map((task, index) =>
      index === 0 ? { ...task, prerequisiteTaskIds: [base[1]!.id] } : task,
    )
    expect(
      validateCanonicalBuildTasks(
        cyclic,
        [
          { id: 'phase-1', order: 1, title: 'Foundation' },
          { id: 'phase-2', order: 2, title: 'Plots' },
        ],
        source(),
      ).join(' '),
    ).toMatch(/cycle/i)
    const dangling = base.map((task, index) =>
      index === 0 ? { ...task, prerequisiteTaskIds: ['task_missing'] } : task,
    )
    expect(
      validateCanonicalBuildTasks(
        dangling,
        [
          { id: 'phase-1', order: 1, title: 'Foundation' },
          { id: 'phase-2', order: 2, title: 'Plots' },
        ],
        source(),
      ).join(' '),
    ).toMatch(/does not exist/)
  })

  it('rejects references that no longer resolve in the committed sources', () => {
    const tasks = canonicalTasks().map((task, index) =>
      index === 1 ? { ...task, sourceRequirementIds: ['req_missing'], designReferences: [] } : task,
    )
    expect(
      validateCanonicalBuildTasks(
        tasks,
        [
          { id: 'phase-1', order: 1, title: 'Foundation' },
          { id: 'phase-2', order: 2, title: 'Plots' },
        ],
        source(),
      ).join(' '),
    ).toMatch(/not in the Spec/)
  })
})

describe('P10 Build source freshness', () => {
  const captured = {
    specificationMeaningfulRevision: 'meaningful-1',
    acceptanceCriteriaRevision: 'ac-1',
    featureHierarchyRevision: 'features-1',
    techStackRevision: 'stack-1',
    designVersionId: 'designver-1',
  }
  const current = {
    prdMeaningfulRevision: 'meaningful-1',
    acRevision: 'ac-1',
    featureRevision: 'features-1',
    stackRevision: 'stack-1',
    designVersionId: 'designver-1',
  }

  it('ignores a presentational-only Spec change', () => {
    expect(buildSourceNeedsReview(captured, current)).toBe(false)
  })

  it.each([
    ['meaningful Spec', { prdMeaningfulRevision: 'meaningful-2' }],
    ['AC', { acRevision: 'ac-2' }],
    ['feature hierarchy', { featureRevision: 'features-2' }],
    ['Tech Stack', { stackRevision: 'stack-2' }],
    ['applicable Design content', { designVersionId: 'designver-2' }],
  ])('detects a %s change', (_label, change) => {
    expect(buildSourceNeedsReview(captured, { ...current, ...change })).toBe(true)
  })
})
