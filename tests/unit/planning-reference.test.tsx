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
import { WorkspaceTopbar } from '@/components/layout/main-workspace/workspace-topbar'
import { CanvasShell } from '@/features/feature-canvas/components/canvas-shell'
import {
  PlanningReferencePage,
  PlanningStageGuard,
} from '@/features/planning-reference/planning-reference-page'
import {
  parseWorkspaceReturnTarget,
  resolveWorkspaceReturnTarget,
} from '@/features/planning-reference/domain/workspace-navigation'
import type { ProjectRecord } from '@/schemas/project'
import { createEmptyAnswer } from '@/schemas/discovery'
import {
  clearMockProjectLibrary,
  mockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { useMockSessionStore } from '@/stores/mock-session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const OWNER = {
  id: 'mock-user-r385',
  displayName: 'Reference Tester',
  email: 'reference@example.com',
  provider: 'google' as const,
}

const now = '2026-12-07T10:00:00.000Z'

function completedProject(): ProjectRecord {
  const base = createSourceProjectFixtures(OWNER.id)[0]!
  const answer = {
    ...createEmptyAnswer('BL01'),
    freeText: 'University students',
    otherSelected: true,
    otherText: 'University students',
  }
  return {
    ...base,
    confirmedDiscovery: {
      projectId: base.id,
      projectName: base.name,
      ideaText: 'A personal finance app for university students to record expenses.',
      categoryKey: 'finance-fintrack',
      analysisSummary: 'Confirmed student finance scope.',
      items: [
        {
          questionId: 'BL01',
          code: 'BL01',
          sectionTitle: 'Project basics',
          prompt: 'Who is the product for?',
          displayValue: 'University students',
          rawAnswer: answer,
        },
        {
          questionId: 'BL03',
          code: 'BL03',
          sectionTitle: 'Project basics',
          prompt: 'What outcome should the app deliver?',
          displayValue: 'Save users time',
          rawAnswer: { ...createEmptyAnswer('BL03'), selectedIds: ['save-time'] },
        },
      ],
      resolvedConflictIds: [],
      confirmedAt: now,
    },
    acceptanceCriteriaGenerationResult: {
      operationId: 'op_reference_ac',
      projectId: base.id,
      projectName: base.name,
      sourcePrdRevision: 'prd_r1',
      sourceMeaningfulPrdRevision: 'prd_r1',
      sourceFeatureRevision: 'feat_r1',
      criteria: [],
      generatedAt: now,
    },
    discoveryDraft: {
      ideaText: 'A personal finance app for university students to record expenses.',
      categoryKey: 'finance-fintrack',
      inferredName: 'Fintrack',
      analysisSummary: 'Confirmed student finance scope.',
      currentQuestionIndex: 0,
      currentSection: 'details',
      viewMode: 'review',
      questions: [],
      answers: {
        BL01: { ...answer, questionId: 'BL01' },
        BL03: { ...createEmptyAnswer('BL03'), selectedIds: ['save-time'], questionId: 'BL03' },
      },
      updatedAt: now,
    },
    techStackDraft: {
      projectId: base.id,
      discoveryRevision: 'disc_r1',
      stackRevision: 'stack_r1',
      categories: [
        {
          id: 'frontend',
          name: 'Frontend',
          description: 'Web client',
          required: true,
          isCustom: false,
        },
        {
          id: 'database',
          name: 'Database',
          description: 'Records',
          required: true,
          isCustom: false,
        },
      ],
      baseline: null,
      selections: [
        {
          categoryId: 'frontend',
          technologyId: 'react',
          recommendationStatus: 'recommended',
          rationale: 'Confirmed web client.',
        },
        {
          categoryId: 'database',
          technologyId: 'postgresql',
          recommendationStatus: 'recommended',
          rationale: 'Relational records.',
        },
      ],
      customTechnologies: {},
      compatibility: { stackRevision: 'stack_r1', status: 'compatible', issues: [] },
      updatedAt: now,
    },
  }
}

