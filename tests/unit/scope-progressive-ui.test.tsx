// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { FeatureCanvasPage } from '@/features/feature-canvas/feature-canvas-page'
import { FeatureFlow } from '@/features/feature-canvas/components/feature-flow'
import {
  buildScopeNodeId,
  type ScopeProvisionalProgress,
} from '@/features/feature-canvas/domain/generation/provisional-scope'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeHierarchyLayoutPositions } from '@/features/feature-canvas/layout/elk-layout'
import {
  useScopeGeneration,
  type ScopeGenerationState,
} from '@/features/feature-canvas/hooks/use-scope-generation'
import { useFeatureCanvasStore } from '@/features/feature-canvas/store/feature-canvas-store'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { ThemeProvider } from '@/lib/theme'
import type { ProjectRecord } from '@/schemas/project'
import { serverProjectService } from '@/services/project-client'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'

const aiFunctionsMocks = vi.hoisted(() => ({
  recoverFeatureGenerationFn: vi.fn(),
  getAiOperationStatusFn: vi.fn(),
  startFeatureGenerationFn: vi.fn(),
}))

vi.mock('@/services/ai-functions', () => aiFunctionsMocks)
vi.mock('@/services/billing-client', async () => {
  const { createMockBillingService } = await import('@/services/mock/billing')
  return { serverBillingService: createMockBillingService({ requireSession: false }) }
})

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const OP_1 = '44444444-4444-4444-8444-444444444444'
const OP_2 = '55555555-5555-4555-8555-555555555555'

function createPendingProject(overrides?: Partial<ProjectRecord>): ProjectRecord {
  const projectId = 'proj_progressive_ui'
  const confirmedDiscovery = {
    projectId,
    projectName: 'BudgetMate',
    platform: 'web' as const,
    ideaText: 'Track household spending and savings.',
    categoryKey: 'finance-fintrack' as const,
    analysisSummary: 'Household budget tracker.',
    items: [],
    confirmedAt: '2026-12-29T00:00:00.000Z',
  }
  const techStackDraft = createDraftFromBaseline({
    projectId,
    baseline: buildRecommendedBaseline({
      projectName: 'BudgetMate',
      confirmedDiscovery,
      mode: 'complete',
      platform: 'web',
    }),
  })
  techStackDraft.compatibility = evaluateStackCompatibility(techStackDraft)
  return {
    id: projectId,
    ownerId: 'owner_1',
    name: 'BudgetMate',
    description: 'Track household spending and savings.',
    platform: 'web',
    lifecycle: 'active',
    planningStage: 'tech-stack',
    isDraft: true,
    revision: 2,
    discoveryWriteRevision: 1,
    techStackWriteRevision: 3,
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
    archivedAt: null,
    confirmedDiscovery,
    techStackDraft,
    featureGenerationHandoff: null,
    mainPreview: {
      kind: 'brief',
      documentLabel: 'Tech Stack',
      overviewHeading: 'Selected stack',
      featureItems: [],
    },
    acceptancePreview: null,
    taskGraphPreview: null,
    ...overrides,
  }
}

function makeProgress(
  operationId: string,
  sequence: number,
  extraNodes: ScopeProvisionalProgress['nodes'] = [],
): ScopeProvisionalProgress {
  return {
    operationId,
    projectId: 'proj_progressive_ui',
    rootId: `${operationId}:root`,
    sequence,
    stage: 'generating',
    nodes: [
      {
        id: `${operationId}:root`,
        kind: 'project',
        parentId: null,
        title: 'BudgetMate',
        description: 'Track household spending and savings.',
        priority: null,
        order: 0,
      },
      ...extraNodes,
    ],
    unresolvedRefCount: 0,
    updatedAt: '2026-12-29T00:00:00.000Z',
  }
}

function makeMockProjectService(
  completeImpl?: ProjectService['completeTechStackAndGenerateFeatures'],
): ProjectService {
  return {
    completeTechStackAndGenerateFeatures:
      completeImpl ?? vi.fn().mockRejectedValue(new Error('unexpected complete')),
  } as unknown as ProjectService
}

