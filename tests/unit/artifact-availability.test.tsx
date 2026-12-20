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
import { ArtifactTabs } from '@/components/layout/main-workspace/artifact-tabs'
import { ArtifactRouteGuard } from '@/features/projects/components/artifact-route-guard'
import {
  resolveArtifactAvailability,
  resolveArtifactDestination,
  type ProjectArtifactAvailability,
} from '@/features/projects/domain/artifact-availability'
import type { ProjectRecord } from '@/schemas/project'
import { clearMockProjectLibrary, seedMockProjectLibrary } from '@/services/mock/projects'
import { useSessionStore } from '@/stores/session'
import { buildProject } from './prd-generation.fixtures'

vi.mock('@/services/project-client', async () => {
  const { createMockProjectService } = await import('@/services/mock/projects')
  return { serverProjectService: createMockProjectService() }
})

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-google-01',
  displayName: 'Jordan Lee',
  email: 'jordan.lee@example.com',
  provider: 'google' as const,
}

const NOW = '2026-12-08T00:00:00.000Z'

function acceptanceCriteriaResult(projectId: string) {
  return {
    operationId: 'ac_op_fixture',
    projectId,
    projectName: 'Guardrail',
    sourcePrdRevision: 'prd_r1',
    sourceMeaningfulPrdRevision: 'prd_r1',
    sourceFeatureRevision: 'feat_r1',
    criteria: [],
    generatedAt: NOW,
  }
}

function taskResult(projectId: string) {
  return {
    operationId: 'task_op_fixture',
    projectId,
    sourcePrdRevision: 'prd_r1',
    sourceAcRevision: 'ac_r1',
    sourceFeatureRevision: 'feat_r1',
    sourceStackRevision: 'stack_r1',
    tasks: [],
    generatedAt: NOW,
  }
}