function unfinishedProject(): ProjectRecord {
  const base = createSourceProjectFixtures(OWNER.id).find(
    (project) => project.planningStage === 'discovery',
  )!
  return base
}

let container: HTMLDivElement
let root: Root | null = null

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  clearMockProjectLibrary()
  useMockSessionStore.getState().signInMock(OWNER, { onboardingStatus: 'completed' })
  seedMockProjectLibrary({
    ownerId: OWNER.id,
    projects: [completedProject(), unfinishedProject()],
  })
})

afterEach(() => {
  if (root) act(() => root?.unmount())
  root = null
  container.remove()
  clearMockProjectLibrary()
})

async function flush(rounds = 10) {
  for (let round = 0; round < rounds; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 8))
    })
  }
}

function referenceRouter(kind: 'discovery' | 'tech-stack', from?: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const rootRoute = createRootRoute({ component: () => <Outlet /> })
  const referenceRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/$projectId/workspace/$kind',
    component: () => {
      const { projectId, kind: routeKind } = referenceRoute.useParams()
      return (
        <PlanningReferencePage
          projectId={projectId}
          kind={routeKind as 'discovery' | 'tech-stack'}
          from={parseWorkspaceReturnTarget(from)}
        />
      )
    },
  })
  const prdRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/$projectId/prd',
    component: () => <div>PRD workspace destination</div>,
  })
  const acRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/$projectId/ac',
    component: () => <div>AC workspace destination</div>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([referenceRoute, prdRoute, acRoute]),
    history: createMemoryHistory({
      initialEntries: [`/projects/proj_fintrack/workspace/${kind}${from ? `?from=${from}` : ''}`],
    }),
  })
  return { queryClient, router }
}

async function renderReference(kind: 'discovery' | 'tech-stack', from?: string) {
  const { queryClient, router } = referenceRouter(kind, from)
  root = createRoot(container)
  await act(async () => {
    root?.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
  })
  await flush()
  return router
}