async function flushTimersAndPromises(ticks = 6) {
  for (let i = 0; i < ticks; i += 1) {
    await act(async () => {
      await Promise.resolve()
    })
  }
}

describe('useScopeGeneration progressive recovery and partial draft semantics', () => {
  let container: HTMLDivElement
  let root: Root
  let queryClient: QueryClient
  let latest: ScopeGenerationState | null

  beforeEach(() => {
    vi.clearAllMocks()
    latest = null
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    queryClient.clear()
    vi.useRealTimers()
  })

  function Harness(props: { project: ProjectRecord; projectService: ProjectService }) {
    const state = useScopeGeneration({
      project: props.project,
      ownerId: 'owner_1',
      projectService: props.projectService,
      enabled: true,
      hasAcceptedArtifact: false,
    })
    latest = state
    return null
  }

  it('recovers a persisted partial draft on reload as interrupted without marking it ready', async () => {
    const moduleNode = {
      id: buildScopeNodeId(OP_1, 'expenses'),
      kind: 'module' as const,
      parentId: `${OP_1}:root`,
      title: 'Expenses',
      description: 'Daily expenses.',
      priority: null,
      order: 0,
    }
    aiFunctionsMocks.recoverFeatureGenerationFn.mockResolvedValue({
      ok: true,
      operationId: null,
      partialOperationId: OP_1,
    })
    aiFunctionsMocks.getAiOperationStatusFn.mockResolvedValue({
      ok: true,
      operation: {
        id: OP_1,
        projectId: 'proj_progressive_ui',
        operationType: 'tech-stack.generate-features',
        executionMode: 'worker',
        status: 'failed',
        modelId: 'test',
        attemptCount: 1,
        result: null,
        progress: { features: makeProgress(OP_1, 3, [moduleNode]) },
        errorCode: 'network',
        errorMessage: 'Network error.',
        createdAt: '2026-12-29T00:00:00.000Z',
        startedAt: '2026-12-29T00:00:00.000Z',
        completedAt: '2026-12-29T00:00:00.000Z',
        cancelledAt: null,
      },
    })

    const service = makeMockProjectService()
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness project={createPendingProject()} projectService={service} />
        </QueryClientProvider>,
      )
    })
    await flushTimersAndPromises()

    expect(latest?.status).toBe('failed')
    expect(latest?.phase).toBe('failed')
    expect(latest?.isGenerating).toBe(false)
    expect(latest?.hasAcceptedFeatures).toBe(false)
    expect(latest?.hasPartialDraft).toBe(true)
    expect(latest?.counts.moduleCount).toBe(1)
    expect(latest?.error?.message).toContain('preserved')
    expect(service.completeTechStackAndGenerateFeatures).not.toHaveBeenCalled()
  })

  it('preserves validated partial nodes across retry until the new operation emits newer progress', async () => {
    vi.useFakeTimers()
    const mod1 = {
      id: buildScopeNodeId(OP_1, 'expenses'),
      kind: 'module' as const,
      parentId: `${OP_1}:root`,
      title: 'Expenses',
      description: 'Daily expenses.',
      priority: null,
      order: 0,
    }
    const mod2 = {
      id: buildScopeNodeId(OP_2, 'budgets'),
      kind: 'module' as const,
      parentId: `${OP_2}:root`,
      title: 'Budgets',
      description: 'Monthly budgets.',
      priority: null,
      order: 0,
    }

    aiFunctionsMocks.recoverFeatureGenerationFn
      .mockResolvedValueOnce({ ok: true, operationId: OP_1 })
      .mockResolvedValueOnce({ ok: true, operationId: null })
    aiFunctionsMocks.startFeatureGenerationFn.mockResolvedValueOnce({
      ok: true,
      operationId: OP_2,
    })
    aiFunctionsMocks.getAiOperationStatusFn
      .mockResolvedValueOnce({
        ok: true,
        operation: {
          id: OP_1,
          projectId: 'proj_progressive_ui',
          operationType: 'tech-stack.generate-features',
          executionMode: 'worker',
          status: 'running',
          modelId: 'test',
          attemptCount: 1,
          result: null,
          progress: { features: makeProgress(OP_1, 2, [mod1]) },
          errorCode: null,
          errorMessage: null,
          createdAt: '2026-12-29T00:00:00.000Z',
          startedAt: '2026-12-29T00:00:00.000Z',
          completedAt: null,
          cancelledAt: null,
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        operation: {
          id: OP_1,
          projectId: 'proj_progressive_ui',
          operationType: 'tech-stack.generate-features',
          executionMode: 'worker',
          status: 'failed',
          modelId: 'test',
          attemptCount: 1,
          result: null,
          // Stale lower sequence must not overwrite seq 2.
          progress: { features: makeProgress(OP_1, 1, []) },
          errorCode: 'provider',
          errorMessage: 'Provider error.',
          createdAt: '2026-12-29T00:00:00.000Z',
          startedAt: '2026-12-29T00:00:00.000Z',
          completedAt: '2026-12-29T00:00:01.000Z',
          cancelledAt: null,
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        operation: {
          id: OP_2,
          projectId: 'proj_progressive_ui',
          operationType: 'tech-stack.generate-features',
          executionMode: 'worker',
          status: 'running',
          modelId: 'test',
          attemptCount: 1,
          result: null,
          progress: { features: makeProgress(OP_2, 1, [mod2]) },
          errorCode: null,
          errorMessage: null,
          createdAt: '2026-12-29T00:00:02.000Z',
          startedAt: '2026-12-29T00:00:02.000Z',
          completedAt: null,
          cancelledAt: null,
        },
      })
      .mockResolvedValue({
        ok: true,
        operation: {
          id: OP_2,
          projectId: 'proj_progressive_ui',
          operationType: 'tech-stack.generate-features',
          executionMode: 'worker',
          status: 'running',
          modelId: 'test',
          attemptCount: 1,
          result: null,
          progress: { features: makeProgress(OP_2, 1, [mod2]) },
          errorCode: null,
          errorMessage: null,
          createdAt: '2026-12-29T00:00:02.000Z',
          startedAt: '2026-12-29T00:00:02.000Z',
          completedAt: null,
          cancelledAt: null,
        },
      })

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness project={createPendingProject()} projectService={makeMockProjectService()} />
        </QueryClientProvider>,
      )
    })
    await flushTimersAndPromises()
    expect(latest?.counts.moduleCount).toBe(1)
    expect(latest?.provisional?.nodes[1]?.title).toBe('Expenses')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(750)
    })
    await flushTimersAndPromises()

    // Failed poll carried stale seq=1 empty nodes; previous seq=2 Expenses node stays preserved.
    expect(latest?.status).toBe('failed')
    expect(latest?.counts.moduleCount).toBe(1)
    expect(latest?.provisional?.nodes[1]?.title).toBe('Expenses')

    await act(async () => {
      latest?.retry()
    })
    await flushTimersAndPromises()

    // Replacement operation OP_2 replaced the draft cleanly without duplicates.
    expect(latest?.operationId).toBe(OP_2)
    expect(latest?.counts.moduleCount).toBe(1)
    expect(latest?.provisional?.nodes[1]?.title).toBe('Budgets')
  })

  it('flags isShowingPreviousDraft while a retry operation is queued and avoids misattributing old counts', async () => {
    vi.useFakeTimers()
    const mod1 = {
      id: buildScopeNodeId(OP_1, 'expenses'),
      kind: 'module' as const,
      parentId: `${OP_1}:root`,
      title: 'Expenses',
      description: 'Daily expenses.',
      priority: null,
      order: 0,
    }

    aiFunctionsMocks.recoverFeatureGenerationFn
      .mockResolvedValueOnce({ ok: true, operationId: null, partialOperationId: OP_1 })
      .mockResolvedValueOnce({ ok: true, operationId: null })
    aiFunctionsMocks.getAiOperationStatusFn
      .mockResolvedValueOnce({
        ok: true,
        operation: {
          id: OP_1,
          projectId: 'proj_progressive_ui',
          operationType: 'tech-stack.generate-features',
          executionMode: 'worker',
          status: 'cancelled',
          modelId: 'test',
          attemptCount: 1,
          result: null,
          progress: { features: makeProgress(OP_1, 2, [mod1]) },
          errorCode: 'cancelled',
          errorMessage: 'Cancelled.',
          createdAt: '2026-12-29T00:00:00.000Z',
          startedAt: '2026-12-29T00:00:00.000Z',
          completedAt: '2026-12-29T00:00:01.000Z',
          cancelledAt: '2026-12-29T00:00:01.000Z',
        },
      })
      .mockResolvedValue({
        ok: true,
        operation: {
          id: OP_2,
          projectId: 'proj_progressive_ui',
          operationType: 'tech-stack.generate-features',
          executionMode: 'worker',
          status: 'queued',
          modelId: 'test',
          attemptCount: 0,
          result: null,
          errorCode: null,
          errorMessage: null,
          createdAt: '2026-12-29T00:00:02.000Z',
          startedAt: null,
          completedAt: null,
          cancelledAt: null,
        },
      })
    aiFunctionsMocks.startFeatureGenerationFn.mockResolvedValueOnce({
      ok: true,
      operationId: OP_2,
    })

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness project={createPendingProject()} projectService={makeMockProjectService()} />
        </QueryClientProvider>,
      )
    })
    await flushTimersAndPromises()

    expect(latest?.phase).toBe('cancelled')
    expect(latest?.hasPartialDraft).toBe(true)
    expect(latest?.isShowingPreviousDraft).toBe(false)

    await act(async () => {
      latest?.retry()
    })
    await flushTimersAndPromises()

    expect(latest?.operationId).toBe(OP_2)
    expect(latest?.phase).toBe('preparing')
    expect(latest?.isShowingPreviousDraft).toBe(true)
    expect(latest?.statusLabel).toBe('Retrying scope generation')
    expect(latest?.provisional?.nodes[1]?.title).toBe('Expenses')
  })

  it('retries a save-only acceptance failure without starting a new AI generation operation', async () => {
    const project = createPendingProject()
    const handoff = {
      operationId: OP_1,
      projectId: project.id,
      projectName: project.name,
      discoveryRevision: project.techStackDraft!.discoveryRevision,
      stackRevision: project.techStackDraft!.stackRevision,
      status: 'ready' as const,
      confirmedDiscovery: project.confirmedDiscovery!,
      categories: project.techStackDraft!.categories,
      selections: project.techStackDraft!.selections,
      customTechnologies: project.techStackDraft!.customTechnologies,
      seedNodes: [
        { id: `${OP_1}:root`, kind: 'project' as const, parentId: null, title: project.name },
        {
          id: buildScopeNodeId(OP_1, 'expenses'),
          kind: 'module' as const,
          parentId: `${OP_1}:root`,
          title: 'Expenses',
        },
      ],
      generatedAt: '2026-12-29T00:00:00.000Z',
    }
    const completeFn = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network save error'))
      .mockResolvedValueOnce({ ...project, planningStage: 'features' })

    aiFunctionsMocks.recoverFeatureGenerationFn.mockResolvedValueOnce({
      ok: true,
      operationId: OP_1,
    })
    aiFunctionsMocks.getAiOperationStatusFn.mockResolvedValueOnce({
      ok: true,
      operation: {
        id: OP_1,
        projectId: project.id,
        operationType: 'tech-stack.generate-features',
        executionMode: 'worker',
        status: 'succeeded',
        modelId: 'test',
        attemptCount: 1,
        result: { operationType: 'tech-stack.generate-features', result: handoff },
        errorCode: null,
        errorMessage: null,
        createdAt: '2026-12-29T00:00:00.000Z',
        startedAt: '2026-12-29T00:00:00.000Z',
        completedAt: '2026-12-29T00:00:01.000Z',
        cancelledAt: null,
      },
    })

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness project={project} projectService={makeMockProjectService(completeFn)} />
        </QueryClientProvider>,
      )
    })
    await flushTimersAndPromises()

    expect(latest?.error?.category).toBe('save')
    expect(completeFn).toHaveBeenCalledTimes(1)

    await act(async () => {
      latest?.retry()
    })
    await flushTimersAndPromises()

    expect(completeFn).toHaveBeenCalledTimes(2)
    expect(aiFunctionsMocks.startFeatureGenerationFn).not.toHaveBeenCalled()
    expect(latest?.status).toBe('ready')
  })
})

