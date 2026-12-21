import { describe, expect, it } from 'vitest'
import { unwrapAcResult } from './workspace-generation-test-helpers'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { validateTaskGenerationResult } from '@/features/ac/domain/task-seed'
import type { InitialPrdHandoff } from '@/features/feature-canvas/domain/hierarchy-schema'
import { buildAdaptivePrd } from '@/features/prd/domain/generation/build-prd'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import { serializeTasksToMarkdown } from '@/features/project-export/domain/tasks-markdown'
import {
  initializeTaskWorkspace,
  needsTaskWorkspaceNormalization,
  normalizeTaskWorkspace,
} from '@/features/tasks/domain/task-commands'
import {
  getOwnerTaskCounts,
  getProjectLevelTasks,
  getTaskPhases,
  getTaskPrimaryOwnerId,
  getTaskPriorityLabel,
  getTasksByFeature,
  getTasksBySubfeature,
} from '@/features/tasks/domain/task-selectors'
import type { ProjectRecord } from '@/schemas/project'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'
import { buildDesignScreens } from '@/features/design/domain/design-generation'
import type { ProjectDesignArtifact, ProjectDesignDirection } from '@/schemas/design'
import { createMockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'
import { createMockTaskGenerationService } from '@/services/mock/task-generation'
import {
  fintrackFixture,
  spaceGameFixture,
  staticPortfolioFixture,
  type PrdFixture,
} from './prd-generation.fixtures'

const NOW = '2026-12-07T00:00:00.000Z'

function projectWithPrd(fixture: PrdFixture, handoff: InitialPrdHandoff): ProjectRecord {
  const seeded = initializePrdWorkspaceFromProject({
    ...fixture.project,
    initialPrdHandoff: handoff,
  })
  if (!seeded.ok) {
    throw new Error(`Expected the PRD workspace to seed: ${seeded.error}`)
  }
  return {
    ...fixture.project,
    featureCanvasState: fixture.canvas,
    initialPrdHandoff: handoff,
    prdWorkspaceState: seeded.state,
  }
}

interface ManualCriterion {
  id: string
  featureId: string
  moduleTitle: string
  sourceRequirementIds: string[]
  title: string
  givenText: string
  whenText: string
  thenText: string
  additionalConditions: Array<{ id: string; phase: 'given' | 'when' | 'then'; text: string }>
  scenarioType: 'happy-path' | 'validation' | 'error-handling' | 'access-control' | null
  order: number
}

async function generateTasksFor(
  fixture: PrdFixture,
  manualCriteria?: ManualCriterion[],
  designArtifact?: ProjectDesignArtifact,
) {
  const built = buildAdaptivePrd({
    project: fixture.project,
    canvasState: fixture.canvas,
    operationId: 'prd_op_decomposition',
    generatedAt: NOW,
  })
  const baseProject = projectWithPrd(fixture, built.handoff)
  const project = designArtifact
    ? { ...baseProject, designGenerationResult: designArtifact }
    : baseProject
  const document = project.prdWorkspaceState!.document

  const criteriaResult: AcceptanceCriteriaGenerationResult =
    manualCriteria !== undefined
      ? {
          operationId: 'ac_op_decomposition_manual',
          projectId: project.id,
          projectName: project.name,
          sourcePrdRevision: document.documentRevision,
          sourceMeaningfulPrdRevision: document.meaningfulRevision,
          sourceFeatureRevision: document.sourceFeatureRevision,
          criteria: manualCriteria,
          generatedAt: NOW,
        }
      : unwrapAcResult(
          await createMockAcceptanceCriteriaGenerationService().generateAcceptanceCriteria({
            operationId: 'ac_op_decomposition',
            project,
            document,
            delayMs: 0,
          }),
        )

  const workspace = createAcWorkspaceFromGeneration(
    project.id,
    criteriaResult,
    NOW,
    fixture.canvas.nodes,
  )
  const tasks = await createMockTaskGenerationService().generateTasks({
    project,
    workspace,
    operationId: 'task_op_decomposition',
    projectId: project.id,
    sourcePrdRevision: document.documentRevision,
    sourceAcRevision: workspace.revision,
    sourceFeatureRevision: fixture.canvas.hierarchyRevision,
    sourceStackRevision: fixture.canvas.stackRevision,
    delayMs: 0,
  })
  return { project, tasks }
}

const recordTransactionCriterion: ManualCriterion = {
  id: 'AC-01',
  featureId: 'feat_record_transactions',
  moduleTitle: 'Transactions',
  sourceRequirementIds: ['sec_core_features'],
  title: 'Record a transaction',
  givenText: 'A signed-in user opens the transaction form',
  whenText: 'A valid amount, category, and date are submitted',
  thenText: 'The transaction is stored and appears in history',
  additionalConditions: [],
  scenarioType: 'happy-path',
  order: 0,
}

describe('R38.17 adaptive task decomposition', () => {
  it('decomposes a complex feature into concrete subfeature and slot tasks', async () => {
    const fixture = fintrackFixture()
    const { project, tasks } = await generateTasksFor(fixture, [recordTransactionCriterion])

    expect(validateTaskGenerationResult(tasks, project.id)).toEqual([])
    const titles = tasks.tasks.map((task) => task.title)
    expect(titles).not.toContain('Implement Record transactions')

    const recordTasks = tasks.tasks.filter((task) =>
      task.featureIds.includes('feat_record_transactions'),
    )
    expect(recordTasks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: 'Build the transaction amount input' }),
        expect.objectContaining({ title: 'Implement transaction category selection' }),
        expect.objectContaining({ title: 'Implement transaction date selection' }),
        expect.objectContaining({ title: 'Implement transactions validation' }),
        expect.objectContaining({ title: 'Connect transactions to PostgreSQL' }),
        expect.objectContaining({ title: 'Implement transactions calculations' }),
        expect.objectContaining({ title: 'Integrate transactions workflow' }),
      ]),
    )

    const subfeatureIds = new Set(
      fixture.canvas.nodes
        .filter(
          (node) => node.kind === 'subfeature' && node.parentId === 'feat_record_transactions',
        )
        .map((node) => node.id),
    )
    const subfeatureOwnedTasks = recordTasks.filter((task) => (task.subfeatureIds ?? []).length > 0)
    // Per-subfeature implementation tasks own one subfeature; feature-wide
    // work (validation, persistence, integration) references them all.
    expect(subfeatureOwnedTasks.some((task) => (task.subfeatureIds ?? []).length === 1)).toBe(true)
    for (const task of subfeatureOwnedTasks) {
      for (const subfeatureId of task.subfeatureIds ?? []) {
        expect(subfeatureIds.has(subfeatureId)).toBe(true)
      }
      expect(task.featureIds).toEqual(['feat_record_transactions'])
    }
    // Every product task of a decomposed feature names its canonical requirements.
    for (const task of recordTasks) {
      expect((task.subfeatureIds ?? []).length).toBeGreaterThan(0)
    }

    const integration = recordTasks.find((task) => task.title === 'Integrate transactions workflow')
    const subTaskIds = recordTasks
      .filter((task) => (task.subfeatureIds ?? []).length === 1)
      .map((task) => task.id)
    for (const subTaskId of subTaskIds) {
      expect(integration?.prerequisiteTaskIds).toContain(subTaskId)
    }
    expect(titles).toContain('Create project data models')
    expect(titles).toContain('Configure access and isolation')

    // Phases: dense order, foundation first, verification last, all covered.
    expect(tasks.phases?.length).toBeGreaterThan(0)
    expect(tasks.phases![0]!.title).toBe('Foundation')
    expect(tasks.phases!.at(-1)!.title).toBe('Integration & Verification')
    expect(tasks.phases!.map((phase) => phase.order)).toEqual(
      tasks.phases!.map((_, index) => index + 1),
    )
    const phaseIds = new Set(tasks.phases!.map((phase) => phase.id))
    for (const task of tasks.tasks) {
      expect(task.phaseId).toBeTruthy()
      expect(phaseIds.has(task.phaseId!)).toBe(true)
    }
  })

  it('keeps mandatory slots and optional-feature priorities meaningful', async () => {
    const { tasks } = await generateTasksFor(fintrackFixture(), [recordTransactionCriterion])
    const validation = tasks.tasks.find(
      (task) => task.title === 'Implement transactions validation',
    )
    expect(validation?.priority).not.toBe('low')
    expect(tasks.tasks.every((task) => task.priority !== 'high')).toBe(false)

    const optionalPrimary = tasks.tasks.find(
      (task) =>
        task.featureIds.includes('feat_recurring_transactions') &&
        (task.subfeatureIds ?? []).length === 0,
    )
    expect(optionalPrimary?.priority).toBe('low')
    expect(getTaskPriorityLabel('high')).toBe('Critical')
    expect(getTaskPriorityLabel('medium')).toBe('Important')
    expect(getTaskPriorityLabel('low')).toBe('Supporting')
  })

  it('does not invent backend work for the static portfolio', async () => {
    const { project, tasks } = await generateTasksFor(staticPortfolioFixture())

    expect(validateTaskGenerationResult(tasks, project.id)).toEqual([])
    const taskText = tasks.tasks
      .map((task) => `${task.title} ${task.description}`)
      .join('\n')
      .toLocaleLowerCase()
    expect(taskText).not.toMatch(/postgres|sql|migration|database|backend|authentication/)
    expect(tasks.tasks.map((task) => task.title)).not.toContain('Create project data models')

    const showcaseTasks = tasks.tasks.filter((task) => task.featureIds.includes('feat_showcase'))
    expect(showcaseTasks.map((task) => task.title)).toEqual(
      expect.arrayContaining([
        'Implement project summaries behaviour',
        'Implement project details behaviour',
      ]),
    )
    expect(showcaseTasks.some((task) => task.title.includes('workflow'))).toBe(true)
  })

  it('uses device persistence for the browser game without inventing a server database', async () => {
    const { project, tasks } = await generateTasksFor(spaceGameFixture())

    expect(validateTaskGenerationResult(tasks, project.id)).toEqual([])
    const titles = tasks.tasks.map((task) => task.title)
    expect(titles).toContain('Prepare local storage persistence')
    expect(titles).not.toContain('Create project data models')
    const taskText = tasks.tasks.map((task) => `${task.title} ${task.description}`).join('\n')
    expect(taskText).not.toMatch(/PostgreSQL|relational database/i)
    const saveTasks = tasks.tasks.filter((task) => task.featureIds.includes('feat_save_progress'))
    expect(saveTasks.some((task) => /local storage/i.test(task.title))).toBe(true)
    expect(saveTasks.map((task) => task.title)).toEqual(
      expect.arrayContaining([
        'Implement last ship position and rotation synchronization',
        'Implement seen planets synchronization',
      ]),
    )
  })

  it('keeps canonical feature/subfeature traceability for generated product work (R38.40)', async () => {
    for (const fixture of [fintrackFixture(), staticPortfolioFixture(), spaceGameFixture()]) {
      const { project, tasks } = await generateTasksFor(fixture)
      expect(validateTaskGenerationResult(tasks, project.id)).toEqual([])

      const featureById = new Map(
        fixture.canvas.nodes
          .filter((node) => node.kind === 'feature')
          .map((node) => [node.id, node]),
      )
      const subfeatureIdsByFeature = new Map<string, Set<string>>()
      for (const node of fixture.canvas.nodes) {
        if (node.kind !== 'subfeature' || !node.parentId) {
          continue
        }
        const ids = subfeatureIdsByFeature.get(node.parentId) ?? new Set<string>()
        ids.add(node.id)
        subfeatureIdsByFeature.set(node.parentId, ids)
      }
      const productTasks = tasks.tasks.filter((task) => task.featureIds.length > 0)
      expect(productTasks.length).toBeGreaterThan(0)
      for (const task of productTasks) {
        expect(task.groupId).toBe('product-features')
        for (const featureId of task.featureIds) {
          const feature = featureById.get(featureId)
          expect(feature).toBeDefined()
          expect(task.title.toLowerCase()).not.toBe(feature!.title.toLowerCase())
          const validSubfeatures = subfeatureIdsByFeature.get(featureId) ?? new Set<string>()
          if (validSubfeatures.size > 0) {
            expect((task.subfeatureIds ?? []).length).toBeGreaterThan(0)
            for (const subfeatureId of task.subfeatureIds ?? []) {
              expect(validSubfeatures.has(subfeatureId)).toBe(true)
            }
          }
        }
        expect(task.description.trim().length).toBeGreaterThan(20)
        expect((task.implementationScope ?? []).length).toBeGreaterThan(0)
        expect((task.verificationRequirements ?? []).length).toBeGreaterThan(0)
        expect(task.phaseId).toBeTruthy()
      }

      // Shared technical work stays outside product ownership.
      const technicalTasks = tasks.tasks.filter((task) => task.featureIds.length === 0)
      expect(technicalTasks.some((task) => task.groupId === 'foundation')).toBe(true)
      expect(technicalTasks.some((task) => task.groupId === 'verification')).toBe(true)
      for (const task of technicalTasks) {
        expect(task.subfeatureIds ?? []).toEqual([])
      }
    }
  })

  it('still generates a usable plan when acceptance criteria are sparse', async () => {
    const { project, tasks } = await generateTasksFor(staticPortfolioFixture(), [])
    expect(validateTaskGenerationResult(tasks, project.id)).toEqual([])
    // Legacy features without subfeatures still receive concrete work titles.
    expect(tasks.tasks.map((task) => task.title)).toContain('Implement contact details')
    expect(tasks.tasks.length).toBeGreaterThan(0)
  })

  it('runs the real PRD -> AC -> Tasks pipeline and covers every confirmed feature', async () => {
    const fixture = spaceGameFixture()
    const { project, tasks } = await generateTasksFor(fixture)
    expect(validateTaskGenerationResult(tasks, project.id)).toEqual([])

    const excluded = new Set<string>()
    for (const node of fixture.canvas.nodes.filter((node) => node.kind === 'feature')) {
      const covered = tasks.tasks.some((task) => task.featureIds.includes(node.id))
      expect({ featureId: node.id, covered, excluded: excluded.has(node.id) }).toMatchObject({
        covered: true,
      })
    }
  })

  it('exposes ownership selectors and project-level foundation tasks', async () => {
    const fixture = fintrackFixture()
    const { project, tasks } = await generateTasksFor(fixture, [recordTransactionCriterion])
    const workspace = initializeTaskWorkspace(project.id, tasks, NOW)

    expect(workspace.phases?.map((phase) => phase.title)).toEqual(
      tasks.phases!.map((phase) => phase.title),
    )
    expect(getTaskPhases(workspace).map((phase) => phase.order)).toEqual(
      workspace.phases!.map((phase) => phase.order),
    )

    const firstSubfeature = fixture.canvas.nodes.find(
      (node) => node.kind === 'subfeature' && node.parentId === 'feat_record_transactions',
    )!
    const subTasks = getTasksBySubfeature(workspace.tasks, firstSubfeature.id)
    expect(subTasks.length).toBeGreaterThan(0)
    expect(subTasks.every((task) => (task.subfeatureIds ?? []).includes(firstSubfeature.id))).toBe(
      true,
    )
    expect(getTaskPrimaryOwnerId(subTasks[0]!)).toBe(firstSubfeature.id)
    expect(getOwnerTaskCounts(workspace.tasks, firstSubfeature.id)).toEqual({
      total: subTasks.length,
      done: 0,
    })
    expect(getTasksByFeature(workspace.tasks, 'feat_record_transactions').length).toBeGreaterThan(1)

    const projectLevelTitles = getProjectLevelTasks(workspace.tasks).map((task) => task.title)
    expect(projectLevelTitles).toContain('Initialize Fintrack application')
    expect(projectLevelTitles).toContain('Verify acceptance criteria')
    expect(projectLevelTitles).toContain('Create project data models')
  })

  it('keeps legacy workspaces without phases readable and normalizable', async () => {
    const { project, tasks } = await generateTasksFor(fintrackFixture(), [
      recordTransactionCriterion,
    ])
    const workspace = initializeTaskWorkspace(project.id, tasks, NOW)

    const legacy = {
      ...workspace,
      phases: undefined,
      tasks: workspace.tasks.map((task) => ({
        ...task,
        phaseId: undefined,
        subfeatureIds: undefined,
      })),
    }
    const derived = getTaskPhases(legacy)
    expect(derived.map((phase) => phase.title)).toContain('Foundation')
    expect(derived.map((phase) => phase.id)).toContain('phase-foundation')

    // Orphaned phaseIds without stored phases are repaired by normalization.
    const orphaned = {
      ...workspace,
      phases: undefined,
      tasks: workspace.tasks.map((task, index) =>
        index === 0 ? { ...task, phaseId: 'phase-1' } : { ...task, phaseId: undefined },
      ),
    }
    expect(needsTaskWorkspaceNormalization(orphaned)).toBe(true)
    const normalized = normalizeTaskWorkspace(orphaned, project.id, NOW)
    expect(normalized.phases?.length).toBeGreaterThan(0)
    const phaseIds = new Set(normalized.phases!.map((phase) => phase.id))
    for (const task of normalized.tasks) {
      if (task.phaseId) {
        expect(phaseIds.has(task.phaseId)).toBe(true)
      }
    }
  })

  it('preserves phase, ownership, scope, and verification in Markdown export', async () => {
    const { project, tasks } = await generateTasksFor(fintrackFixture(), [
      recordTransactionCriterion,
    ])
    const workspace = initializeTaskWorkspace(project.id, tasks, NOW)
    const markdown = serializeTasksToMarkdown(project.name, workspace)

    expect(markdown).toContain('- Phase: Foundation')
    expect(markdown).toContain('- Implementation phase: Foundation')
    const subfeatureId = tasks.tasks.find((task) => (task.subfeatureIds ?? []).length > 0)
      ?.subfeatureIds![0]
    expect(subfeatureId).toBeTruthy()
    expect(markdown).toContain(`Subfeatures: ${subfeatureId}`)
    expect(markdown).toContain('- Build the transaction amount input')
    expect(markdown).toContain('Verify record a transaction')
    expect(markdown).toContain('- Prerequisites:')
  })
  it('R38.36 attaches committed design screen references to UI tasks only', async () => {
    const fixture = fintrackFixture()
    const direction: ProjectDesignDirection = {
      id: 'direction_test',
      source: 'selected',
      designSystemPreset: 'web-app-default',
      websiteTemplate: null,
      typography: { primary: 'Inter', fallback: 'sans-serif' },
      colorPalette: {
        primary: '#2563eb',
        background: '#ffffff',
        surface: '#f8fafc',
        onSurface: '#0f172a',
      },
      tokens: { radius: '8px', spacing: '16px' },
      guidelines: [],
    }
    const screens = buildDesignScreens({
      projectId: fixture.project.id,
      nodes: fixture.canvas.nodes,
      criteria: [],
      platform: 'web',
      direction,
      nowIso: NOW,
    })
    expect(screens.length).toBeGreaterThan(0)
    const artifact: ProjectDesignArtifact = {
      id: 'design_test',
      projectId: fixture.project.id,
      versionId: 'design-v1',
      sourceReferences: {
        specificationVersionId: 'spec-v1',
        acceptanceCriteriaVersionId: 'ac-v1',
      },
      designDirection: direction,
      screens,
      createdAt: NOW,
      updatedAt: NOW,
    }
    const { project, tasks } = await generateTasksFor(fixture, undefined, artifact)
    expect(tasks.sourceDesignRevision).toBe('design-v1')
    const screenIds = new Set(screens.map((screen) => screen.id))
    const uiTask = tasks.tasks.find((task) =>
      task.designReferences?.some(
        (reference) => reference.relationship === 'implements' && screenIds.has(reference.screenId),
      ),
    )
    expect(uiTask).toBeDefined()
    const initTask = tasks.tasks.find((task) => task.title.startsWith('Initialize '))
    expect(initTask?.designReferences).toBeUndefined()
    const designTask = tasks.tasks.find((task) => task.title === 'Set up shared design system')
    const designScope = (designTask?.implementationScope ?? []).join('\n')
    expect(designScope).toContain('Inter')
    expect(designScope).toContain('#2563eb')
    expect(designScope).toContain('radius')
    const verificationTask = tasks.tasks.find((task) => task.title === 'Verify acceptance criteria')
    expect(
      verificationTask?.designReferences?.map((reference) => reference.screenId).sort(),
    ).toEqual([...screenIds].sort())
    expect(verificationTask?.designReferences?.every((r) => r.relationship === 'verifies')).toBe(
      true,
    )
    const workspace = initializeTaskWorkspace(project.id, tasks, NOW)
    expect(workspace.source.designRevision).toBe('design-v1')
    const cloned = workspace.tasks.find((task) => task.id === uiTask!.id)
    expect(cloned?.designReferences).toEqual(uiTask?.designReferences)

    const baseline = await generateTasksFor(fixture)
    expect(baseline.tasks.sourceDesignRevision).toBeUndefined()
    expect(baseline.tasks.tasks.every((task) => !task.designReferences?.length)).toBe(true)
  })
})
