import { describe, expect, it } from 'vitest'
import { computeHierarchyRevision } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { buildRequirementCoverage } from '@/features/tasks/domain/requirement-coverage'
import type { ProjectRecord } from '@/schemas/project'
import type { PrdDocument } from '@/schemas/prd'
import type { TaskSeed } from '@/schemas/task'

const PROJECT = 'proj_coverage'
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
    node({ id: 'root', kind: 'project', title: 'Fintrack', order: 0 }),
    node({ id: 'mod_core', kind: 'module', parentId: 'root', title: 'Core', order: 0 }),
    node({
      id: 'feat_expenses',
      kind: 'feature',
      parentId: 'mod_core',
      title: 'Expense reports',
      order: 0,
    }),
    node({
      id: 'sub_categories',
      kind: 'subfeature',
      parentId: 'feat_expenses',
      title: 'Categories',
      order: 0,
    }),
    node({
      id: 'feat_budgets',
      kind: 'feature',
      parentId: 'mod_core',
      title: 'Budgets',
      description: 'Monthly budget limits.',
      order: 1,
    }),
    node({
      id: 'feat_reports',
      kind: 'feature',
      parentId: 'mod_core',
      title: 'Reports',
      order: 2,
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
    scopeExclusions: [],
    updatedAt: NOW,
    ...overrides,
  }
}

function heading(blockId: string, text: string, level = 2) {
  return {
    type: 'heading',
    attrs: { level, blockId },
    content: [{ type: 'text', text }],
  }
}

function paragraph(text: string) {
  return { type: 'paragraph', content: [{ type: 'text', text }] }
}

function prdDocument(overrides: Partial<PrdDocument> = {}): PrdDocument {
  return {
    id: 'doc_cov',
    projectId: PROJECT,
    documentRevision: 'prd-1',
    meaningfulRevision: 'prd-m-1',
    content: {
      type: 'doc',
      content: [
        heading('sec_expenses', 'Expense reports'),
        paragraph('Record and review expenses.'),
        heading('sec_budgets', 'Budgets'),
        paragraph('Set monthly limits.'),
      ],
    },
    sectionMappings: [
      {
        sectionId: 'sec_expenses',
        headingText: 'Expense reports',
        level: 2,
        sourceFeatureIds: ['feat_expenses'],
      },
      {
        sectionId: 'sec_budgets',
        headingText: 'Budgets',
        level: 2,
        sourceFeatureIds: ['feat_budgets'],
      },
    ],
    sourceDiscoveryRevision: 'disc-1',
    sourceStackRevision: 'stack-1',
    sourceFeatureRevision: 'features-1',
    updatedAt: NOW,
    ...overrides,
  }
}

type CriteriaSeed = {
  id: string
  featureId: string | null
  title: string
  sourceRequirementIds?: string[]
  sourcePrdRevision?: string
}

function criterionSeed(seed: CriteriaSeed) {
  return {
    id: seed.id,
    displayId: seed.id,
    featureId: seed.featureId,
    moduleTitle: 'Core',
    sourceRequirementIds: seed.sourceRequirementIds ?? [],
    title: seed.title,
    givenText: 'Given.',
    whenText: 'When.',
    thenText: 'Then.',
    additionalConditions: [] as Array<{
      id: string
      phase: 'given' | 'when' | 'then'
      text: string
    }>,
    scenarioType: null,
    ...(seed.sourcePrdRevision !== undefined ? { sourcePrdRevision: seed.sourcePrdRevision } : {}),
  }
}

function taskSeed(overrides: Partial<TaskSeed> = {}): TaskSeed {
  return {
    id: 'task_001',
    displayId: 'T-001',
    title: 'Build expense form',
    description: 'Create the expense form.',
    groupId: 'features',
    featureIds: ['feat_expenses'],
    sourceRequirementIds: ['sec_expenses'],
    sourceCriterionIds: ['AC-001'],
    prerequisiteTaskIds: [],
    status: 'To do',
    ...overrides,
  }
}