describe('FeatureFlow progressive rendering stability', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      })
    }
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    }
    container = document.createElement('div')
    container.style.width = '1280px'
    container.style.height = '800px'
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  async function renderFlow(props: {
    nodes: readonly FeatureHierarchyNode[]
    isGenerating: boolean
    pendingArea: boolean
    rootSubtitle?: string
  }) {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <div style={{ width: '1280px', height: '800px' }}>
            <FeatureFlow
              nodes={props.nodes}
              positions={computeHierarchyLayoutPositions(props.nodes)}
              collapsedIds={[]}
              selectedNodeIds={[]}
              fitViewNonce={0}
              viewport={null}
              isGenerating={props.isGenerating}
              pendingArea={props.pendingArea}
              rootSubtitle={props.rootSubtitle}
              onSelectNodes={() => undefined}
              onToggleCollapse={() => undefined}
              onViewportChange={() => undefined}
            />
          </div>
        </ThemeProvider>,
      )
    })
    await flushTimersAndPromises(8)
  }

  it('renders the real project root immediately, replaces pending placeholders progressively, and keeps ReactFlow mounted', async () => {
    const projectRoot: FeatureHierarchyNode = {
      id: `${OP_1}:root`,
      kind: 'project',
      parentId: null,
      title: 'BudgetMate',
      description: 'Household tracker.',
      priority: null,
      order: 0,
    }
    const modExpenses: FeatureHierarchyNode = {
      id: buildScopeNodeId(OP_1, 'expenses'),
      kind: 'module',
      parentId: projectRoot.id,
      title: 'Expenses',
      description: 'Track daily expenses.',
      priority: null,
      order: 0,
    }
    const featRecord: FeatureHierarchyNode = {
      id: buildScopeNodeId(OP_1, 'record'),
      kind: 'feature',
      parentId: modExpenses.id,
      title: 'Record expense',
      description: 'Save an expense.',
      priority: 'must-have',
      order: 0,
    }
    const subValidate: FeatureHierarchyNode = {
      id: buildScopeNodeId(OP_1, 'validate'),
      kind: 'subfeature',
      parentId: featRecord.id,
      title: 'Validate amount',
      description: 'Require positive amount.',
      priority: 'must-have',
      order: 0,
    }

    // 1. Only project root known -> real name visible immediately + single pending area silhouette.
    await renderFlow({
      nodes: [projectRoot],
      isGenerating: true,
      pendingArea: true,
      rootSubtitle: 'Generating areas',
    })
    const flowRootEl = container.querySelector('.react-flow')
    expect(flowRootEl).not.toBeNull()
    expect(
      container.querySelector(`[data-testid="canvas-node-${projectRoot.id}"]`)?.textContent,
    ).toContain('BudgetMate')
    expect(container.querySelectorAll('[data-skeleton-kind]').length).toBe(1)

    // 2. First area arrives -> pending area placeholder vanishes; module shows Pending capabilities.
    await renderFlow({
      nodes: [projectRoot, modExpenses],
      isGenerating: true,
      pendingArea: false,
    })
    expect(container.querySelector('.react-flow')).toBe(flowRootEl)
    expect(container.querySelectorAll('[data-skeleton-kind]').length).toBe(0)
    expect(
      container.querySelector(`[data-testid="canvas-node-${modExpenses.id}"]`)?.textContent,
    ).toContain('Pending capabilities')

    // 3. Capability arrives -> module pending label disappears; capability shows Pending behaviors.
    await renderFlow({
      nodes: [projectRoot, modExpenses, featRecord],
      isGenerating: true,
      pendingArea: false,
    })
    expect(
      container.querySelector(`[data-testid="canvas-node-${modExpenses.id}"]`)?.textContent,
    ).not.toContain('Pending capabilities')
    expect(
      container.querySelector(`[data-testid="pending-behaviors-${featRecord.id}"]`),
    ).not.toBeNull()

    // 4. Behavior arrives -> pending behaviors row disappears and real behavior is shown.
    await renderFlow({
      nodes: [projectRoot, modExpenses, featRecord, subValidate],
      isGenerating: false,
      pendingArea: false,
    })
    expect(container.querySelector(`[data-testid="pending-behaviors-${featRecord.id}"]`)).toBeNull()
    expect(
      container.querySelector(`[data-testid="canvas-node-${featRecord.id}"]`)?.textContent,
    ).toContain('Validate amount')
  })

  it('clears pending branch placeholders when generation stops with a partial draft', async () => {
    const projectRoot: FeatureHierarchyNode = {
      id: `${OP_1}:root`,
      kind: 'project',
      parentId: null,
      title: 'BudgetMate',
      description: 'Household tracker.',
      priority: null,
      order: 0,
    }
    const modExpenses: FeatureHierarchyNode = {
      id: buildScopeNodeId(OP_1, 'expenses'),
      kind: 'module',
      parentId: projectRoot.id,
      title: 'Expenses',
      description: 'Track daily expenses.',
      priority: null,
      order: 0,
    }
    const featRecord: FeatureHierarchyNode = {
      id: buildScopeNodeId(OP_1, 'record'),
      kind: 'feature',
      parentId: modExpenses.id,
      title: 'Record expense',
      description: 'Save an expense.',
      priority: 'must-have',
      order: 0,
    }

    await renderFlow({
      nodes: [projectRoot, modExpenses, featRecord],
      isGenerating: false,
      pendingArea: false,
    })
    expect(container.querySelectorAll('[data-skeleton-kind]').length).toBe(0)
    expect(container.querySelector(`[data-testid="pending-behaviors-${featRecord.id}"]`)).toBeNull()
    expect(
      container.querySelector(`[data-testid="canvas-node-${featRecord.id}"]`)?.textContent,
    ).toContain('Record expense')
  })

  it('preserves user-adjusted zoom level when incoming nodes arrive and fitViewNonce increments', async () => {
    const projectRoot: FeatureHierarchyNode = {
      id: `${OP_1}:root`,
      kind: 'project',
      parentId: null,
      title: 'BudgetMate',
      description: 'Household tracker.',
      priority: null,
      order: 0,
    }
    const modExpenses: FeatureHierarchyNode = {
      id: buildScopeNodeId(OP_1, 'expenses'),
      kind: 'module',
      parentId: projectRoot.id,
      title: 'Expenses',
      description: 'Track daily expenses.',
      priority: null,
      order: 0,
    }

    const renderWithNonce = async (
      nodes: readonly FeatureHierarchyNode[],
      fitViewNonce: number,
    ) => {
      await act(async () => {
        root.render(
          <ThemeProvider>
            <div style={{ width: '1280px', height: '800px' }}>
              <FeatureFlow
                nodes={nodes}
                positions={computeHierarchyLayoutPositions(nodes)}
                collapsedIds={[]}
                selectedNodeIds={[]}
                fitViewNonce={fitViewNonce}
                viewport={null}
                isGenerating
                pendingArea={nodes.length === 1}
                onSelectNodes={() => undefined}
                onToggleCollapse={() => undefined}
                onViewportChange={() => undefined}
              />
            </div>
          </ThemeProvider>,
        )
      })
      await flushTimersAndPromises(8)
    }

    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 1280,
      bottom: 800,
      width: 1280,
      height: 800,
      toJSON: () => ({}),
    })
    try {
      await renderWithNonce([projectRoot], 0)
      const zoomIn = container.querySelector<HTMLButtonElement>('button[aria-label="Zoom in"]')
      expect(zoomIn).not.toBeNull()
      await act(async () => {
        zoomIn?.click()
      })
      await flushTimersAndPromises(6)
      const zoomLabelAfterClick = container.querySelector(
        'button[aria-label="Zoom level presets"]',
      )?.textContent
      expect(zoomLabelAfterClick).toBe('115%')

      // Incoming node and fitViewNonce increment must not reset the user's chosen zoom.
      await renderWithNonce([projectRoot, modExpenses], 1)
      const zoomLabelAfterNode = container.querySelector(
        'button[aria-label="Zoom level presets"]',
      )?.textContent
      expect(zoomLabelAfterNode).toBe('115%')
    } finally {
      rectSpy.mockRestore()
    }
  })
})