describe('R38.5 planning reference pages', () => {
  it('validates return targets against committed artifacts and falls back to the closest predecessor', () => {
    const project = completedProject()
    expect(resolveWorkspaceReturnTarget(project, 'ac')).toBe('ac')
    // The fixture stores a task preview but no committed task artifact, so Tasks is
    // unavailable and the fallback is the committed Acceptance Criteria workspace.
    expect(resolveWorkspaceReturnTarget(project, 'tasks')).toBe('ac')
    expect(resolveWorkspaceReturnTarget(project)).toBe('prd')
    expect(
      resolveWorkspaceReturnTarget(
        {
          ...project,
          acWorkspaceState: null,
          acceptanceCriteriaGenerationResult: null,
        },
        'ac',
      ),
    ).toBe('prd')
    expect(parseWorkspaceReturnTarget('tasks')).toBe('tasks')
    expect(parseWorkspaceReturnTarget('https://evil.example')).toBeUndefined()
  })

  it('reuses the original Discovery review UI read-only and returns to the originating artifact', async () => {
    const router = await renderReference('discovery', 'prd')

    // Original pre-planning review presentation, not a new reference design.
    expect(container.textContent).toContain('Project brief')
    expect(container.textContent).toContain('University students')
    expect(container.textContent).toContain('Save users time')
    expect(container.querySelector('textarea')).toBeNull()

    const allAnswersTab = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('All answers'),
    )!
    await act(async () => allAnswersTab.click())
    await flush()
    expect(container.querySelectorAll('article').length).toBeGreaterThan(0)
    expect(container.querySelector('textarea')).toBeNull()

    // R38.39 §9: read-only reference views expose no editing or recommendation actions.
    expect(container.querySelectorAll('button[aria-label^="Edit"]')).toHaveLength(0)
    expect(container.textContent).not.toContain('Recommend for me')
    expect(container.textContent).not.toContain('Recommend all answers')
    expect(container.textContent).not.toContain('Update idea')

    const chooseStack = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Continue to tech stack'),
    ) as HTMLButtonElement
    expect(chooseStack.disabled).toBe(true)

    // Reference navbar replaces the planning header instead of duplicating it.
    expect(container.textContent).toContain('Back to workspace')
    expect(container.textContent).not.toContain('Save & exit')
    expect(container.textContent).not.toContain('Tech stack (upcoming)')

    const back = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Back to workspace'),
    )!
    expect(back.querySelector('svg')).not.toBeNull()
    await act(async () => back.click())
    await flush()
    expect(router.state.location.pathname).toBe('/projects/proj_fintrack/prd')
    expect(container.textContent).toContain('PRD workspace destination')
  })

  it('reuses the original Tech Stack UI with selections and generation disabled', async () => {
    const router = await renderReference('tech-stack', 'ac')

    // Original pre-planning tech stack presentation, not a new reference design.
    expect(container.textContent).toContain('Choose your tech stack')
    expect(container.textContent).toContain('React')
    expect(container.textContent).toContain('PostgreSQL')
    expect(container.textContent).toContain('Confirmed web client.')

    const chooserButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[aria-label^="Change technology"]'),
    )
    expect(chooserButtons.length).toBeGreaterThan(0)
    expect(chooserButtons.every((button) => button.disabled)).toBe(true)

    const addTechnology = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Add technology'),
    ) as HTMLButtonElement
    expect(addTechnology.disabled).toBe(true)

    const generate = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Generate scope'),
    ) as HTMLButtonElement
    expect(generate).toBeDefined()
    expect(generate.disabled).toBe(true)
    expect(container.textContent).not.toContain('Save & exit')

    const back = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Back to workspace'),
    )!
    await act(async () => back.click())
    await flush()
    expect(router.state.location.pathname).toBe('/projects/proj_fintrack/ac')
    expect(container.textContent).toContain('AC workspace destination')
  })

  it('adds contextual icons to every project dropdown option', async () => {
    const onNavigateDiscovery = vi.fn()
    root = createRoot(container)
    await act(async () => {
      root?.render(
        <WorkspaceTopbar
          projectName="Fintrack"
          activeArtifact="prd"
          hasAc
          acNeedsReview={false}
          hasTasks
          tasksNeedsReview={false}
          saveState="saved"
          onSelectArtifact={() => {}}
          onOpenProjectContext={() => {}}
          onNavigateFeatureCanvas={() => {}}
          onNavigateTechStack={() => {}}
          onNavigateDiscovery={onNavigateDiscovery}
          onBackToProjects={() => {}}
          onOpenExport={() => {}}
        />,
      )
    })

    const trigger = container.querySelector<HTMLButtonElement>(
      '[aria-label="Project menu for Fintrack"]',
    )!
    await act(async () => {
      trigger.click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      'Project context',
      'Open Scope',
      'Tech stack',
      'Discovery summary',
      'All projects',
    ])
    for (const item of items) {
      expect(item.querySelector('svg')).not.toBeNull()
    }
    const discovery = items.find((item) => item.textContent?.includes('Discovery summary'))!
    act(() => discovery.click())
    expect(onNavigateDiscovery).toHaveBeenCalledTimes(1)
  })

  it('keeps exactly one Back to workspace action in reference canvas headers', () => {
    const onBack = vi.fn()
    root = createRoot(container)
    act(() => {
      root?.render(
        <CanvasShell
          projectName="Fintrack"
          nodes={[]}
          saveStatus="saved"
          searchQuery=""
          scopeView="map"
          onSearchQueryChange={() => {}}
          onSelectSearchResult={() => {}}
          onScopeViewChange={() => {}}
          onSaveAndExit={() => {}}
          onGeneratePrd={() => {}}
          referenceMode
          workspaceNavigation={{ label: 'Back to workspace', onBack }}
        >
          <div>canvas body</div>
        </CanvasShell>,
      )
    })

    const text = container.textContent ?? ''
    expect(text).toContain('Back to workspace')
    expect(text).not.toContain('Fintrack')
    expect(text).not.toContain('Exit')
    expect(text).not.toContain('Generate PRD')
    expect(container.querySelectorAll('header')).toHaveLength(1)
    const back = container.querySelector<HTMLButtonElement>('header button')!
    expect(back.querySelector('svg')).not.toBeNull()
    act(() => back.click())
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('blocks obsolete initial-planning mutations for completed projects', async () => {
    const project = completedProject()
    await expect(
      mockProjectService.saveDiscoveryDraft({
        ownerId: OWNER.id,
        projectId: project.id,
        discoveryDraft: {
          ideaText: 'Overwrite',
          categoryKey: 'finance-fintrack',
          inferredName: 'Fintrack',
          analysisSummary: '',
          currentQuestionIndex: 0,
          currentSection: 'basics',
          viewMode: 'questions',
          questions: [],
          answers: {},
          updatedAt: now,
        },
        delayMs: 0,
      }),
    ).rejects.toThrow(/Initial planning is already complete/)

    await expect(
      mockProjectService.saveFeatureCanvas({
        ownerId: OWNER.id,
        projectId: project.id,
        featureCanvasState: project.featureCanvasState!,
        delayMs: 0,
      }),
    ).rejects.toThrow(/Initial planning is already complete/)
  })

  it('keeps unfinished projects editable through their planning mutations', async () => {
    const project = unfinishedProject()
    const updated = await mockProjectService.saveDiscoveryDraft({
      ownerId: OWNER.id,
      projectId: project.id,
      discoveryDraft: {
        ...(project.discoveryDraft ?? {
          ideaText: 'Booknest',
          categoryKey: 'generic',
          inferredName: 'Booknest',
          analysisSummary: '',
          currentQuestionIndex: 0,
          currentSection: 'basics',
          viewMode: 'questions',
          questions: [],
          answers: {},
          updatedAt: now,
        }),
        ideaText: 'Updated reading tracker idea',
      },
      delayMs: 0,
    })
    expect(updated.discoveryDraft?.ideaText).toBe('Updated reading tracker idea')
    expect(updated.planningStage).toBe('discovery')
  })

  it('redirects completed projects from editable planning URLs to reference routes', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const rootRoute = createRootRoute({ component: () => <Outlet /> })
    const discoveryRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/discovery',
      component: function PlanningRoute() {
        const { projectId } = discoveryRoute.useParams()
        return <PlanningStageGuard projectId={projectId} stage="discovery" />
      },
    })
    const referenceRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/workspace/$stage',
      component: () => <div>Read-only reference destination</div>,
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([discoveryRoute, referenceRoute]),
      history: createMemoryHistory({ initialEntries: ['/projects/proj_fintrack/discovery'] }),
    })

    root = createRoot(container)
    await act(async () => {
      root?.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      )
    })
    await flush()

    expect(router.state.location.pathname).toBe('/projects/proj_fintrack/workspace/discovery')
    expect(container.textContent).toContain('Read-only reference destination')
  })

  it('does not force unfinished projects into reference mode', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const rootRoute = createRootRoute({ component: () => <Outlet /> })
    const discoveryRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/discovery',
      component: function PlanningRoute() {
        const { projectId } = discoveryRoute.useParams()
        return <PlanningStageGuard projectId={projectId} stage="discovery" />
      },
    })
    const referenceRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/workspace/$stage',
      component: () => <div>Read-only reference destination</div>,
    })
    const router = createRouter({
      routeTree: rootRoute.addChildren([discoveryRoute, referenceRoute]),
      history: createMemoryHistory({
        initialEntries: [`/projects/${unfinishedProject().id}/discovery`],
      }),
    })

    root = createRoot(container)
    await act(async () => {
      root?.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      )
    })
    await flush()

    expect(router.state.location.pathname).toBe(`/projects/${unfinishedProject().id}/discovery`)
    expect(container.textContent).not.toContain('Read-only reference destination')
  })
})
