// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { ThemeProvider } from '@/lib/theme'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectService } from '@/services/projects'

const aiFunctionsMocks = vi.hoisted(() => ({
  recoverFeatureGenerationFn: vi.fn(),
  getAiOperationStatusFn: vi.fn(),
  startFeatureGenerationFn: vi.fn(),
}))

vi.mock('@/services/ai-functions', () => aiFunctionsMocks)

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
})