describe('FeatureCanvasPage server-mode progressive integration', () => {
  let container: HTMLDivElement
  let root: Root
  let queryClient: QueryClient
  let getProjectSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    useFeatureCanvasStore.getState().resetCanvasStore()
    useSessionStore
      .getState()
      .signInForTests(
        { id: 'owner_1', displayName: 'Owner', email: 'owner@example.com', provider: 'google' },
        { onboardingStatus: 'completed' },
      )
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      })
    }
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    }
    container = document.createElement('div')
    container.style.width = '1280px'
    container.style.height = '800px'
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    getProjectSpy?.mockRestore()
    act(() => {
      root.unmount()
    })
    container.remove()
    queryClient.clear()
    useFeatureCanvasStore.getState().resetCanvasStore()
  })

  async function renderServerCanvas(project: ProjectRecord) {
    getProjectSpy = vi.spyOn(serverProjectService, 'getProject').mockResolvedValue(project)
    const rootRoute = createRootRoute({
      component: () => (
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      ),
    })
    const featuresRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/features',
      component: () => <FeatureCanvasPage projectId={project.id} />,
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([featuresRoute]),
      history: createMemoryHistory({ initialEntries: [`/projects/${project.id}/features`] }),
    })
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <RouterProvider router={router} />
          </ThemeProvider>
        </QueryClientProvider>,
      )
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60))
    })
    await flushTimersAndPromises(8)
  }

  it('shows non-redundant status copy while generating with zero areas', async () => {
    const project = createPendingProject()
    aiFunctionsMocks.recoverFeatureGenerationFn.mockResolvedValue({
      ok: true,
      operationId: OP_1,
    })
    aiFunctionsMocks.getAiOperationStatusFn.mockImplementation(() => new Promise(() => undefined))

    await renderServerCanvas(project)

    expect(
      container.querySelector('[data-testid="scope-generation-status"]')?.textContent,
    ).toContain('Preparing your feature map')
    expect(container.querySelector('[data-node-kind="project"]')?.textContent).toContain(
      'Waiting for areas',
    )
    expect(container.querySelector('[data-node-kind="project"]')?.textContent).not.toContain(
      'Preparing your feature map',
    )
    expect(container.querySelectorAll('[data-skeleton-kind]').length).toBe(1)
  })

  it('disables Generate Spec on partial draft, reports unresolved refs, and permits read-only node inspection', async () => {
    const project = createPendingProject()
    const modExpenses = {
      id: buildScopeNodeId(OP_1, 'expenses'),
      kind: 'module' as const,
      parentId: `${OP_1}:root`,
      title: 'Expenses',
      description: 'Track household expenses.',
      priority: null,
      order: 0,
    }
    aiFunctionsMocks.recoverFeatureGenerationFn.mockResolvedValue({
      ok: true,
      operationId: null,
      partialOperationId: OP_1,
    })
    aiFunctionsMocks.getAiOperationStatusFn.mockResolvedValue({
      ok: true,
      operation: {
        id: OP_1,
        projectId: project.id,
        operationType: 'tech-stack.generate-features',
        executionMode: 'worker',
        status: 'failed',
        modelId: 'test',
        attemptCount: 1,
        result: null,
        progress: {
          features: {
            ...makeProgress(OP_1, 2, [modExpenses]),
            unresolvedRefCount: 2,
          },
        },
        errorCode: 'network',
        errorMessage: 'Network error.',
        createdAt: '2026-12-29T00:00:00.000Z',
        startedAt: '2026-12-29T00:00:00.000Z',
        completedAt: '2026-12-29T00:00:01.000Z',
        cancelledAt: null,
      },
    })

    await renderServerCanvas(project)

    const generateSpec = Array.from(container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Generate Spec'),
    )
    expect(generateSpec?.disabled).toBe(true)

    const errorEl = container.querySelector('[data-testid="canvas-inline-error"]')
    expect(errorEl?.textContent).toContain('preserved')
    expect(errorEl?.textContent).toContain('2 items awaiting parent')

    const modNode = container.querySelector<HTMLElement>(
      `[data-testid="canvas-node-${modExpenses.id}"]`,
    )
    expect(modNode).not.toBeNull()
    await act(async () => {
      modNode?.click()
    })
    await flushTimersAndPromises(4)
    expect(container.querySelector('aside[aria-label="Node inspector"]')?.textContent).toContain(
      'Track household expenses.',
    )
  })

  it('protects a previously confirmed Scope during a failed replacement and surfaces category-specific error copy', async () => {
    const base = createPendingProject()
    const confirmedCanvas = {
      projectId: base.id,
      hierarchyRevision: 'hier_confirmed',
      discoveryRevision: base.techStackDraft!.discoveryRevision,
      stackRevision: 'stk_previous',
      nodes: [
        {
          id: 'root_confirmed',
          kind: 'project' as const,
          parentId: null,
          title: base.name,
          description: base.description,
          priority: null,
          order: 0,
        },
        {
          id: 'mod_confirmed',
          kind: 'module' as const,
          parentId: 'root_confirmed',
          title: 'Confirmed Area',
          description: 'Already accepted area.',
          priority: null,
          order: 0,
        },
      ],
      positions: {
        root_confirmed: { x: 40, y: 40 },
        mod_confirmed: { x: 340, y: 40 },
      },
      hasInitialLayout: true,
      collapsedIds: [],
      scopeExclusions: [],
      updatedAt: '2026-12-29T00:00:00.000Z',
    }
    const project = createPendingProject({
      planningStage: 'tech-stack',
      featureCanvasState: confirmedCanvas,
    })

    aiFunctionsMocks.recoverFeatureGenerationFn.mockResolvedValue({
      ok: true,
      operationId: OP_1,
    })
    aiFunctionsMocks.getAiOperationStatusFn.mockResolvedValue({
      ok: true,
      operation: {
        id: OP_1,
        projectId: project.id,
        operationType: 'tech-stack.generate-features',
        executionMode: 'worker',
        status: 'failed',
        modelId: 'test',
        attemptCount: 1,
        result: null,
        errorCode: 'stale',
        errorMessage: 'Stale sources.',
        createdAt: '2026-12-29T00:00:00.000Z',
        startedAt: '2026-12-29T00:00:00.000Z',
        completedAt: '2026-12-29T00:00:01.000Z',
        cancelledAt: null,
      },
    })

    await renderServerCanvas(project)

    expect(
      container.querySelector('[data-testid="canvas-node-mod_confirmed"]')?.textContent,
    ).toContain('Confirmed Area')
    expect(container.querySelector('[data-testid="canvas-inline-error"]')?.textContent).toContain(
      'Requirements changed while updating scope. Your previous confirmed scope has been preserved.',
    )
  })

  it('shows invalid-parent banner instead of empty state for a broken orphan-only canonical canvas', async () => {
    const base = createPendingProject()
    const brokenCanvas = {
      projectId: base.id,
      hierarchyRevision: 'hier_broken',
      discoveryRevision: base.techStackDraft!.discoveryRevision,
      stackRevision: base.techStackDraft!.stackRevision,
      nodes: [
        {
          id: 'root_broken',
          kind: 'project' as const,
          parentId: null,
          title: base.name,
          description: base.description,
          priority: null,
          order: 0,
        },
        {
          id: 'feat_orphan',
          kind: 'feature' as const,
          parentId: 'mod_missing',
          title: 'Orphan Capability',
          description: 'No module parent.',
          priority: 'must-have' as const,
          order: 0,
        },
      ],
      positions: { root_broken: { x: 40, y: 40 } },
      hasInitialLayout: true,
      collapsedIds: [],
      scopeExclusions: [],
      updatedAt: '2026-12-29T00:00:00.000Z',
    }
    const project = createPendingProject({
      planningStage: 'features',
      featureCanvasState: brokenCanvas,
    })

    await renderServerCanvas(project)

    expect(container.textContent).not.toContain('No areas or capabilities yet')
    expect(container.textContent).toContain('Some capabilities need a valid parent')
  })
})
