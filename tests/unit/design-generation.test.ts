import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  resolveArtifactAvailability,
  resolveArtifactDestination,
  resolveDesignApplicability,
  resolveDesignGenerationEligibility,
} from '@/features/projects/domain/artifact-availability'
import type { AcWorkspaceState } from '@/schemas/ac'
import type { PrdDocument } from '@/schemas/prd'
import type { AcceptanceCriteriaGenerationResult, AcceptanceCriterionSeed } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import { DesignGenerationError } from '@/services/design-generation'
import { createMockDesignGenerationService } from '@/services/mock/design-generation'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { createMockProjectService, seedMockProjectLibrary } from '@/services/mock/projects'
import { buildStackDraft } from './prd-generation.fixtures'
import { resolveFrameDisplaySize } from '@/features/design/domain/frame-document'

const NOW = '2026-12-12T10:00:00.000Z'
const OWNER = 'owner_design_gen'
const mockStorage = new Map<string, string>()

beforeEach(() => {
  mockStorage.clear()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => mockStorage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        mockStorage.set(key, value)
      },
      removeItem: (key: string) => {
        mockStorage.delete(key)
      },
      clear: () => mockStorage.clear(),
      key: (index: number) => Array.from(mockStorage.keys())[index] ?? null,
      get length() {
        return mockStorage.size
      },
    },
  })
})

afterEach(() => vi.unstubAllGlobals())

function nodes(): FeatureHierarchyNode[] {
  return [
    {
      id: 'project_root',
      kind: 'project',
      parentId: null,
      title: 'Fintrack',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'module_transactions',
      kind: 'module',
      parentId: 'project_root',
      title: 'Transactions',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'module_reports',
      kind: 'module',
      parentId: 'project_root',
      title: 'Reports',
      description: '',
      priority: null,
      order: 1,
    },
    {
      id: 'feat_add_transaction',
      kind: 'feature',
      parentId: 'module_transactions',
      title: 'Add transaction',
      description: 'Record an expense.',
      priority: 'must-have',
      order: 0,
    },
    {
      id: 'feat_email_receipt',
      kind: 'subfeature',
      parentId: 'feat_add_transaction',
      title: 'Email receipt',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'feat_monthly_report',
      kind: 'feature',
      parentId: 'module_reports',
      title: 'Monthly spending report',
      description: 'Review spending by month.',
      priority: 'optional',
      order: 0,
    },
  ]
}

function document(): PrdDocument {
  return {
    id: 'prd_fintrack',
    projectId: 'proj_fintrack',
    documentRevision: 'prd_rev_1',
    meaningfulRevision: 'prd_rev_1',
    content: { type: 'doc', content: [] },
    sectionMappings: [],
    sourceDiscoveryRevision: 'disc_rev_1',
    sourceStackRevision: 'stack_rev_1',
    sourceFeatureRevision: 'feat_rev_1',
    updatedAt: NOW,
  }
}

function criteriaSeeds(): AcceptanceCriterionSeed[] {
  return [
    {
      id: 'AC-001',
      displayId: 'AC-001',
      featureId: 'feat_add_transaction',
      moduleTitle: 'Transactions',
      sourceRequirementIds: ['sec_4_2'],
      title: 'Record a valid expense',
      givenText: 'The user is signed in.',
      whenText: 'A valid expense is submitted.',
      thenText: 'The transaction is saved.',
      additionalConditions: [],
      scenarioType: 'happy-path',
      order: 0,
    },
    {
      id: 'AC-002',
      displayId: 'AC-002',
      featureId: 'feat_monthly_report',
      moduleTitle: 'Reports',
      sourceRequirementIds: ['sec_5_1'],
      title: 'Review monthly spending',
      givenText: 'The user has recorded expenses.',
      whenText: 'A monthly report is opened.',
      thenText: 'The spending total is displayed.',
      additionalConditions: [],
      scenarioType: 'happy-path',
      order: 1,
    },
    {
      id: 'AC-003',
      displayId: 'AC-003',
      featureId: 'feat_email_receipt',
      moduleTitle: 'Transactions',
      sourceRequirementIds: ['sec_4_3'],
      title: 'Receive an email receipt',
      givenText: 'A valid expense is submitted.',
      whenText: 'The transaction is saved.',
      thenText: 'A receipt email is sent.',
      additionalConditions: [],
      scenarioType: 'happy-path',
      order: 2,
    },
  ]
}

function generation(): AcceptanceCriteriaGenerationResult {
  return {
    operationId: 'op_ac_design',
    projectId: 'proj_fintrack',
    projectName: 'Fintrack',
    sourcePrdRevision: 'prd_rev_1',
    sourceMeaningfulPrdRevision: 'prd_rev_1',
    sourceFeatureRevision: 'feat_rev_1',
    criteria: criteriaSeeds(),
    generatedAt: NOW,
  }
}

