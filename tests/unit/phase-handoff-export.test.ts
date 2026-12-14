import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import {
  computeHierarchyRevision,
  type FeatureHierarchyNode,
  type ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { buildPhaseImplementationPrompt } from '@/features/project-handoff/domain/implementation-prompt'
import {
  buildPhaseExportSnapshot,
  preparePhaseArchive,
} from '@/features/project-export/domain/phase-export'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { buildPhaseContext } from '@/features/tasks/domain/phase-context'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import type { AcceptanceCriteriaGenerationResult, PrdDocument } from '@/schemas/prd'
import type { TaskGenerationResult, TaskSeed, TaskWorkspaceState } from '@/schemas/task'

const PROJECT = 'proj_phase_export'
const NOW = '2026-11-29T10:00:00.000Z'

function node(
  overrides: Partial<FeatureHierarchyNode> & { id: string; kind: FeatureHierarchyNode['kind'] },
): FeatureHierarchyNode {
  return {
    id: overrides.id,
    kind: overrides.kind,
    parentId: overrides.parentId ?? null,
    title: overrides.title ?? overrides.id,
    description: overrides.description ?? '',
    priority: overrides.priority ?? 'should-have',
    order: overrides.order ?? 0,
  }
}

function canvasFixture(
  overrides: Partial<ProjectFeatureCanvasState> = {},
): ProjectFeatureCanvasState {
  const nodes: FeatureHierarchyNode[] = [
    node({ id: 'root', kind: 'project', title: 'Phase Fixture', order: 0 }),
    node({ id: 'mod_core', kind: 'module', parentId: 'root', title: 'Core', order: 0 }),
    node({
      id: 'feat_expenses',
      kind: 'feature',
      parentId: 'mod_core',
      title: 'Expenses',
      order: 0,
    }),
    node({
      id: 'feat_crypto',
      kind: 'feature',
      parentId: 'mod_core',
      title: 'Crypto wallet',
      order: 1,
    }),
  ]
  return {
    projectId: PROJECT,
    hierarchyRevision: computeHierarchyRevision(nodes),
    discoveryRevision: 'disc-1',
    stackRevision: 'stack-1',
    nodes,
    positions: {},
    hasInitialLayout: true,
    collapsedIds: [],
    scopeExclusions: [
      {
        id: 'excl_crypto',
        title: 'Crypto wallet',
        reason: 'Deferred beyond the MVP.',
        branchNodes: [
          node({
            id: 'feat_crypto',
            kind: 'feature',
            parentId: 'mod_core',
            title: 'Crypto wallet',
            order: 1,
          }),
        ],
        branchPositions: {},
      },
    ],
    updatedAt: NOW,
    ...overrides,
  }
}

function prdDocument(): PrdDocument {
  return {
    id: 'doc_phase',
    projectId: PROJECT,
    documentRevision: 'prd-1',
    meaningfulRevision: 'prd-m-1',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, blockId: 'sec_expenses' },
          content: [{ type: 'text', text: 'Expenses' }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Record and review expenses.' }] },
        {
          type: 'heading',
          attrs: { level: 1, blockId: 'sec_budgets' },
          content: [{ type: 'text', text: 'Budgets' }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Set monthly limits.' }] },
      ],
    },
    sectionMappings: [
      {
        sectionId: 'sec_expenses',
        headingText: 'Expenses',
        level: 1,
        sourceFeatureIds: ['feat_expenses'],
      },
    ],
    sourceDiscoveryRevision: 'disc-1',
    sourceStackRevision: 'stack-1',
    sourceFeatureRevision: 'features-1',
    updatedAt: NOW,
  }
}

function acGeneration(): AcceptanceCriteriaGenerationResult {
  return {
    operationId: 'op_ac_phase',
    projectId: PROJECT,
    projectName: 'Phase Fixture',
    sourcePrdRevision: 'prd-1',
    sourceMeaningfulPrdRevision: 'prd-m-1',
    sourceFeatureRevision: 'features-1',
    criteria: [
      {
        id: 'AC-001',
        displayId: 'AC-001',
        featureId: 'feat_expenses',
        moduleTitle: 'Core',
        sourceRequirementIds: ['sec_expenses'],
        title: 'Record an expense',
        givenText: 'A user is signed in.',
        whenText: 'A valid expense is submitted.',
        thenText: 'The expense is saved.',
        additionalConditions: [],
        scenarioType: null,
      },
    ],
    generatedAt: NOW,
  }
}

function taskSeed(overrides: Partial<TaskSeed> & { id: string }): TaskSeed {
  return {
    id: overrides.id,
    displayId: overrides.displayId ?? 'T-001',
    title: overrides.title ?? 'Task',
    description: overrides.description ?? '',
    groupId: overrides.groupId ?? 'features',
    featureIds: overrides.featureIds ?? [],
    sourceRequirementIds: overrides.sourceRequirementIds ?? [],
    sourceCriterionIds: overrides.sourceCriterionIds ?? [],
    prerequisiteTaskIds: overrides.prerequisiteTaskIds ?? [],
    status: overrides.status ?? 'To do',
    ...(overrides.phaseId ? { phaseId: overrides.phaseId } : {}),
    ...(overrides.designReferences ? { designReferences: overrides.designReferences } : {}),
  }
}

function taskGeneration(overrides: Partial<TaskGenerationResult> = {}): TaskGenerationResult {
  return {
    operationId: 'op_tasks_phase',
    projectId: PROJECT,
    sourcePrdRevision: 'prd-1',
    sourceAcRevision: 'ac-1',
    sourceFeatureRevision: 'features-1',
    sourceStackRevision: 'stack-1',
    sourceDesignRevision: 'design-1',
    phases: [
      { id: 'phase-a', order: 1, title: 'Foundation' },
      { id: 'phase-b', order: 2, title: 'Expense UI' },
    ],
    tasks: [
      taskSeed({
        id: 'task_001',
        displayId: 'T-001',
        title: 'Define data model',
        description: 'Describe the expense entities.',
        groupId: 'foundation',
        phaseId: 'phase-a',
        featureIds: ['feat_expenses'],
        status: 'Done',
      }),
      taskSeed({
        id: 'task_002',
        displayId: 'T-002',
        title: 'Build expense form',
        description: 'Create the expense UI.',
        phaseId: 'phase-b',
        featureIds: ['feat_expenses'],
        sourceRequirementIds: ['sec_expenses'],
        sourceCriterionIds: ['AC-001'],
        prerequisiteTaskIds: ['task_001', 'task_missing'],
        designReferences: [
          { designVersionId: 'design-1', screenId: 'screen_expenses', relationship: 'implements' },
        ],
      }),
      taskSeed({
        id: 'task_003',
        displayId: 'T-003',
        title: 'Secret other-phase chore',
        groupId: 'foundation',
        phaseId: 'phase-a',
      }),
    ],
    generatedAt: NOW,
    ...overrides,
  }
}

function taskWorkspace(overrides: Partial<TaskGenerationResult> = {}): TaskWorkspaceState {
  return initializeTaskWorkspace(PROJECT, taskGeneration(overrides), NOW)
}

function designArtifact(): ProjectDesignArtifact {
  return {
    id: 'design_phase',
    projectId: PROJECT,
    versionId: 'design-1',
    sourceReferences: { specificationVersionId: 'prd-1', acceptanceCriteriaVersionId: 'ac-1' },
    designDirection: {
      id: 'direction_phase',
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
      tokens: { radius: '8px' },
      guidelines: [],
    },
    screens: [
      {
        id: 'screen_expenses',
        name: 'Expenses',
        featureIds: ['feat_expenses'],
        acceptanceCriterionIds: ['AC-001'],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        device: 'desktop',
        html: '<html><body>Expenses screen</body></html>',
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'screen_reports',
        name: 'Reports',
        featureIds: [],
        acceptanceCriterionIds: [],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        device: 'desktop',
        html: '<html><body>Reports screen</body></html>',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    createdAt: NOW,
    updatedAt: NOW,
  }
}

function projectFixture(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  const acResult = acGeneration()
  return {
    id: PROJECT,
    ownerId: 'owner_phase',
    name: 'Phase Fixture',
    description: 'Phase export fixture.',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    mainPreview: { kind: 'prd', documentLabel: 'Spec' },
    acceptancePreview: null,
    taskGraphPreview: null,
    confirmedDiscovery: {
      projectId: PROJECT,
      projectName: 'Phase Fixture',
      ideaText: 'Track expenses.',
      categoryKey: 'finance-fintrack',
      analysisSummary: 'A finance app.',
      items: [],
      confirmedAt: NOW,
    },
    techStackDraft: {
      projectId: PROJECT,
      discoveryRevision: 'disc-1',
      stackRevision: 'stack-1',
      categories: [],
      baseline: null,
      selections: [
        {
          categoryId: 'frontend',
          technologyId: 'react',
          recommendationStatus: 'manual',
          rationale: '',
        },
      ],
      customTechnologies: {},
      compatibility: { stackRevision: 'stack-1', status: 'not-checked', issues: [] },
      updatedAt: NOW,
    },
    featureCanvasState: canvasFixture(),
    prdWorkspaceState: {
      document: prdDocument(),
      versions: [],
      conversations: [],
      activeConversationId: 'conv',
    },
    acWorkspaceState: createAcWorkspaceFromGeneration(PROJECT, acResult, NOW),
    acceptanceCriteriaGenerationResult: acResult,
    taskGenerationResult: taskGeneration(),
    taskWorkspaceState: taskWorkspace(),
    designGenerationResult: designArtifact(),
    downstreamArtifactStatus: {
      acNeedsReview: false,
      tasksNeedsReview: false,
      affectedRequirementIds: [],
    },
    ...overrides,
  }
}

describe('R39.5 phase context', () => {
  it('selects only the phase tasks with cross-phase prerequisite closure and unresolved refs', () => {
    const project = projectFixture()
    const context = buildPhaseContext(project, project.taskWorkspaceState!, 'phase-b')
    expect(context).not.toBeNull()
    expect(context!.tasks.map((task) => task.id)).toEqual(['task_002'])
    expect(context!.externalPrerequisites.map((entry) => entry.task.id)).toEqual(['task_001'])
    expect(context!.externalPrerequisites[0]!.requiredByDisplayIds).toContain('T-002')
    expect(context!.unresolvedPrerequisiteIds).toEqual(['task_missing'])
    expect(context!.relevantCriteria.map((criterion) => criterion.id)).toContain('AC-001')
    expect(context!.specMarkdown).toContain('Record and review expenses.')
    expect(context!.specMarkdown).not.toContain('Set monthly limits.')
    expect(context!.relevantScreens.map((entry) => entry.screen.id)).toContain('screen_expenses')
  })

  it('includes Done tasks of the selected phase', () => {
    const base = taskWorkspace()
    const workspace: TaskWorkspaceState = {
      ...base,
      tasks: base.tasks.map((task) =>
        task.id === 'task_001' ? { ...task, status: 'Done' as const } : task,
      ),
    }
    const project = projectFixture({ taskWorkspaceState: workspace })
    const context = buildPhaseContext(project, workspace, 'phase-a')
    expect(context!.tasks.map((task) => task.id).sort()).toEqual(['task_001', 'task_003'])
    expect(context!.tasks.find((task) => task.id === 'task_001')?.status).toBe('Done')
  })

  it('preserves dependency cycles instead of fabricating an order', () => {
    const workspace = taskWorkspace({
      tasks: [
        taskSeed({
          id: 'task_002',
          displayId: 'T-002',
          title: 'Build expense form',
          phaseId: 'phase-b',
          prerequisiteTaskIds: ['task_003'],
        }),
        taskSeed({
          id: 'task_003',
          displayId: 'T-003',
          title: 'Wire expense list',
          phaseId: 'phase-b',
          prerequisiteTaskIds: ['task_002'],
        }),
      ],
    })
    const project = projectFixture({ taskWorkspaceState: workspace })
    const context = buildPhaseContext(project, workspace, 'phase-b')
    expect(context!.dependencyOrderValid).toBe(false)
    expect(context!.cyclicTaskIds.sort()).toEqual(['task_002', 'task_003'])
  })

  it('returns null for an unknown phase', () => {
    const project = projectFixture()
    expect(buildPhaseContext(project, project.taskWorkspaceState!, 'phase-nope')).toBeNull()
    expect(() =>
      buildPhaseExportSnapshot(project, project.taskWorkspaceState!, 'phase-nope'),
    ).toThrow()
  })
})

describe('R39.5 phase prompt', () => {
  it('contains phase scope, stack, exclusions, prerequisites, and verification without leaking other-phase tasks', () => {
    const project = projectFixture()
    const context = buildPhaseContext(project, project.taskWorkspaceState!, 'phase-b')!
    const prompt = buildPhaseImplementationPrompt(project.name, context)
    expect(prompt).toContain('Phase 02 — Expense UI')
    expect(prompt).toContain('React')
    expect(prompt).toContain('Crypto wallet')
    expect(prompt).toContain('T-001')
    expect(prompt).toContain('T-002')
    expect(prompt).toContain('Build expense form')
    expect(prompt).toMatch(/verif/i)
    expect(prompt).not.toContain('Secret other-phase chore')
    expect(prompt).not.toMatch(/npm install|npx |specenter login|access token/i)
  })
})

describe('R39.5 phase export ZIP', () => {
  it('packages a coherent subset: manifest files match archive entries exactly', () => {
    const project = projectFixture()
    const prepared = preparePhaseArchive(project, project.taskWorkspaceState!, 'phase-b')
    const { snapshot } = prepared
    const unpacked = unzipSync(prepared.zipBytes)
    const entryKeys = Object.keys(unpacked).sort()
    const relativeEntries = entryKeys.map((key) => key.slice(snapshot.rootDirectory.length)).sort()
    expect(entryKeys.every((key) => key.startsWith(snapshot.rootDirectory))).toBe(true)
    expect([...snapshot.manifest.files].sort()).toEqual(relativeEntries)
    expect(snapshot.manifest.phaseId).toBe('phase-b')
    expect(snapshot.manifest.includedTaskIds).toEqual(['task_002'])
    expect(snapshot.manifest.externalPrerequisiteTaskIds).toEqual(['task_001'])
    expect(snapshot.manifest.unresolvedReferences).toContain('prerequisite:task_missing')
    expect(snapshot.manifest.designBundle).toBe('subset')

    const read = (relative: string) => strFromU8(unpacked[`${snapshot.rootDirectory}${relative}`]!)
    expect(read('tasks.md')).toContain('Build expense form')
    expect(read('tasks.md')).not.toContain('Secret other-phase chore')
    expect(read('project-context.md')).toContain('Crypto wallet')
    expect(read('implementation.md')).toContain('manifest.json')
    expect(read('implementation.md')).toContain('tasks.md')
    const screenEntries = relativeEntries.filter((entry) => entry.startsWith('design/screens/'))
    expect(screenEntries).toHaveLength(1)
    expect(read(screenEntries[0]!)).toContain('Expenses screen')
    expect(relativeEntries.join('\n')).not.toContain('reports')
  })

  it('keeps phase packages disjoint across phases', () => {
    const project = projectFixture()
    const phaseA = buildPhaseExportSnapshot(project, project.taskWorkspaceState!, 'phase-a')
    const phaseB = buildPhaseExportSnapshot(project, project.taskWorkspaceState!, 'phase-b')
    const idsA = new Set(phaseA.manifest.includedTaskIds)
    expect(phaseB.manifest.includedTaskIds.filter((id) => idsA.has(id))).toEqual([])
    expect([...idsA].sort()).toEqual(['task_001', 'task_003'])
    expect(phaseA.manifest.phaseId).not.toBe(phaseB.manifest.phaseId)
    expect(phaseA.filename).not.toBe(phaseB.filename)
  })

  it('includes no Design files for a backend-only project', () => {
    const project = projectFixture({
      techStackDraft: {
        projectId: PROJECT,
        discoveryRevision: 'disc-1',
        stackRevision: 'stack-1',
        categories: [],
        baseline: null,
        selections: [
          {
            categoryId: 'backend-runtime',
            technologyId: 'node-runtime',
            recommendationStatus: 'manual',
            rationale: '',
          },
        ],
        customTechnologies: {},
        compatibility: { stackRevision: 'stack-1', status: 'not-checked', issues: [] },
        updatedAt: NOW,
      },
    })
    const prepared = preparePhaseArchive(project, project.taskWorkspaceState!, 'phase-b')
    const keys = Object.keys(unzipSync(prepared.zipBytes))
    expect(keys.some((key) => key.includes('/design/') || key.endsWith('/design.md'))).toBe(false)
    expect(prepared.snapshot.manifest.designBundle).toBeNull()
  })
})
