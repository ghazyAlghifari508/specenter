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
import {
  parseScreenArchetype,
  resolveFrameDisplaySize,
} from '@/features/design/domain/frame-document'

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

/**
 * R38.36.1 §11 — output-based verification through the real mock
 * generation service and project persistence. Assertions target the
 * generated HTML itself (journey clustering, intent compositions,
 * Design Direction tokens, preserved history on regeneration), never
 * hand-built demonstration markup.
 */
describe('R38.36.1 generated output (mock service)', () => {
  const service = createMockDesignGenerationService()

  function node(
    partial: Partial<FeatureHierarchyNode> &
      Pick<FeatureHierarchyNode, 'id' | 'kind' | 'parentId' | 'title'>,
  ): FeatureHierarchyNode {
    return { description: '', priority: null, order: 0, ...partial }
  }

  function seedCriterion(
    id: string,
    featureId: string,
    title: string,
    order: number,
  ): AcceptanceCriterionSeed {
    return {
      id,
      displayId: id,
      featureId,
      moduleTitle: 'Shop',
      sourceRequirementIds: ['sec_1'],
      title,
      givenText: 'Given a shopper is browsing.',
      whenText: 'When the shopper acts.',
      thenText: 'Then the expected outcome happens.',
      additionalConditions: [],
      scenarioType: 'happy-path',
      order,
    }
  }

  function commerceNodes(): FeatureHierarchyNode[] {
    return [
      node({ id: 'root', kind: 'project', parentId: null, title: 'Cartflow', order: 0 }),
      node({ id: 'mod_shop', kind: 'module', parentId: 'root', title: 'Shop', order: 0 }),
      node({
        id: 'mod_booking',
        kind: 'module',
        parentId: 'root',
        title: 'Booking',
        order: 1,
      }),
      node({
        id: 'feat_signin',
        kind: 'feature',
        parentId: 'mod_shop',
        title: 'Sign in',
        order: 0,
      }),
      node({
        id: 'feat_register',
        kind: 'feature',
        parentId: 'mod_shop',
        title: 'Register account',
        order: 1,
      }),
      node({
        id: 'feat_catalog',
        kind: 'feature',
        parentId: 'mod_shop',
        title: 'Product catalog',
        description: 'Browse and buy products.',
        order: 2,
      }),
      node({
        id: 'feat_product_detail',
        kind: 'subfeature',
        parentId: 'feat_catalog',
        title: 'Product detail',
        order: 0,
      }),
      node({
        id: 'feat_manage',
        kind: 'feature',
        parentId: 'mod_shop',
        title: 'Product management',
        order: 3,
      }),
      node({
        id: 'feat_booking',
        kind: 'feature',
        parentId: 'mod_booking',
        title: 'Appointment booking',
        description: 'Book a visit.',
        order: 4,
      }),
      node({
        id: 'feat_availability',
        kind: 'feature',
        parentId: 'mod_booking',
        title: 'Availability and schedule',
        order: 5,
      }),
      node({
        id: 'feat_my_bookings',
        kind: 'feature',
        parentId: 'mod_booking',
        title: 'My bookings',
        order: 6,
      }),
      node({
        id: 'feat_checkout',
        kind: 'feature',
        parentId: 'mod_shop',
        title: 'Checkout',
        order: 7,
      }),
      node({
        id: 'feat_order_status',
        kind: 'feature',
        parentId: 'mod_shop',
        title: 'Order status',
        order: 8,
      }),
    ]
  }

  function commerceProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
    const gen: AcceptanceCriteriaGenerationResult = {
      operationId: 'op_cartflow',
      projectId: 'proj_cartflow',
      projectName: 'Cartflow',
      sourcePrdRevision: 'prd_rev_1',
      sourceMeaningfulPrdRevision: 'prd_rev_1',
      sourceFeatureRevision: 'feat_rev_1',
      criteria: [
        seedCriterion('AC-101', 'feat_signin', 'User can sign in', 0),
        seedCriterion('AC-102', 'feat_register', 'User can create an account', 1),
        seedCriterion('AC-103', 'feat_catalog', 'User can browse products', 2),
        seedCriterion('AC-104', 'feat_booking', 'User can book an appointment', 3),
        seedCriterion('AC-105', 'feat_availability', 'Available slots are shown', 4),
        seedCriterion('AC-106', 'feat_checkout', 'User can place an order', 5),
      ],
      generatedAt: NOW,
    }
    const nodes = commerceNodes()
    return {
      ...project(),
      id: 'proj_cartflow',
      name: 'Cartflow',
      prdWorkspaceState: {
        document: { ...document(), id: 'prd_cartflow', projectId: 'proj_cartflow' },
        versions: [],
        conversations: [],
        activeConversationId: 'conv_prd',
      },
      featureCanvasState: {
        projectId: 'proj_cartflow',
        hierarchyRevision: 'feat_rev_1',
        discoveryRevision: 'disc_rev_1',
        stackRevision: 'stack_rev_1',
        nodes,
        positions: {},
        hasInitialLayout: false,
        collapsedIds: [],
        updatedAt: NOW,
      },
      acceptanceCriteriaGenerationResult: gen,
      acWorkspaceState: createAcWorkspaceFromGeneration('proj_cartflow', gen, NOW, nodes),
      designGenerationResult: null,
      designGenerationHistory: undefined,
      ...overrides,
    }
  }

  it('clusters journeys and renders distinct intent compositions for a commerce+booking project', async () => {
    const currentProject = commerceProject()
    const result = await service.generateDesign({
      operationId: 'designgen_cartflow_1',
      project: currentProject,
      document: currentProject.prdWorkspaceState!.document,
      acWorkspace: currentProject.acWorkspaceState!,
      delayMs: 0,
    })

    expect(result.designDirection.designSystemPreset).toBe('commerce-warm')
    expect(result.screens.map((screen) => screen.name)).toEqual([
      'Sign in',
      'Product catalog',
      'Product management',
      'Appointment booking',
      'My bookings',
      'Checkout',
      'Order status',
    ])
    const byName = new Map(result.screens.map((screen) => [screen.name, screen]))
    // §4 journey clustering: one auth screen, one booking screen, one
    // catalog screen; management surfaces keep their own screens.
    expect(byName.get('Sign in')!.featureIds).toContain('feat_register')
    expect(byName.get('Appointment booking')!.featureIds).toContain('feat_availability')
    expect(byName.get('Product catalog')!.featureIds).toContain('feat_product_detail')
    expect(byName.get('Sign in')!.acceptanceCriterionIds).toEqual(
      expect.arrayContaining(['AC-101', 'AC-102']),
    )
    expect(byName.get('Appointment booking')!.acceptanceCriterionIds).toEqual(
      expect.arrayContaining(['AC-104', 'AC-105']),
    )
    const archetypes = result.screens.map((screen) => parseScreenArchetype(screen.html ?? ''))
    expect(archetypes).toEqual([
      'auth',
      'catalog',
      'manage',
      'booking',
      'bookings',
      'checkout',
      'order-status',
    ])
    expect(new Set(archetypes).size).toBe(result.screens.length)
    for (const screen of result.screens) {
      const html = screen.html ?? ''
      // §2: the rejected capability-detail template never appears.
      expect(html).not.toContain('Highlights')
      expect(html).not.toContain('>Share<')
      expect(html).not.toContain('>Archive<')
      // §6: the automatic commerce direction reaches every document.
      expect(html).toContain('--primary:#c2410c')
      expect(html).toContain('--radius:12px')
      expect(html).toContain('--space:18px')
      // §7: inline SVG icons/imagery render in every composition.
      expect(html).toContain('<svg')
    }
    expect(byName.get('Product catalog')!.html).toContain('Add</button>')
    expect(byName.get('Appointment booking')!.html).toContain('Confirm booking')
    expect(byName.get('My bookings')!.html).toContain('Reschedule')
    expect(byName.get('Checkout')!.html).toContain('Place order')
    expect(byName.get('Order status')!.html).toContain('View invoice')
    expect(byName.get('Product management')!.html).toContain('<table')
  })

  it('regenerates into a new version preserving the previous artifact, positions, and Spec/AC state', async () => {
    const currentProject = commerceProject()
    seedMockProjectLibrary({ ownerId: OWNER, projects: [currentProject] })
    const projectService = createMockProjectService()
    const first = await service.generateDesign({
      operationId: 'designgen_cartflow_1',
      project: currentProject,
      document: currentProject.prdWorkspaceState!.document,
      acWorkspace: currentProject.acWorkspaceState!,
      delayMs: 0,
    })
    const saved = await projectService.saveDesignGenerationResult({
      ownerId: OWNER,
      projectId: currentProject.id,
      result: first,
      delayMs: 0,
    })
    const firstScreen = saved.designGenerationResult!.screens.find(
      (screen) => screen.name === 'Sign in',
    )!
    await projectService.updateDesignLayout({
      ownerId: OWNER,
      projectId: currentProject.id,
      screens: [{ id: firstScreen.id, position: { x: 321, y: 654 } }],
      delayMs: 0,
    })
    const before = await projectService.getProject({
      ownerId: OWNER,
      projectId: currentProject.id,
    })
    expect(before).not.toBeNull()
    const second = await service.generateDesign({
      operationId: 'designgen_cartflow_2',
      project: before!,
      document: before!.prdWorkspaceState!.document,
      acWorkspace: before!.acWorkspaceState!,
      regenerate: true,
      delayMs: 0,
    })
    expect(second.versionId).toBe('designver_proj_cartflow_2')
    const regenerated = await projectService.saveDesignGenerationResult({
      ownerId: OWNER,
      projectId: currentProject.id,
      result: second,
      delayMs: 0,
    })
    expect(regenerated.designGenerationResult?.versionId).toBe('designver_proj_cartflow_2')
    // §8: the replaced artifact is preserved in design history.
    expect(regenerated.designGenerationHistory).toHaveLength(1)
    expect(regenerated.designGenerationHistory?.[0]?.versionId).toBe('designver_proj_cartflow_1')
    expect(regenerated.designGenerationHistory?.[0]?.screens.map((screen) => screen.id)).toEqual(
      first.screens.map((screen) => screen.id),
    )
    // §8: frame identity and user-moved position survive by screen id.
    expect(
      regenerated.designGenerationResult!.screens.find((screen) => screen.id === firstScreen.id)!
        .position,
    ).toEqual({ x: 321, y: 654 })
    // §8: Spec/AC/Tasks state is never rewritten by regeneration.
    expect(regenerated.prdWorkspaceState).toEqual(before!.prdWorkspaceState)
    expect(regenerated.acWorkspaceState).toEqual(before!.acWorkspaceState)
    expect(regenerated.taskGenerationResult).toEqual(before!.taskGenerationResult)
  })

  it('renders a visually different editorial project with its own direction', async () => {
    const editorialNodes = [
      node({ id: 'ed_root', kind: 'project', parentId: null, title: 'Atelier Norte', order: 0 }),
      node({
        id: 'ed_gallery',
        kind: 'feature',
        parentId: 'ed_root',
        title: 'Portfolio gallery',
        description: 'Selected photographs.',
        order: 0,
      }),
      node({
        id: 'ed_projects',
        kind: 'subfeature',
        parentId: 'ed_gallery',
        title: 'Selected projects',
        order: 0,
      }),
      node({
        id: 'ed_featured',
        kind: 'feature',
        parentId: 'ed_root',
        title: 'Featured work',
        order: 1,
      }),
      node({
        id: 'ed_about',
        kind: 'feature',
        parentId: 'ed_root',
        title: 'About the studio',
        order: 2,
      }),
    ]
    const gen: AcceptanceCriteriaGenerationResult = {
      operationId: 'op_atelier',
      projectId: 'proj_atelier',
      projectName: 'Atelier Norte',
      sourcePrdRevision: 'prd_rev_1',
      sourceMeaningfulPrdRevision: 'prd_rev_1',
      sourceFeatureRevision: 'feat_rev_1',
      criteria: [
        seedCriterion('AC-201', 'ed_gallery', 'Gallery shows selected work', 0),
        seedCriterion('AC-202', 'ed_featured', 'Featured work is highlighted', 1),
        seedCriterion('AC-203', 'ed_about', 'Studio story is readable', 2),
      ],
      generatedAt: NOW,
    }
    const currentProject: ProjectRecord = {
      ...project(),
      id: 'proj_atelier',
      name: 'Atelier Norte',
      prdWorkspaceState: {
        document: { ...document(), id: 'prd_atelier', projectId: 'proj_atelier' },
        versions: [],
        conversations: [],
        activeConversationId: 'conv_prd',
      },
      featureCanvasState: {
        projectId: 'proj_atelier',
        hierarchyRevision: 'feat_rev_1',
        discoveryRevision: 'disc_rev_1',
        stackRevision: 'stack_rev_1',
        nodes: editorialNodes,
        positions: {},
        hasInitialLayout: false,
        collapsedIds: [],
        updatedAt: NOW,
      },
      techStackDraft: buildStackDraft('proj_atelier', [
        { categoryId: 'frontend', technologyId: 'react', rationale: 'Customer interface.' },
      ]),
      acceptanceCriteriaGenerationResult: gen,
      acWorkspaceState: createAcWorkspaceFromGeneration('proj_atelier', gen, NOW, editorialNodes),
      designGenerationResult: null,
      designDirection: null,
    }
    const result = await service.generateDesign({
      operationId: 'designgen_atelier_1',
      project: currentProject,
      document: currentProject.prdWorkspaceState!.document,
      acWorkspace: currentProject.acWorkspaceState!,
      delayMs: 0,
    })
    expect(result.designDirection.designSystemPreset).toBe('editorial')
    expect(result.screens.map((screen) => screen.name)).toEqual([
      'Portfolio gallery',
      'Featured work',
      'About the studio',
    ])
    for (const screen of result.screens) {
      const html = screen.html ?? ''
      expect(html).toContain('--primary:#1c1917')
      expect(html).not.toContain('--primary:#c2410c')
      expect(html).not.toContain('Highlights')
    }
    // Unsupported-for-commerce structures degrade to the honest content
    // composition built from the feature's own sections (§9).
    expect(result.screens[0]!.html).toContain('Selected projects')
  })

  it('lets a recorded Design Direction selection win over the automatic domain preset', async () => {
    const recorded = {
      id: 'direction_recorded_cartflow',
      source: 'selected',
      designSystemPreset: 'finance-steady',
      websiteTemplate: null,
      typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
      colorPalette: {
        primary: '#047857',
        background: '#f7f9fb',
        surface: '#ffffff',
        onSurface: '#0f172a',
      },
      tokens: { radius: '8px', spacing: '16px', 'font-size-base': '16px' },
      guidelines: ['Recorded selection.'],
    } satisfies NonNullable<ProjectRecord['designDirection']>
    const currentProject = commerceProject({ designDirection: recorded })
    const result = await service.generateDesign({
      operationId: 'designgen_cartflow_recorded',
      project: currentProject,
      document: currentProject.prdWorkspaceState!.document,
      acWorkspace: currentProject.acWorkspaceState!,
      delayMs: 0,
    })
    expect(result.designDirection.designSystemPreset).toBe('finance-steady')
    expect(result.screens[0]!.html).toContain('--primary:#047857')
    expect(result.screens[0]!.html).not.toContain('--primary:#c2410c')
  })
})