function projectFixture(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  const canvas = canvasFixture()
  const doc = prdDocument({ sourceFeatureRevision: canvas.hierarchyRevision })
  const generation = {
    operationId: 'op_tasks_cov',
    projectId: PROJECT,
    sourcePrdRevision: 'prd-1',
    sourceAcRevision: 'ac-1',
    sourceFeatureRevision: canvas.hierarchyRevision,
    sourceStackRevision: 'stack-1',
    sourceDesignRevision: 'design-1',
    tasks: [
      taskSeed(),
      taskSeed({
        id: 'task_002',
        displayId: 'T-002',
        title: 'Build budgets',
        featureIds: ['feat_budgets'],
        sourceRequirementIds: ['sec_budgets'],
        sourceCriterionIds: ['AC-002'],
      }),
      taskSeed({
        id: 'task_003',
        displayId: 'T-003',
        title: 'Verify expenses',
        groupId: 'verification',
        featureIds: ['feat_expenses'],
        sourceCriterionIds: ['AC-003'],
      }),
    ],
    generatedAt: NOW,
  }
  return {
    id: PROJECT,
    ownerId: 'owner_cov',
    name: 'Fintrack',
    description: 'Fixture project.',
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
      projectName: 'Fintrack',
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
    featureCanvasState: canvas,
    initialPrdHandoff: null,
    prdWorkspaceState: {
      document: doc,
      versions: [],
      conversations: [],
      activeConversationId: 'conv',
    },
    acWorkspaceState: null,
    acceptanceCriteriaGenerationResult: {
      operationId: 'op_ac_cov',
      projectId: PROJECT,
      projectName: 'Fintrack',
      sourcePrdRevision: 'prd-1',
      sourceMeaningfulPrdRevision: 'prd-m-1',
      sourceFeatureRevision: canvas.hierarchyRevision,
      criteria: [
        criterionSeed({ id: 'AC-001', featureId: 'feat_expenses', title: 'Record an expense' }),
        criterionSeed({ id: 'AC-002', featureId: 'feat_budgets', title: 'Set a budget' }),
        criterionSeed({
          id: 'AC-003',
          featureId: 'sub_categories',
          title: 'Categorize an expense',
        }),
      ],
      generatedAt: NOW,
    },
    taskGenerationResult: generation,
    taskWorkspaceState: initializeTaskWorkspace(PROJECT, generation, NOW),
    designGenerationResult: {
      id: 'design_cov',
      projectId: PROJECT,
      versionId: 'design-1',
      sourceReferences: { specificationVersionId: 'prd-1', acceptanceCriteriaVersionId: 'ac-1' },
      designDirection: {
        id: 'direction_cov',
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
        guidelines: ['Keep spacing consistent'],
      },
      screens: [
        {
          id: 'screen_expenses',
          name: 'Expenses',
          featureIds: ['feat_expenses'],
          acceptanceCriterionIds: [],
          screenType: 'application',
          viewport: { width: 1440, height: 900 },
          device: 'desktop',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      createdAt: NOW,
      updatedAt: NOW,
    },
    downstreamArtifactStatus: {
      acNeedsReview: false,
      tasksNeedsReview: false,
      affectedRequirementIds: [],
    },
    ...overrides,
  }
}

function featureRow(project: ProjectRecord, featureId: string) {
  const model = buildRequirementCoverage(project)
  const row = model.features.find((entry) => entry.featureId === featureId)
  if (!row) throw new Error(`Missing coverage row for ${featureId}`)
  return { model, row }
}

describe('R39.5 requirement coverage model', () => {
  it('links canonical relationships and counts only fully linked features', () => {
    const { model, row } = featureRow(projectFixture(), 'feat_expenses')
    expect(model.status).toBe('ready')
    expect(model.summary.totalFeatures).toBe(3)
    expect(row.spec.state).toBe('linked')
    expect(row.spec.evidence[0]?.target).toEqual({ artifact: 'spec', sectionId: 'sec_expenses' })
    expect(row.ac.state).toBe('linked')
    expect(row.design.state).toBe('linked')
    expect(row.design.evidence[0]?.target).toEqual({
      artifact: 'design',
      screenId: 'screen_expenses',
    })
    expect(row.build.state).toBe('linked')
    // AC-003 belongs to subfeature Categories; its parent feature stays linked
    // via direct AC-001, and the subfeature criterion is implementation-linked.
    const subCriterion = row.criterionEvidence.find((entry) => entry.criterionId === 'AC-003')
    expect(subCriterion?.hasImplementationReference).toBe(false)
    expect(subCriterion?.verificationOnly).toBe(true)
    expect(row.fullyLinked).toBe(true)
    expect(model.summary.summaryText).toBe(
      '1 of 3 features have references across all applicable artifacts.',
    )
  })

  it('reports missing Spec mapping separately from not-generated Spec', () => {
    const { row } = featureRow(projectFixture(), 'feat_reports')
    expect(row.spec.state).toBe('missing')
    expect(row.ac.state).toBe('missing')
    expect(row.build.state).toBe('missing')
    // No screen and no task design reference establish UI-bearing evidence,
    // so Design applicability is unavailable rather than claimed missing/N-A.
    expect(row.design.state).toBe('unavailable')

    const noSpec = projectFixture({ prdWorkspaceState: null })
    const missing = featureRow(noSpec, 'feat_expenses')
    expect(missing.row.spec.state).toBe('not-generated')
    expect(missing.model.summary.notGeneratedArtifacts).toContain('spec')
  })

  it('marks stale section mappings unavailable instead of linked', () => {
    const doc = prdDocument({
      sectionMappings: [
        {
          sectionId: 'sec_deleted',
          headingText: 'Gone',
          level: 2,
          sourceFeatureIds: ['feat_expenses'],
        },
      ],
    })
    const { row, model } = featureRow(
      projectFixture({
        prdWorkspaceState: {
          document: doc,
          versions: [],
          conversations: [],
          activeConversationId: 'c',
        },
      }),
      'feat_expenses',
    )
    expect(row.spec.state).toBe('unavailable')
    expect(model.gaps.some((gap) => gap.category === 'stale-spec-mapping')).toBe(true)
  })

  it('treats backend-only stacks as design not-applicable without design penalty', () => {
    const project = projectFixture({
      designGenerationResult: null,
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
    const { row, model } = featureRow(project, 'feat_budgets')
    expect(row.design.state).toBe('not-applicable')
    expect(model.summary.notGeneratedArtifacts).not.toContain('design')
  })

  it('does not count verification-only tasks as implementation coverage', () => {
    const project = projectFixture()
    if (!project.taskWorkspaceState) throw new Error('workspace required')
    project.taskWorkspaceState = {
      ...project.taskWorkspaceState,
      tasks: project.taskWorkspaceState.tasks.filter((task) => task.id !== 'task_001'),
    }
    project.taskGenerationResult = null
    const { row, model } = featureRow(project, 'feat_expenses')
    expect(row.build.state).toBe('missing')
    expect(row.build.evidence[0]?.relation).toBe('verification-only')
    expect(model.gaps.some((gap) => gap.category === 'verification-only-build')).toBe(true)
  })

  it('keeps excluded features out of the denominator and reports boundary conflicts', () => {
    const canvas = canvasFixture()
    const excludedFeature = node({
      id: 'feat_ai',
      kind: 'feature',
      parentId: 'mod_core',
      title: 'AI suggestions',
      order: 9,
    })
    const withExclusion: ProjectFeatureCanvasState = {
      ...canvas,
      scopeExclusions: [
        {
          id: 'excl_ai',
          title: 'AI suggestions',
          reason: 'Out of scope for v1.',
          branchNodes: [excludedFeature],
          branchPositions: {},
        },
      ],
    }
    const project = projectFixture({ featureCanvasState: withExclusion })
    // A stale downstream criterion still references the excluded feature.
    if (!project.acceptanceCriteriaGenerationResult) throw new Error('ac required')
    project.acceptanceCriteriaGenerationResult = {
      ...project.acceptanceCriteriaGenerationResult,
      criteria: [
        ...project.acceptanceCriteriaGenerationResult.criteria,
        criterionSeed({ id: 'AC-099', featureId: 'feat_ai', title: 'Suggest a category' }),
      ],
    }
    const model = buildRequirementCoverage(project)
    expect(model.summary.totalFeatures).toBe(3)
    expect(model.features.some((row) => row.featureId === 'feat_ai')).toBe(false)
    expect(model.excludedConflicts).toHaveLength(1)
    expect(model.excludedConflicts[0]?.counts.ac).toBe(1)
  })

  it('marks affected linked rows needs-review without acknowledging anything', () => {
    const project = projectFixture({
      downstreamArtifactStatus: {
        acNeedsReview: true,
        tasksNeedsReview: true,
        affectedRequirementIds: ['sec_expenses'],
      },
    })
    const { row } = featureRow(project, 'feat_expenses')
    expect(row.spec.state).toBe('needs-review')
    expect(row.spec.evidence.length).toBeGreaterThan(0)
    expect(row.fullyLinked).toBe(false)
  })

  it('returns an unavailable model when no feature population can be established', () => {
    const model = buildRequirementCoverage(
      projectFixture({ featureCanvasState: null, initialPrdHandoff: null }),
    )
    expect(model.status).toBe('unavailable')
    expect(model.summary.summaryText).toBe('Requirement coverage cannot be calculated yet.')
    expect(model.summary.summaryText).not.toContain('100%')
  })
})