function designResult(projectId: string) {
  return {
    id: `design_${projectId}_op_fixture`,
    projectId,
    versionId: `designver_${projectId}_1`,
    sourceReferences: {
      specificationVersionId: 'prd_r1',
      acceptanceCriteriaVersionId: 'ac_r1',
    },
    designDirection: {
      id: `direction_${projectId}_default`,
      source: 'deterministic-default' as const,
      designSystemPreset: 'app-default',
      websiteTemplate: null,
      typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
      colorPalette: {
        primary: '#2563eb',
        background: '#ffffff',
        surface: '#f8fafc',
        onSurface: '#0f172a',
      },
      tokens: {},
      guidelines: [],
    },
    screens: [
      {
        id: `screen_${projectId}_feature_checkout`,
        name: 'Checkout',
        featureIds: ['feature_checkout'],
        acceptanceCriterionIds: ['ac_checkout_1'],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    createdAt: NOW,
    updatedAt: NOW,
  }
}

function planningProject(overrides: Partial<Parameters<typeof buildProject>[0]> = {}) {
  return buildProject({
    id: 'proj_guardrail',
    name: 'Guardrail',
    description: 'Artifact lifecycle fixture.',
    ...overrides,
  })
}

describe('committed artifact availability', () => {
  it('unlocks each workspace only after its own artifact is committed', () => {
    const incomplete = resolveArtifactAvailability(planningProject({ planningStage: 'features' }))
    expect(incomplete).toEqual({ prd: false, ac: false, design: false, tasks: false })

    const prdOnly = resolveArtifactAvailability(planningProject())
    expect(prdOnly).toEqual({ prd: true, ac: false, design: false, tasks: false })

    const withAc = resolveArtifactAvailability(
      planningProject({
        acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
      }),
    )
    expect(withAc).toEqual({ prd: true, ac: true, design: false, tasks: false })

    const withDesign = resolveArtifactAvailability(
      planningProject({
        acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
        designGenerationResult: designResult('proj_guardrail'),
      }),
    )
    expect(withDesign).toEqual({ prd: true, ac: true, design: true, tasks: false })

    // Legacy project: Tasks committed before Design existed stay available
    // without a fabricated historical design.
    const withAll = resolveArtifactAvailability(
      planningProject({
        acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
        taskGenerationResult: taskResult('proj_guardrail'),
      }),
    )
    expect(withAll).toEqual({ prd: true, ac: true, design: false, tasks: true })
  })

  it('does not treat previews or a missing prerequisite as committed artifacts', () => {
    // A task preview alone is not a committed task plan.
    const previewOnly = resolveArtifactAvailability(
      planningProject({
        taskGraphPreview: { rootLabel: 'A', leftLabel: 'B', rightLabel: 'C', outcomeLabel: 'D' },
      }),
    )
    expect(previewOnly.tasks).toBe(false)

    // Acceptance criteria without a committed PRD are inconsistent legacy data.
    const inconsistent = resolveArtifactAvailability(
      planningProject({
        planningStage: 'features',
        acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
      }),
    )
    expect(inconsistent).toEqual({ prd: false, ac: false, design: false, tasks: false })

    // An empty initialized workspace is not an artifact either: only the fields the
    // availability selector reads are needed for this fixture.
    const emptyAcWorkspace = { criteria: [] } as unknown as ProjectRecord['acWorkspaceState']
    const emptyWorkspace = resolveArtifactAvailability(
      planningProject({ acWorkspaceState: emptyAcWorkspace }),
    )
    expect(emptyWorkspace.ac).toBe(false)
  })

  it('resolves the closest available destination for a requested workspace', () => {
    const prdOnly = planningProject()
    expect(resolveArtifactDestination(prdOnly, 'prd')).toBe('prd')
    expect(resolveArtifactDestination(prdOnly, 'ac')).toBe('prd')
    expect(resolveArtifactDestination(prdOnly, 'design')).toBe('prd')
    expect(resolveArtifactDestination(prdOnly, 'tasks')).toBe('prd')

    const withAc = planningProject({
      acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
    })
    expect(resolveArtifactDestination(withAc, 'ac')).toBe('ac')
    expect(resolveArtifactDestination(withAc, 'design')).toBe('ac')
    expect(resolveArtifactDestination(withAc, 'tasks')).toBe('ac')

    const withDesign = planningProject({
      acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
      designGenerationResult: designResult('proj_guardrail'),
    })
    expect(resolveArtifactDestination(withDesign, 'design')).toBe('design')
    expect(resolveArtifactDestination(withDesign, 'tasks')).toBe('design')

    const withAll = planningProject({
      acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
      taskGenerationResult: taskResult('proj_guardrail'),
    })
    expect(resolveArtifactDestination(withAll, 'tasks')).toBe('tasks')

    const incomplete = planningProject({ planningStage: 'features' })
    expect(resolveArtifactDestination(incomplete, 'prd')).toBe('initial-planning')
    expect(resolveArtifactDestination(incomplete, 'design')).toBe('initial-planning')
    expect(resolveArtifactDestination(incomplete, 'tasks')).toBe('initial-planning')
  })
})

describe('locked workspace tabs', () => {
  let container: HTMLElement
  let root: Root

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  async function renderTabs(availability: ProjectArtifactAvailability, onSelectArtifact = vi.fn()) {
    await act(async () => {
      root.render(
        <ArtifactTabs
          activeArtifact="prd"
          hasAc={availability.ac}
          acNeedsReview={false}
          hasDesign={availability.design}
          hasTasks={availability.tasks}
          tasksNeedsReview={false}
          onSelectArtifact={onSelectArtifact}
        />,
      )
    })
    return Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
  }

  it('disables unavailable tabs without announcing them', async () => {
    const onSelectArtifact = vi.fn()
    const tabs = await renderTabs(
      { prd: true, ac: false, design: false, tasks: false },
      onSelectArtifact,
    )

    expect(tabs).toHaveLength(4)
    expect(tabs[0]?.disabled).toBe(false)
    expect(tabs[1]?.disabled).toBe(true)
    expect(tabs[2]?.disabled).toBe(true)
    expect(tabs[3]?.disabled).toBe(true)

    // Lock indicator only on unavailable tabs, and no interactive hover styling.
    expect(tabs[0]?.querySelectorAll('svg')).toHaveLength(1)
    expect(tabs[1]?.querySelectorAll('svg')).toHaveLength(2)
    expect(tabs[2]?.querySelectorAll('svg')).toHaveLength(2)
    expect(tabs[3]?.querySelectorAll('svg')).toHaveLength(2)
    expect(tabs[1]?.className).toContain('cursor-not-allowed')
    expect(tabs[1]?.className).not.toContain('hover:bg-surface-hover')
    expect(tabs[2]?.className).not.toContain('hover:bg-surface-hover')
    expect(tabs[3]?.className).not.toContain('hover:bg-surface-hover')

    await act(async () => {
      tabs[1]?.click()
      tabs[2]?.click()
      tabs[3]?.click()
    })
    expect(onSelectArtifact).not.toHaveBeenCalled()
    expect(container.textContent).not.toContain('before opening this workspace')

    await act(async () => {
      tabs[0]?.click()
    })
    expect(onSelectArtifact).toHaveBeenCalledWith('prd')
  })

  it('unlocks a tab and drops its lock indicator once its artifact is committed', async () => {
    const tabs = await renderTabs({ prd: true, ac: true, design: false, tasks: false })

    expect(tabs[1]?.disabled).toBe(false)
    expect(tabs[1]?.querySelectorAll('svg')).toHaveLength(1)
    expect(tabs[1]?.className).toContain('hover:bg-surface-hover')
    expect(tabs[2]?.disabled).toBe(true)
    expect(tabs[2]?.querySelectorAll('svg')).toHaveLength(2)
    expect(tabs[3]?.disabled).toBe(true)
    expect(tabs[3]?.querySelectorAll('svg')).toHaveLength(2)
  })
})

describe('artifact route guards', () => {
  let container: HTMLElement
  let root: Root

  beforeEach(() => {
    window.localStorage.clear()
    clearMockProjectLibrary()
    useSessionStore.getState().resetForTests()
    useSessionStore.getState().signInForTests(TEST_USER, { onboardingStatus: 'completed' })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
    clearMockProjectLibrary()
  })

  async function mountGuardedRouter(
    initialEntry: string,
    project: ReturnType<typeof planningProject>,
  ) {
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [project] })
    const rootRoute = createRootRoute({ component: () => <Outlet /> })
    const planningRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId',
      component: () => <div data-testid="initial-planning">Initial planning</div>,
    })
    const artifactRoutes = (['prd', 'ac', 'design', 'tasks'] as const).map((artifact) => {
      const route = createRoute({
        getParentRoute: () => rootRoute,
        path: `/projects/$projectId/${artifact}`,
        component: () => {
          const { projectId } = route.useParams()
          return (
            <ArtifactRouteGuard projectId={projectId} artifact={artifact}>
              <div data-testid={`${artifact}-workspace`}>{artifact} workspace</div>
            </ArtifactRouteGuard>
          )
        },
      })
      return route
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([planningRoute, ...artifactRoutes]),
      history: createMemoryHistory({ initialEntries: [initialEntry] }),
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    await act(async () => {
      await router.load()
      root.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      )
    })
    for (let round = 0; round < 8; round += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10))
      })
    }
    return router
  }

  it('redirects an unavailable workspace route to the committed predecessor', async () => {
    const router = await mountGuardedRouter('/projects/proj_guardrail/tasks', planningProject())

    expect(router.state.location.pathname).toBe('/projects/proj_guardrail/prd')
    expect(container.querySelector('[data-testid="tasks-workspace"]')).toBeNull()
    expect(container.querySelector('[data-testid="prd-workspace"]')).not.toBeNull()
    expect(container.textContent).not.toContain('before opening this workspace')
    expect(container.textContent).not.toContain('Dismiss')
  })

  it('falls back to the initial planning destination while planning is incomplete', async () => {
    const router = await mountGuardedRouter(
      '/projects/proj_guardrail/ac',
      planningProject({ planningStage: 'features' }),
    )

    expect(router.state.location.pathname).toBe('/projects/proj_guardrail')
    expect(container.querySelector('[data-testid="initial-planning"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="ac-workspace"]')).toBeNull()
  })

  it('renders an available workspace and keeps a committed project unlocked on hydration', async () => {
    const router = await mountGuardedRouter('/projects/proj_guardrail/prd', planningProject())

    expect(router.state.location.pathname).toBe('/projects/proj_guardrail/prd')
    expect(container.querySelector('[data-testid="prd-workspace"]')).not.toBeNull()
  })

  it('accepts the acceptance-criteria destination once the criteria are committed', async () => {
    const project = planningProject({
      acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
    })

    const router = await mountGuardedRouter('/projects/proj_guardrail/ac', project)

    expect(router.state.location.pathname).toBe('/projects/proj_guardrail/ac')
    expect(container.querySelector('[data-testid="ac-workspace"]')).not.toBeNull()

    const tasksRouter = await mountGuardedRouter('/projects/proj_guardrail/tasks', project)

    expect(tasksRouter.state.location.pathname).toBe('/projects/proj_guardrail/ac')
    expect(container.querySelector('[data-testid="tasks-workspace"]')).toBeNull()
  })

  it('accepts the design destination once design is committed and gates tasks behind it', async () => {
    const project = planningProject({
      acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
      designGenerationResult: designResult('proj_guardrail'),
    })

    const router = await mountGuardedRouter('/projects/proj_guardrail/design', project)

    expect(router.state.location.pathname).toBe('/projects/proj_guardrail/design')
    expect(container.querySelector('[data-testid="design-workspace"]')).not.toBeNull()

    const tasksRouter = await mountGuardedRouter('/projects/proj_guardrail/tasks', project)

    expect(tasksRouter.state.location.pathname).toBe('/projects/proj_guardrail/design')
    expect(container.querySelector('[data-testid="tasks-workspace"]')).toBeNull()
  })

  it('accepts the tasks destination once the task plan is committed', async () => {
    const router = await mountGuardedRouter(
      '/projects/proj_guardrail/tasks',
      planningProject({
        acceptanceCriteriaGenerationResult: acceptanceCriteriaResult('proj_guardrail'),
        taskGenerationResult: taskResult('proj_guardrail'),
      }),
    )

    expect(router.state.location.pathname).toBe('/projects/proj_guardrail/tasks')
    expect(container.querySelector('[data-testid="tasks-workspace"]')).not.toBeNull()
  })
})
