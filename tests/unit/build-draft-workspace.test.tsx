// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { ToastProvider } from '@/components/ui/toast'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  cancelGeneration,
  getBuildDraftChanges,
  getGenerationOperations,
  resetAllGenerationState,
} from '@/features/generation/generation-manager'
import { DesignWorkspacePage } from '@/features/design/design-workspace'
import { GenerationWorkflowBoundary } from '@/features/generation/generation-workflow'
import { ProjectAssistantProvider } from '@/features/project-assistant/project-assistant-provider'
import { ArtifactRouteGuard } from '@/features/projects/components/artifact-route-guard'
import { projectQueryKeys } from '@/features/projects/hooks/use-projects'
import { planFeatureTasks } from '@/features/tasks/domain/generation/feature-tasks'
import {
  resolveBuildScope,
  type BuildProvisionalDocument,
  type BuildUnitStatus,
} from '@/features/tasks/domain/generation/provisional-plan'
import { initializeTaskWorkspace, setTaskStatus } from '@/features/tasks/domain/task-commands'
import { useTaskWorkspaceStore } from '@/features/tasks/store/task-workspace-store'
import { TaskWorkspacePage } from '@/features/tasks/task-workspace-page'
import { ThemeProvider } from '@/lib/theme'
import type { AiOperationPublicRecord } from '@/schemas/ai'
import type { ProjectRecord } from '@/schemas/project'
import type { ImplementationTask } from '@/schemas/task'
import {
  cancelAiOperationFn,
  getAiOperationStatusFn,
  recoverAcGenerationFn,
  recoverBuildGenerationFn,
  recoverDesignGenerationFn,
  recoverSpecGenerationFn,
  startBuildGenerationFn,
} from '@/services/ai-functions'
import { clearMockProjectLibrary, seedMockProjectLibrary } from '@/services/mock/projects'
import { serverProjectService } from '@/services/project-client'
import { useSessionStore } from '@/stores/session'

vi.mock('@/services/ai-functions', () => ({
  startSpecGenerationFn: vi.fn(),
  recoverSpecGenerationFn: vi.fn(),
  getAiOperationStatusFn: vi.fn(),
  cancelAiOperationFn: vi.fn(),
  startAcGenerationFn: vi.fn(),
  recoverAcGenerationFn: vi.fn(),
  startDesignGenerationFn: vi.fn(),
  recoverDesignGenerationFn: vi.fn(),
  startBuildGenerationFn: vi.fn(),
  recoverBuildGenerationFn: vi.fn(),
}))

vi.mock('@/services/project-client', async () => {
  const { createMockProjectService } = await import('@/services/mock/projects')
  return { serverProjectService: createMockProjectService() }
})

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const OWNER_ID = 'owner_build_draft'
const PROJECT_ID = 'proj_build_draft'
const FAILED_OP = '6d3c22b5-7e1b-4a2f-8c51-2a4f9b0d1e2f'
const RETRY_OP = '7e4d33c6-8f2c-4b3a-9d62-3b5a0c1e2f30'
const NOW = '2026-12-29T00:00:00.000Z'

function node(
  id: string,
  kind: FeatureHierarchyNode['kind'],
  parentId: string | null,
  title: string,
  order = 0,
): FeatureHierarchyNode {
  return { id, kind, parentId, title, description: '', priority: null, order }
}

const nodes = [
  node('root', 'project', null, 'Ledger'),
  node('mod_tx', 'module', 'root', 'Transactions'),
  node('feat_add', 'feature', 'mod_tx', 'Record expense'),
  node('sub_add', 'subfeature', 'feat_add', 'Enter details'),
  node('feat_list', 'feature', 'mod_tx', 'List expenses', 1),
  node('sub_list', 'subfeature', 'feat_list', 'Filter by month'),
]
const scope = resolveBuildScope(nodes)

