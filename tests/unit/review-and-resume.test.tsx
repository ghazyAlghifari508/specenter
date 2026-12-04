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
import { classifyIdea } from '@/features/discovery/content/discovery-fixtures'
import { DiscoveryPage } from '@/features/discovery/discovery-page'
import { ProjectWorkspaceHandoffPage } from '@/features/discovery/project-resume-router'
import { TechStackPage } from '@/features/tech-stack/tech-stack-page'
import { ThemeProvider } from '@/lib/theme'
import { createMockTechStackService } from '@/services/mock/tech-stack'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TEST_USER = {
  id: 'mock-user-f11-review',
  displayName: 'Nadia Patel',
  email: 'nadia@example.com',
  provider: 'google' as const,
}

function createMatchMediaMock() {
  return vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

async function flushUi(rounds = 6) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function waitForText(container: ParentNode, text: string, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (container.textContent?.includes(text)) {
      return
    }
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  }
  throw new Error(`Timed out waiting for "${text}"`)
}

async function clickButton(container: ParentNode, matchText: string) {
  const buttons = Array.from(container.querySelectorAll('button'))
  const btn =
    buttons.find((b) => b.textContent?.trim() === matchText) ??
    buttons.find((b) => b.textContent?.includes(matchText))
  if (!btn) {
    throw new Error(`Button "${matchText}" not found`)
  }
  await act(async () => {
    btn.click()
  })
}

async function setTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype = HTMLTextAreaElement.prototype
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value')
    descriptor?.set?.call(textarea, value)
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
    textarea.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