function workspace(): AcWorkspaceState {
  return createAcWorkspaceFromGeneration('proj_fintrack', generation(), NOW, nodes())
}

function project(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  const [fixture] = createSourceProjectFixtures(OWNER)
  return {
    ...fixture!,
    id: 'proj_fintrack',
    planningStage: 'workspace',
    prdWorkspaceState: {
      document: document(),
      versions: [],
      conversations: [],
      activeConversationId: 'conv_prd',
    },
    featureCanvasState: {
      projectId: 'proj_fintrack',
      hierarchyRevision: 'feat_rev_1',
      discoveryRevision: 'disc_rev_1',
      stackRevision: 'stack_rev_1',
      nodes: nodes(),
      positions: {},
      hasInitialLayout: false,
      collapsedIds: [],
      updatedAt: NOW,
    },
    techStackDraft: buildStackDraft('proj_fintrack', [
      { categoryId: 'frontend', technologyId: 'react', rationale: 'Customer interface.' },
    ]),
    acceptanceCriteriaGenerationResult: generation(),
    acWorkspaceState: workspace(),
    designGenerationResult: null,
    ...overrides,
  }
}

describe('mock design generation', () => {
  const service = createMockDesignGenerationService()

  it('builds deterministic screens from the confirmed features and criteria', async () => {
    const currentProject = project()
    const currentWorkspace = workspace()

    const result = await service.generateDesign({
      operationId: 'designgen_test_1',
      project: currentProject,
      document: document(),
      acWorkspace: currentWorkspace,
      delayMs: 0,
    })

    expect(result.projectId).toBe('proj_fintrack')
    expect(result.sourceReferences).toEqual({
      specificationVersionId: 'prd_rev_1',
      acceptanceCriteriaVersionId: currentWorkspace.revision,
      designDirectionId: result.designDirection.id,
    })
    expect(result.designDirection.source).toBe('deterministic-default')

    // One screen per top-level feature; subfeatures fold into their parent.
    expect(result.screens.map((screen) => screen.name)).toEqual([
      'Add transaction',
      'Monthly spending report',
    ])
    const addTransaction = result.screens[0]!
    expect(addTransaction.featureIds).toContain('feat_add_transaction')
    expect(addTransaction.featureIds).toContain('feat_email_receipt')
    expect(addTransaction.viewport).toEqual({ width: 1440, height: 900 })

    const expectedForAdd = currentWorkspace.criteria
      .filter(
        (criterion) =>
          criterion.featureId === 'feat_add_transaction' ||
          criterion.featureId === 'feat_email_receipt',
      )
      .map((criterion) => criterion.id)
    expect(addTransaction.acceptanceCriterionIds).toEqual(expect.arrayContaining(expectedForAdd))
    expect(addTransaction.acceptanceCriterionIds).toHaveLength(expectedForAdd.length)

    // R38.34: every screen carries its canonical HTML document, built from
    // the resolved Design Direction, with non-overlapping initial bounds.
    for (const screen of result.screens) {
      expect(screen.html).toContain('<!DOCTYPE html>')
      expect(screen.html).toContain(screen.name)
      expect(screen.html).toContain(result.designDirection.colorPalette.primary)
      expect(screen.html).not.toContain('<script')
      expect(screen.position).toBeDefined()
    }
    const boxes = result.screens.map((screen) => {
      const x = screen.position!.x
      const y = screen.position!.y
      // R38.35.1: generated positions come from ACTUAL display sizes
      // (trusted full-page heights), so non-overlap is checked truthfully.
      const displaySize = resolveFrameDisplaySize(screen, screen.html ?? '')
      return {
        left: x,
        top: y,
        right: x + displaySize.width,
        bottom: y + 28 + displaySize.height,
      }
    })
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i]!
        const b = boxes[j]!
        expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).toBe(
          false,
        )
      }
    }
  })

  it('rejects when criteria are missing', async () => {
    const emptyWorkspace: AcWorkspaceState = { ...workspace(), criteria: [] }
    await expect(
      service.generateDesign({
        operationId: 'designgen_test_2',
        project: project(),
        document: document(),
        acWorkspace: emptyWorkspace,
        delayMs: 0,
      }),
    ).rejects.toMatchObject({ code: 'missing-prerequisites' })
  })

  it('rejects a second generation once a design is committed', async () => {
    const first = await service.generateDesign({
      operationId: 'designgen_test_3',
      project: project(),
      document: document(),
      acWorkspace: workspace(),
      delayMs: 0,
    })
    await expect(
      service.generateDesign({
        operationId: 'designgen_test_4',
        project: project({ designGenerationResult: first }),
        document: document(),
        acWorkspace: workspace(),
        delayMs: 0,
      }),
    ).rejects.toMatchObject({ code: 'existing-artifact' })
  })

  it('rejects with not-applicable for a backend-only stack', async () => {
    const backendOnly = project({
      techStackDraft: buildStackDraft('proj_fintrack', [
        { categoryId: 'backend-framework', technologyId: 'fastapi', rationale: 'API only.' },
        { categoryId: 'database', technologyId: 'postgresql', rationale: 'Storage.' },
      ]),
    })

    expect(resolveDesignApplicability(backendOnly)).toBe('not-applicable')
    expect(resolveDesignGenerationEligibility(backendOnly)).toMatchObject({
      eligible: false,
      reason: 'not-applicable',
    })
    await expect(
      service.generateDesign({
        operationId: 'designgen_test_5',
        project: backendOnly,
        document: document(),
        acWorkspace: workspace(),
        delayMs: 0,
      }),
    ).rejects.toMatchObject({ code: 'not-applicable' })
  })

  it('rejects with cancelled when the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      service.generateDesign({
        operationId: 'designgen_test_6',
        project: project(),
        document: document(),
        acWorkspace: workspace(),
        signal: controller.signal,
        delayMs: 30,
      }),
    ).rejects.toBeInstanceOf(DesignGenerationError)
    await expect(
      service.generateDesign({
        operationId: 'designgen_test_6b',
        project: project(),
        document: document(),
        acWorkspace: workspace(),
        signal: controller.signal,
        delayMs: 30,
      }),
    ).rejects.toMatchObject({ code: 'cancelled' })
  })

  it('commits through the project service and unlocks only Design', async () => {
    const currentProject = project()
    seedMockProjectLibrary({ ownerId: OWNER, projects: [currentProject] })
    const projectService = createMockProjectService()

    const result = await service.generateDesign({
      operationId: 'designgen_test_7',
      project: currentProject,
      document: document(),
      acWorkspace: workspace(),
      delayMs: 0,
    })
    const updated = await projectService.saveDesignGenerationResult({
      ownerId: OWNER,
      projectId: currentProject.id,
      result,
      delayMs: 0,
    })

    expect(updated.designGenerationResult?.id).toBe(result.id)
    expect(resolveArtifactAvailability(updated)).toEqual({
      prd: true,
      ac: true,
      design: true,
      tasks: false,
    })
    expect(resolveArtifactDestination(updated, 'tasks')).toBe('design')
    expect(resolveArtifactDestination(updated, 'design')).toBe('design')

    // The committed artifact cannot be overwritten by a duplicate save.
    await expect(
      projectService.saveDesignGenerationResult({
        ownerId: OWNER,
        projectId: currentProject.id,
        result,
        delayMs: 0,
      }),
    ).rejects.toThrow('A design artifact already exists for this project.')
  })

  it('persists frame position, device, and canvas viewport without touching content', async () => {
    const currentProject = project()
    seedMockProjectLibrary({ ownerId: OWNER, projects: [currentProject] })
    const projectService = createMockProjectService()

    const result = await service.generateDesign({
      operationId: 'designgen_test_8',
      project: currentProject,
      document: document(),
      acWorkspace: workspace(),
      delayMs: 0,
    })
    await projectService.saveDesignGenerationResult({
      ownerId: OWNER,
      projectId: currentProject.id,
      result,
      delayMs: 0,
    })

    const first = result.screens[0]!
    const second = result.screens[1]!
    const updated = await projectService.updateDesignLayout({
      ownerId: OWNER,
      projectId: currentProject.id,
      screens: [{ id: first.id, position: { x: 321, y: 654 }, device: 'mobile' }],
      canvasState: {
        viewport: { zoom: 0.5, pan: { x: 12, y: -34 } },
        selectedScreenId: first.id,
      },
      delayMs: 0,
    })

    const artifact = updated.designGenerationResult!
    const patched = artifact.screens.find((screen) => screen.id === first.id)!
    expect(patched.position).toEqual({ x: 321, y: 654 })
    expect(patched.device).toBe('mobile')
    // Content identity is preserved: html, criteria links, updatedAt.
    expect(patched.html).toBe(first.html)
    expect(patched.acceptanceCriterionIds).toEqual(first.acceptanceCriterionIds)
    expect(patched.updatedAt).toBe(first.updatedAt)
    // Untouched screens keep their generated layout.
    const untouched = artifact.screens.find((screen) => screen.id === second.id)!
    expect(untouched.position).toEqual(second.position)
    expect(untouched.device).toBeUndefined()
    expect(artifact.canvasState).toEqual({
      viewport: { zoom: 0.5, pan: { x: 12, y: -34 } },
      selectedScreenId: first.id,
    })
  })
})