const allTasks: ImplementationTask[] = [
  { feature: 'feat_add', parentId: 'sub_add', titles: ['Build the expense form', 'Save expenses'] },
  { feature: 'feat_list', parentId: 'sub_list', titles: ['Show the expense table'] },
]
  .flatMap(
    ({ feature, parentId, titles }) =>
      planFeatureTasks({
        raw: {
          tasks: titles.map((title, index) => ({
            key: `task-${index}`,
            parentId,
            title,
            objective: `${title}.`,
            implementationScope: [title],
            verificationRequirements: [title],
            dependsOn: index > 0 ? ['task-0'] : [],
          })),
        },
        feature: scope.features.find((entry) => entry.id === feature)!,
        source: {
          projectId: PROJECT_ID,
          featureNodes: nodes,
          requirements: [],
          criteria: [],
          designScreens: [],
        },
        planned: [],
        maxTasks: 6,
        generatedAt: NOW,
      }).tasks,
  )
  .map((task, index) => ({ ...task, displayId: `T-00${index + 1}` }))

function draft(list: BuildUnitStatus): BuildProvisionalDocument {
  return {
    featureRevision: 'hier_1',
    units: [
      { featureId: 'feat_add', status: 'ready' },
      { featureId: 'feat_list', status: list },
    ],
    phases: scope.phases,
    tasks: list === 'ready' ? allTasks : allTasks.slice(0, 2),
    updatedAt: list === 'ready' ? '2026-12-29T00:01:00.000Z' : NOW,
  }
}

function generationResult(operationId: string) {
  return {
    operationId,
    projectId: PROJECT_ID,
    sourcePrdRevision: 'prdrev_1',
    sourceAcRevision: 'acrev_1',
    sourceFeatureRevision: 'hier_1',
    sourceStackRevision: 'stack_1',
    sourceDesignRevision: 'designver_1',
    phases: scope.phases,
    tasks: allTasks,
    generatedAt: NOW,
  }
}

const statuses = new Map<string, AiOperationPublicRecord>()

function serverReports(
  id: string,
  status: 'running' | 'succeeded' | 'failed',
  build?: BuildProvisionalDocument,
): void {
  statuses.set(id, {
    id,
    projectId: PROJECT_ID,
    operationType: 'build.generate-plan',
    executionMode: 'worker',
    status,
    modelId: 'test-model',
    attemptCount: 1,
    result: null,
    errorCode: status === 'failed' ? 'invalid-output' : null,
    errorMessage: status === 'failed' ? 'The AI model returned an invalid response.' : null,
    createdAt: NOW,
    startedAt: NOW,
    completedAt: status === 'running' ? null : NOW,
    cancelledAt: null,
    ...(build ? { progress: { build } } : {}),
  })
}

function operationIdOf(request: unknown): string {
  return z.object({ data: z.object({ operationId: z.string() }) }).parse(request).data.operationId
}