describe('F11 Review Answers, Inline Editing, Idea Revision & Draft Resume', () => {
  const cleanups: Array<() => Promise<void>> = []

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: createMatchMediaMock(),
    })
    window.localStorage.clear()
    clearMockProjectLibrary()
    seedMockProjectLibrary({ ownerId: TEST_USER.id, projects: [] })
    useMockSessionStore.getState().resetForTests(true)
    useMockSessionStore.getState().signInMock(TEST_USER, { onboardingStatus: 'completed' })
  })

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()
      if (fn) {
        await fn()
      }
    }
    vi.restoreAllMocks()
  })

  async function seedCompletedDraftForReview(projectService: ProjectService) {
    const ideaText =
      'I want to build a personal finance web application where users can track daily expenses, categorize transactions, set monthly budgets, and view spending reports.'
    const analysis = classifyIdea(ideaText)

    return projectService.createDraftProject({
      ownerId: TEST_USER.id,
      name: 'Fintrack',
      description: ideaText,
      discoveryDraft: {
        ideaText,
        categoryKey: analysis.categoryKey,
        inferredName: 'Fintrack',
        analysisSummary: analysis.analysisSummary,
        currentQuestionIndex: 5,
        currentSection: 'details',
        viewMode: 'review',
        questions: analysis.questions,
        answers: {
          BL01: {
            questionId: 'BL01',
            selectedIds: [],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: 'Individuals and families need clear household spending records.',
            uncertain: false,
            optionalDeclined: false,
          },
          BL02: {
            questionId: 'BL02',
            selectedIds: ['spreadsheets-documents'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          BL03: {
            questionId: 'BL03',
            selectedIds: ['save-time'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          BL04: {
            questionId: 'BL04',
            selectedIds: [],
            otherSelected: false,
            otherText: '',
            customItems: ['Track expenses', 'Set monthly budgets'],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          BL05: {
            questionId: 'BL05',
            selectedIds: ['ease-of-use', 'privacy'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          BL06: {
            questionId: 'BL06',
            selectedIds: [],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: 'Monthly PDF export',
            uncertain: false,
            optionalDeclined: false,
          },
          DQ01: {
            questionId: 'DQ01',
            selectedIds: ['personal-expense-tracking'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          DQ02: {
            questionId: 'DQ02',
            selectedIds: ['individuals', 'families'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          DQ03: {
            questionId: 'DQ03',
            selectedIds: ['record-income-and-expenses', 'set-monthly-budgets'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          DQ04: {
            questionId: 'DQ04',
            selectedIds: ['private-records'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          DQ05: {
            questionId: 'DQ05',
            selectedIds: ['simple-and-easy-interface', 'data-privacy'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          DQ06: {
            questionId: 'DQ06',
            selectedIds: [],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: 'Monthly PDF export',
            uncertain: false,
            optionalDeclined: false,
          },
          'FIN-TRANSACTION-TYPES': {
            questionId: 'FIN-TRANSACTION-TYPES',
            selectedIds: ['income', 'expenses'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
          'FIN-RECURRING-TRANSACTIONS': {
            questionId: 'FIN-RECURRING-TRANSACTIONS',
            selectedIds: ['no'],
            otherSelected: false,
            otherText: '',
            customItems: [],
            freeText: '',
            uncertain: false,
            optionalDeclined: false,
          },
        },
        updatedAt: new Date().toISOString(),
      },
    })
  }

  async function mountRouter(initialEntry: string, projectService: ProjectService) {
    const rootRoute = createRootRoute({
      component: () => (
        <ThemeProvider>
          <Outlet />
        </ThemeProvider>
      ),
    })

    const projectIndexRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId',
      component: () => {
        const { projectId } = projectIndexRoute.useParams()
        return <ProjectWorkspaceHandoffPage projectId={projectId} projectService={projectService} />
      },
    })

    const discoveryRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/discovery',
      component: () => {
        const { projectId } = discoveryRoute.useParams()
        return <DiscoveryPage projectId={projectId} projectService={projectService} />
      },
    })

    const techStackService = createMockTechStackService({ defaultDelayMs: 0 })

    const techStackRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/projects/$projectId/tech-stack',
      component: () => {
        const { projectId } = techStackRoute.useParams()
        return (
          <TechStackPage
            projectId={projectId}
            projectService={projectService}
            techStackService={techStackService}
          />
        )
      },
    })

    const appRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/app',
      component: () => <div>All projects</div>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([
        projectIndexRoute,
        discoveryRoute,
        techStackRoute,
        appRoute,
      ]),
      history: createMemoryHistory({ initialEntries: [initialEntry] }),
    })

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root: Root = createRoot(container)
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    await act(async () => {
      await router.load()
      root.render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      )
    })
    await flushUi()

    cleanups.push(async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    })

    return { container, router }
  }

  it('edits an answer inline on Review while preserving all unrelated answers and confirms into F12 tech stack', async () => {
    const projectService = createMockProjectService()
    const created = await seedCompletedDraftForReview(projectService)
    const { container, router } = await mountRouter(
      `/projects/${created.id}/discovery`,
      projectService,
    )

    expect(container.textContent).toContain('Review your project details')
    expect(container.textContent).toContain(
      'Individuals and families need clear household spending records.',
    )
    expect(container.textContent).toContain('Monthly PDF export')

    // Inline edit the optional Project basics constraints (BL06)
    const editNotesBtn = container.querySelector(
      'button[aria-label="Edit Are there any additional requirements or constraints?"]',
    ) as HTMLButtonElement
    await act(async () => {
      editNotesBtn.click()
    })
    await flushUi(2)

    expect(container.textContent).toContain('Editing')
    const notesTextarea = container.querySelector('textarea[aria-label]') as HTMLTextAreaElement
    await setTextareaValue(notesTextarea, 'CSV and PDF export')
    await clickButton(container, 'Save')
    await flushUi()

    // Updated note present, unrelated answers untouched
    expect(container.textContent).toContain('CSV and PDF export')
    expect(container.textContent).toContain(
      'Individuals and families need clear household spending records.',
    )
    expect(container.textContent).toContain('Set monthly budgets')

    // Confirm discovery into the implemented tech stack stage
    await clickButton(container, 'Choose tech stack')
    await flushUi(12)

    expect(router.state.location.pathname).toBe(`/projects/${created.id}/tech-stack`)
    expect(container.textContent).toContain('Choose your tech stack')
    expect(container.textContent).toContain('Generate features')

    const persisted = await projectService.getProject({
      ownerId: TEST_USER.id,
      projectId: created.id,
    })
    expect(persisted?.planningStage).toBe('tech-stack')
    expect(persisted?.confirmedDiscovery?.items).toHaveLength(9)
  })

  it('confirms Project idea changes cleanly, reconciles compatible vs changed questions, and supports resuming saved drafts', async () => {
    const projectService = createMockProjectService()
    const created = await seedCompletedDraftForReview(projectService)

    // First verify Draft Resume via /projects/$projectId opens directly into saved position with banner
    const resumed = await mountRouter(`/projects/${created.id}`, projectService)
    expect(resumed.container.textContent).toContain('Resumed from your saved draft.')
    expect(resumed.container.textContent).toContain('Review your project details')

    // Edit Project idea -> Update your project idea? dialog -> Update idea reconciles cleanly
    const editIdeaBtn = resumed.container.querySelector(
      'button[aria-label="Edit Project idea"]',
    ) as HTMLButtonElement
    await act(async () => {
      editIdeaBtn.click()
    })
    await flushUi(2)

    const ideaTextarea = resumed.container.querySelector(
      'textarea[aria-label="Project idea"]',
    ) as HTMLTextAreaElement
    await setTextareaValue(
      ideaTextarea,
      'I want to build an online learning platform where instructors publish video courses and quizzes.',
    )
    await clickButton(resumed.container, 'Save')
    await flushUi(2)

    expect(document.body.textContent).toContain('Update your project idea?')
    expect(document.body.textContent).toContain(
      'Some discovery questions may need to change based on your updated description.',
    )

    await clickButton(document.body, 'Update idea')
    await waitForText(resumed.container, 'Learntrack')

    // Category switched from Fintrack -> Learntrack, free-text note preserved, changed questions marked for review
    expect(resumed.container.textContent).toContain('Learntrack')
    expect(resumed.container.textContent).toContain('Monthly PDF export')
    expect(resumed.container.textContent).toContain('Needs answer')
  })
})
