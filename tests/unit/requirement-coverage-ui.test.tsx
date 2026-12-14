// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import {
  computeHierarchyRevision,
  type FeatureHierarchyNode,
  type ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { RequirementCoverageDialog } from '@/features/tasks/components/requirement-coverage-dialog'
import { buildRequirementCoverage } from '@/features/tasks/domain/requirement-coverage'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import type { PrdDocument } from '@/schemas/prd'
import type { TaskGenerationResult } from '@/schemas/task'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const PROJECT = 'proj_coverage_ui'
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

function projectFixture(): ProjectRecord {
  const nodes: FeatureHierarchyNode[] = [
    node({ id: 'root', kind: 'project', title: 'Coverage UI', order: 0 }),
    node({ id: 'mod_core', kind: 'module', parentId: 'root', title: 'Core', order: 0 }),
    node({
      id: 'feat_expenses',
      kind: 'feature',
      parentId: 'mod_core',
      title: 'Expenses',
      order: 0,
    }),
    node({ id: 'feat_budgets', kind: 'feature', parentId: 'mod_core', title: 'Budgets', order: 1 }),
  ]
  const canvas: ProjectFeatureCanvasState = {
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
  }
  const document: PrdDocument = {
    id: 'doc_ui',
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
        { type: 'paragraph', content: [{ type: 'text', text: 'Record expenses.' }] },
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
  const acGeneration = {
    operationId: 'op_ac_ui',
    projectId: PROJECT,
    projectName: 'Coverage UI',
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
        givenText: 'Signed in.',
        whenText: 'Submitted.',
        thenText: 'Saved.',
        additionalConditions: [],
        scenarioType: null,
      },
    ],
    generatedAt: NOW,
  }
  const acWorkspace = createAcWorkspaceFromGeneration(PROJECT, acGeneration, NOW)
  const taskGeneration: TaskGenerationResult = {
    operationId: 'op_tasks_ui',
    projectId: PROJECT,
    sourcePrdRevision: 'prd-1',
    sourceAcRevision: 'ac-1',
    sourceFeatureRevision: 'features-1',
    sourceStackRevision: 'stack-1',
    sourceDesignRevision: 'design-1',
    tasks: [
      {
        id: 'task_001',
        displayId: 'T-001',
        title: 'Build expense form',
        description: 'Create the form.',
        groupId: 'features',
        featureIds: ['feat_expenses'],
        sourceRequirementIds: ['sec_expenses'],
        sourceCriterionIds: ['AC-001'],
        prerequisiteTaskIds: [],
        status: 'To do',
        designReferences: [
          { designVersionId: 'design-1', screenId: 'screen_expenses', relationship: 'implements' },
        ],
      },
    ],
    generatedAt: NOW,
  }
  const design: ProjectDesignArtifact = {
    id: 'design_ui',
    projectId: PROJECT,
    versionId: 'design-1',
    sourceReferences: {
      specificationVersionId: 'prd-1',
      acceptanceCriteriaVersionId: acWorkspace.revision,
    },
    designDirection: {
      id: 'direction_ui',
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
        name: 'Expenses screen',
        featureIds: ['feat_expenses'],
        acceptanceCriterionIds: ['AC-001'],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        device: 'desktop',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    createdAt: NOW,
    updatedAt: NOW,
  }
  return {
    id: PROJECT,
    ownerId: 'owner_ui',
    name: 'Coverage UI',
    description: '',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    mainPreview: { kind: 'prd', documentLabel: 'Spec' },
    acceptancePreview: null,
    taskGraphPreview: null,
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
    prdWorkspaceState: { document, versions: [], conversations: [], activeConversationId: 'conv' },
    acWorkspaceState: acWorkspace,
    acceptanceCriteriaGenerationResult: acGeneration,
    taskGenerationResult: taskGeneration,
    taskWorkspaceState: initializeTaskWorkspace(PROJECT, taskGeneration, NOW),
    designGenerationResult: design,
    downstreamArtifactStatus: {
      acNeedsReview: false,
      tasksNeedsReview: false,
      affectedRequirementIds: [],
    },
  }
}

let container: HTMLDivElement
let root: Root

beforeAll(() => {
  // Base UI portals/dialog primitives may probe layout APIs absent in jsdom.
  Element.prototype.getAnimations ??= () => []
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  document.body.innerHTML = ''
})

function renderDialog(onNavigate = vi.fn()) {
  const model = buildRequirementCoverage(projectFixture())
  act(() => {
    root.render(
      <RequirementCoverageDialog
        open={model.status !== 'unavailable'}
        model={model}
        onOpenChange={() => undefined}
        onNavigate={onNavigate}
      />,
    )
  })
  return onNavigate
}

function clickButton(predicate: (button: HTMLButtonElement) => boolean) {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(predicate)
  if (!button) throw new Error('button not found')
  act(() => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  return button
}

describe('RequirementCoverageDialog', () => {
  it('renders the summary, feature rows, and disclaimer', () => {
    renderDialog()
    expect(document.body.textContent).toContain(
      '1 of 2 features have references across all applicable artifacts.',
    )
    expect(document.body.textContent).toContain('Expenses')
    expect(document.body.textContent).toContain('Budgets')
    expect(document.body.textContent).toContain(
      'planning relationships, not implementation results',
    )
    expect(document.body.textContent).toContain('Planning gaps')
  })

  it('filters to features with gaps and expands evidence with source navigation', () => {
    const onNavigate = renderDialog()
    clickButton((button) => button.textContent?.trim() === 'With gaps')
    expect(document.body.textContent).toContain('Budgets')
    // Fully-linked feature row is filtered out of the matrix (gaps list may still mention it).
    const rowButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).filter(
      (button) => button.getAttribute('aria-label')?.startsWith('Expenses'),
    )
    expect(rowButtons).toHaveLength(0)

    clickButton((button) => button.getAttribute('aria-label')?.startsWith('Budgets') === true)
    clickButton((button) => button.textContent?.trim() === 'All features')
    clickButton((button) => button.getAttribute('aria-label')?.startsWith('Expenses') === true)
    expect(document.body.textContent).toContain('Acceptance criteria detail')
    clickButton((button) => button.getAttribute('aria-label')?.startsWith('Open AC-001') === true)
    expect(onNavigate).toHaveBeenCalledWith({ artifact: 'ac', criterionId: 'AC-001' })
  })
})