function createProject(): ProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_ID,
    name: 'Ledger',
    description: 'An expense ledger.',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    revision: 5,
    prdWriteRevision: 1,
    acWriteRevision: 1,
    mainPreview: { kind: 'prd', documentLabel: 'Spec', overviewHeading: 'Overview' },
    acceptancePreview: null,
    taskGraphPreview: null,
    featureCanvasState: {
      projectId: PROJECT_ID,
      hierarchyRevision: 'hier_1',
      discoveryRevision: 'disc_1',
      stackRevision: 'stack_1',
      nodes,
      positions: {},
      hasInitialLayout: false,
      collapsedIds: [],
      scopeExclusions: [],
      updatedAt: NOW,
    },
    prdWorkspaceState: {
      document: {
        id: 'prd_doc',
        projectId: PROJECT_ID,
        documentRevision: 'prdrev_1',
        meaningfulRevision: 'reqrev_1',
        content: { type: 'doc', content: [] },
        sectionMappings: [],
        sourceDiscoveryRevision: 'disc_1',
        sourceStackRevision: 'stack_1',
        sourceFeatureRevision: 'hier_1',
        updatedAt: NOW,
      },
      versions: [],
      conversations: [],
      activeConversationId: 'conv_prd',
    },
    acWorkspaceState: {
      projectId: PROJECT_ID,
      revision: 'acrev_1',
      criteria: [
        {
          id: 'ac_1',
          displayId: 'AC-1.1',
          projectId: PROJECT_ID,
          featureId: 'feat_add',
          moduleTitle: 'Transactions',
          sourceRequirementIds: [],
          title: 'Records an expense',
          givenText: 'The ledger is open.',
          whenText: 'The user records an expense.',
          thenText: 'The expense is saved.',
          additionalConditions: [],
          scenarioType: null,
          sourcePrdRevision: null,
          order: 0,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      versions: [],
      conversations: [],
      activeConversationId: 'conv_ac',
      source: null,
      nextDisplayNumber: 2,
    },
    designGenerationResult: {
      id: 'design_1',
      projectId: PROJECT_ID,
      versionId: 'designver_1',
      sourceReferences: {
        specificationVersionId: 'prdrev_1',
        acceptanceCriteriaVersionId: 'acrev_1',
      },
      designDirection: {
        id: 'direction_1',
        source: 'deterministic-default',
        designSystemPreset: 'web-app-default',
        websiteTemplate: null,
        typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
        colorPalette: {
          primary: '#0f766e',
          background: '#ffffff',
          surface: '#f6fbf9',
          onSurface: '#16302b',
        },
        tokens: {},
        guidelines: [],
      },
      screens: [
        {
          id: 'screen_home',
          name: 'Home',
          featureIds: [],
          acceptanceCriterionIds: [],
          screenType: 'application',
          viewport: { width: 1440, height: 900 },
          html: '<!DOCTYPE html><html><head><title>Home</title></head><body><main><h1>Home</h1></main></body></html>',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      history: [],
      proposals: [],
      createdAt: NOW,
      updatedAt: NOW,
    },
  }
}

describe('Build workspace while the plan is a draft', () => {
  let container: HTMLDivElement
  let root: Root
  let queryClient: QueryClient

  beforeEach(() => {
    window.sessionStorage.clear()
    window.localStorage.clear()
    clearMockProjectLibrary()
    statuses.clear()
    useTaskWorkspaceStore.getState().resetTaskStore()
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (media: string) => ({
        matches: false,
        media,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    })
    for (const recover of [
      recoverSpecGenerationFn,
      recoverAcGenerationFn,
      recoverDesignGenerationFn,
    ]) {
      vi.mocked(recover).mockReset().mockResolvedValue({ ok: true, operationId: null })
    }
    vi.mocked(recoverBuildGenerationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operationId: null, partialOperationId: FAILED_OP })
    vi.mocked(startBuildGenerationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operationId: RETRY_OP })
    vi.mocked(getAiOperationStatusFn)
      .mockReset()
      .mockImplementation(async (request) => {
        const operation = statuses.get(operationIdOf(request))
        return operation
          ? { ok: true, operation }
          : { ok: false, reason: 'not-found', message: 'Operation not found.' }
      })
    vi.mocked(cancelAiOperationFn)
      .mockReset()
      .mockImplementation(async (request) => ({
        ok: true,
        operation: statuses.get(operationIdOf(request))!,
      }))
    vi.spyOn(serverProjectService, 'acceptBuildGeneration').mockImplementation((request) =>
      serverProjectService.saveTaskGenerationResult({
        ownerId: request.ownerId,
        projectId: request.projectId,
        result: generationResult(request.operationId),
      }),
    )
    useSessionStore.getState().signInForTests(
      {
        id: OWNER_ID,
        displayName: 'Draft Owner',
        email: 'draft-owner@example.com',
        provider: 'google',
      },
      { onboardingStatus: 'completed' },
    )
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    resetAllGenerationState()
    useTaskWorkspaceStore.getState().resetTaskStore()
    clearMockProjectLibrary()
    window.sessionStorage.clear()
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  async function until(check: () => unknown): Promise<void> {
    const deadline = Date.now() + 12_000
    for (;;) {
      try {
        await check()
        return
      } catch (error) {
        if (Date.now() > deadline) throw error
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 25))
        })
      }
    }
  }

  /** Opens the Build address directly, as after a reload. */
  async function openBuild(project = createProject(), cached = false, address = 'tasks') {
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    if (cached) queryClient.setQueryData(projectQueryKeys.detail(OWNER_ID, PROJECT_ID), project)
    const rootRoute = createRootRoute({
      component: () => (
        <ToastProvider>
          <ProjectAssistantProvider projectId={PROJECT_ID}>
            <GenerationWorkflowBoundary projectId={PROJECT_ID}>
              <Outlet />
            </GenerationWorkflowBoundary>
          </ProjectAssistantProvider>
        </ToastProvider>
      ),
    })
    const tasksRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/tasks',
      component: () => (
        <ArtifactRouteGuard projectId={PROJECT_ID} artifact="tasks">
          <TaskWorkspacePage projectId={PROJECT_ID} />
        </ArtifactRouteGuard>
      ),
    })
    const designRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/design',
      component: () => (
        <div data-testid="design-page">
          {address === 'design' ? <DesignWorkspacePage projectId={PROJECT_ID} /> : null}
        </div>
      ),
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([tasksRoute, designRoute]),
      history: createMemoryHistory({ initialEntries: [`/projects/${PROJECT_ID}/${address}`] }),
    })
    await act(async () => {
      root.render(
        <ThemeProvider defaultPreference="light">
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
          </QueryClientProvider>
        </ThemeProvider>,
      )
    })
    return router
  }

  const group = (featureId: string) =>
    container.querySelector<HTMLElement>(`[data-testid="tasks-container-${featureId}"]`)
  const flowNode = (featureId: string) => group(featureId)?.closest('.react-flow__node')
  const retryButton = () =>
    container.querySelector<HTMLButtonElement>(
      'button[aria-label="Retry generating tasks for List expenses"]',
    )
  const buttonNamed = (name: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => (button.getAttribute('aria-label') ?? button.textContent ?? '').trim() === name,
    )
  const press = (name: string) =>
    until(() => {
      const button = buttonNamed(name)
      expect(button, name).toBeDefined()
      expect(button!.disabled, name).toBe(false)
      act(() => button!.click())
    })
  const store = () => useTaskWorkspaceStore.getState()
  const operation = () => getGenerationOperations(PROJECT_ID).tasks
  const saved = () => serverProjectService.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })

  it('restores a partial plan at its address and finishes it with one branch', async () => {
    serverReports(FAILED_OP, 'failed', draft('failed'))
    const router = await openBuild()
    await until(() => expect(group('feat_add')?.textContent).toContain('Build the expense form'))
    expect(router.state.location.pathname).toBe(`/projects/${PROJECT_ID}/tasks`)
    expect(startBuildGenerationFn).not.toHaveBeenCalled()
    // The failed branch is on the map with its own retry and no invented count.
    expect(container.querySelectorAll('[data-node-kind="feature"]')).toHaveLength(2)
    expect(group('feat_list')?.textContent).toContain("Couldn't generate tasks")
    expect(group('feat_list')?.textContent).not.toContain('/')
    // Handing off to implementation needs a saved plan.
    expect(buttonNamed('Implementation actions')).toBeUndefined()

    // The user works on the finished branch before the plan is complete.
    const [form, save] = allTasks
    act(() => {
      store().runCommand('Complete task', (current) => setTaskStatus(current, form!.id, 'Done'))
    })
    act(() => store().selectTask(save!.id))
    await until(() => expect(getBuildDraftChanges(PROJECT_ID)?.selectedTaskId).toBe(save!.id))

    const canvas = container.querySelector('.react-flow')
    const finished = flowNode('feat_add')
    const failed = flowNode('feat_list')
    serverReports(RETRY_OP, 'running', draft('generating'))
    act(() => retryButton()?.click())
    act(() => retryButton()?.click())
    await until(() => expect(group('feat_list')?.dataset.state).toBe('generating'))
    expect(retryButton()).toBeNull()
    expect(startBuildGenerationFn).toHaveBeenCalledTimes(1)
    expect(startBuildGenerationFn).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        retry: { operationId: FAILED_OP, featureIds: ['feat_list'] },
      }),
    })

    serverReports(RETRY_OP, 'running', draft('ready'))
    await until(() => expect(group('feat_list')?.textContent).toContain('Show the expense table'))
    serverReports(RETRY_OP, 'succeeded')
    await until(() => expect(operation()?.status).toBe('completed'))
    await until(() => expect(store().draft).toBeNull())

    await until(() => expect(buttonNamed('Implementation actions')).toBeDefined())
    // One canvas and the same nodes from the draft to the saved plan.
    expect(container.querySelector('.react-flow')).toBe(canvas)
    expect(flowNode('feat_add')).toBe(finished)
    expect(flowNode('feat_list')).toBe(failed)
    expect(store().workspace?.selectedTaskId).toBe(save!.id)
    const workspace = (await saved())?.taskWorkspaceState
    expect(workspace?.tasks.map((task) => [task.id, task.status])).toEqual([
      [form!.id, 'Done'],
      [save!.id, 'To do'],
      [allTasks[2]!.id, 'To do'],
    ])
    expect(workspace?.selectedTaskId).toBe(save!.id)
  }, 40_000)

  it('shows the confirmed hierarchy before the server reports a task', async () => {
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: FAILED_OP })
    serverReports(FAILED_OP, 'running')
    await openBuild(createProject(), true)
    await until(() => expect(group('feat_list')?.dataset.state).toBe('queued'))
    expect(container.querySelector('[data-node-kind="module"]')?.textContent).toContain(
      'Transactions',
    )
    expect(container.querySelector('[data-node-kind="feature"]')?.textContent).toContain(
      'Enter details',
    )
    expect(store().workspace?.tasks).toEqual([])
  }, 20_000)

  it('keeps finished tasks and stops the others when the user cancels', async () => {
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: FAILED_OP })
    serverReports(FAILED_OP, 'running', draft('generating'))
    await openBuild()
    await until(() => expect(group('feat_list')?.dataset.state).toBe('generating'))
    act(() => cancelGeneration(PROJECT_ID, 'tasks'))
    // A result that arrives after the cancellation is not shown.
    serverReports(FAILED_OP, 'running', draft('ready'))
    await until(() => expect(group('feat_list')?.dataset.state).toBe('cancelled'))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2_000))
    })
    expect(group('feat_list')?.dataset.state).toBe('cancelled')
    expect(store().workspace?.tasks.map((task) => task.id)).toEqual(
      allTasks.slice(0, 2).map((task) => task.id),
    )
    expect(retryButton()).not.toBeNull()
    expect((await saved())?.taskWorkspaceState).toBeUndefined()
  }, 20_000)

  it('goes from the button in Design to a saved plan on one canvas', async () => {
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: null })
    const project = createProject()
    const [criterion] = project.acWorkspaceState!.criteria
    project.acWorkspaceState!.criteria.push({
      ...criterion!,
      id: 'ac_2',
      displayId: 'AC-2.1',
      featureId: 'feat_list',
      title: 'Lists expenses',
      order: 1,
    })
    serverReports(RETRY_OP, 'running')
    const router = await openBuild(project, false, 'design')
    await press('Generate build plan')
    await until(() => expect(router.state.location.pathname).toBe(`/projects/${PROJECT_ID}/tasks`))
    // The confirmed features are on the map before any task exists.
    await until(() => expect(group('feat_add')?.dataset.state).toBe('queued'))
    expect(group('feat_list')?.dataset.state).toBe('queued')
    expect(startBuildGenerationFn).toHaveBeenCalledTimes(1)
    const canvas = container.querySelector('.react-flow')

    serverReports(RETRY_OP, 'running', draft('generating'))
    await until(() => expect(group('feat_add')?.textContent).toContain('Build the expense form'))
    serverReports(RETRY_OP, 'succeeded')
    await until(() => expect(operation()?.status).toBe('completed'))
    await until(() => expect(group('feat_list')?.textContent).toContain('Show the expense table'))
    expect(container.querySelector('.react-flow')).toBe(canvas)
    expect((await saved())?.taskWorkspaceState?.tasks).toHaveLength(3)
  }, 40_000)

  it('keeps a change made while other features are still being generated', async () => {
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: FAILED_OP })
    serverReports(FAILED_OP, 'running', draft('generating'))
    await openBuild()
    await until(() => expect(group('feat_add')?.textContent).toContain('Build the expense form'))
    const [form, save] = allTasks
    expect(operation()?.status).toBe('generating')
    act(() => {
      store().runCommand('Complete task', (current) => setTaskStatus(current, form!.id, 'Done'))
    })
    act(() => store().selectTask(save!.id))

    // A later snapshot of the same running operation brings the other feature.
    serverReports(FAILED_OP, 'running', draft('ready'))
    await until(() => expect(group('feat_list')?.textContent).toContain('Show the expense table'))
    expect(operation()?.status).toBe('generating')
    const status = () => store().workspace?.tasks.find((task) => task.id === form!.id)?.status
    expect(status()).toBe('Done')
    expect(store().workspace?.selectedTaskId).toBe(save!.id)

    serverReports(FAILED_OP, 'succeeded')
    await until(() => expect(operation()?.status).toBe('completed'))
    await until(() => expect(store().draft).toBeNull())
    expect(status()).toBe('Done')
    expect(
      (await saved())?.taskWorkspaceState?.tasks.find((task) => task.id === form!.id)?.status,
    ).toBe('Done')
  }, 40_000)

  it('keeps the whole draft when saving fails and saves it without generating again', async () => {
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: FAILED_OP })
    vi.mocked(serverProjectService.acceptBuildGeneration).mockRejectedValueOnce(
      new Error('The database is unavailable.'),
    )
    serverReports(FAILED_OP, 'running', draft('ready'))
    await openBuild()
    await until(() => expect(group('feat_list')?.textContent).toContain('Show the expense table'))
    const canvas = container.querySelector('.react-flow')
    serverReports(FAILED_OP, 'succeeded')
    await until(() => expect(operation()?.failureKind).toBe('save-failed'))

    expect(group('feat_add')?.textContent).toContain('Build the expense form')
    expect(group('feat_list')?.textContent).toContain('Show the expense table')
    // The assistant response is the only place that explains and recovers it.
    const recoveries = Array.from(document.querySelectorAll('button')).filter(
      (button) => button.textContent === 'Retry saving',
    )
    expect(recoveries).toHaveLength(1)
    expect(recoveries[0]?.closest('[data-ai-answer-status="error"]')?.textContent).toContain(
      'The draft so far is not saved.',
    )
    expect((await saved())?.taskWorkspaceState).toBeUndefined()

    await press('Retry saving')
    await until(() => expect(operation()?.status).toBe('completed'))
    expect((await saved())?.taskWorkspaceState?.tasks).toHaveLength(3)
    expect(container.querySelector('.react-flow')).toBe(canvas)
    expect(startBuildGenerationFn).not.toHaveBeenCalled()
    expect(serverProjectService.acceptBuildGeneration).toHaveBeenCalledTimes(2)
  }, 40_000)

  it('shows an earlier version of a saved plan without changing the current one', async () => {
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: null })
    const current = initializeTaskWorkspace(PROJECT_ID, generationResult(FAILED_OP))
    const plan = {
      ...current,
      activeView: 'canvas' as const,
      planRevision: 'plan-2',
      versions: [
        ...current.versions,
        {
          ...current.versions[0]!,
          id: 'taskver_earlier',
          label: 'Earlier plan',
          planRevision: 'plan-0',
          tasks: [{ ...allTasks[0]!, title: 'Sketch the expense form' }],
        },
      ],
    }
    await openBuild({ ...createProject(), taskWorkspaceState: plan })
    await until(() => expect(group('feat_list')?.textContent).toContain('Show the expense table'))
    const before = (await saved())?.taskWorkspaceState?.tasks

    await press('Version History')
    await until(() => {
      const entry = [...container.querySelectorAll('button')].find((button) =>
        button.textContent?.startsWith('Earlier plan'),
      )
      expect(entry).toBeDefined()
      act(() => entry!.click())
    })
    await until(() =>
      expect(
        container.querySelector('[aria-label="Historical task details"]')?.textContent,
      ).toContain('Sketch the expense form'),
    )
    expect(container.textContent).not.toContain('Show the expense table')

    await press('Close version history sidebar')
    await until(() => expect(group('feat_list')?.textContent).toContain('Show the expense table'))
    expect((await saved())?.taskWorkspaceState?.tasks).toEqual(before)
  }, 40_000)

  it('keeps the open view when the plan is refetched before that view is saved', async () => {
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: FAILED_OP })
    const writeLayout = serverProjectService.saveBuildLayout.bind(serverProjectService)
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    const saveLayout = vi
      .spyOn(serverProjectService, 'saveBuildLayout')
      .mockImplementationOnce(async (request) => {
        await held
        return writeLayout(request)
      })
    serverReports(FAILED_OP, 'running', draft('ready'))
    await openBuild()
    await until(() => expect(group('feat_list')?.textContent).toContain('Show the expense table'))
    serverReports(FAILED_OP, 'succeeded')
    await until(() => expect(saveLayout).toHaveBeenCalledTimes(1))

    // The server already has the plan, but still with its default view.
    const accepted = await saved()
    expect(accepted?.taskWorkspaceState?.activeView).toBe('phases')
    act(() => queryClient.setQueryData(projectQueryKeys.detail(OWNER_ID, PROJECT_ID), accepted))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100))
    })
    expect(store().workspace?.activeView).toBe('canvas')

    release()
    await until(() => expect(operation()?.status).toBe('completed'))
    await until(() => expect(store().draft).toBeNull())
    expect(store().workspace?.activeView).toBe('canvas')
    act(() => store().setActiveView('phases'))
    await until(() => expect(saveLayout).toHaveBeenCalledTimes(2))
    await until(async () => expect((await saved())?.taskWorkspaceState?.activeView).toBe('phases'))
  }, 40_000)

  function savedPlan(): ProjectRecord {
    return {
      ...createProject(),
      taskGenerationResult: generationResult(FAILED_OP),
      taskWorkspaceState: {
        ...initializeTaskWorkspace(PROJECT_ID, generationResult(FAILED_OP)),
        planWriteRevision: 0,
        progressWriteRevision: 0,
        layoutRevision: 0,
      },
    }
  }

  it('saves a change made while the previous one is still being saved', async () => {
    const saveLayout = vi.spyOn(serverProjectService, 'saveBuildLayout')
    await openBuild(savedPlan())
    await until(() => expect(store().workspace?.tasks).toHaveLength(3))

    act(() => store().setActiveView('kanban'))
    await until(() => expect(saveLayout).toHaveBeenCalledTimes(1))
    const [form] = allTasks
    act(() => {
      store().setActiveView('canvas')
      store().runCommand('Complete task', (current) => setTaskStatus(current, form!.id, 'Done'))
    })

    await until(async () => {
      const workspace = (await saved())?.taskWorkspaceState
      expect(workspace?.activeView).toBe('canvas')
      expect(workspace?.tasks.find((task) => task.id === form!.id)?.status).toBe('Done')
    })
    await until(() => expect(store().saveStatus).toBe('saved'))
    expect(store().workspace?.activeView).toBe('canvas')
  }, 30_000)

  it('writes the unsaved change when the user retries a failed save', async () => {
    const saveLayout = vi
      .spyOn(serverProjectService, 'saveBuildLayout')
      .mockRejectedValueOnce(new Error('Network error.'))
    await openBuild(savedPlan())
    await until(() => expect(store().workspace?.tasks).toHaveLength(3))

    act(() => store().setActiveView('kanban'))
    await until(() => expect(store().saveStatus).toBe('error'))
    // A failed save waits for the user instead of repeating itself.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1_200))
    })
    expect(saveLayout).toHaveBeenCalledTimes(1)
    expect((await saved())?.taskWorkspaceState?.activeView).toBe('phases')

    await press('Retry save')
    await until(async () => expect((await saved())?.taskWorkspaceState?.activeView).toBe('kanban'))
    await until(() => expect(store().saveStatus).toBe('saved'))
    expect(buttonNamed('Retry save')).toBeUndefined()
  }, 30_000)

  it('still leaves an address whose plan was never started', async () => {
    vi.mocked(recoverBuildGenerationFn).mockResolvedValue({ ok: true, operationId: null })
    const router = await openBuild()
    await until(() => expect(router.state.location.pathname).toBe(`/projects/${PROJECT_ID}/design`))
    expect(container.querySelector('[data-testid="design-page"]')).not.toBeNull()
  }, 20_000)
})
