// @vitest-environment jsdom
import { act, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { DesignSurface } from '@/features/design/components/design-surface'
import { firstHeadingTarget } from '@/features/design/domain/content-editing'
import { DESIGN_EDIT_MESSAGE_TYPE } from '@/features/design/domain/editing-bridge'
import { buildDraftDesignArtifact } from '@/features/design/domain/generation/draft-artifact'
import type {
  DesignFrameStatus,
  DesignProvisionalDocument,
} from '@/features/design/domain/generation/provisional-design'
import {
  configureGenerationProject,
  getDesignDraftChanges,
  getGenerationOperations,
  getLiveGenerationAnswer,
  recoverGenerationOperations,
  resetAllGenerationState,
  retryGeneration,
  saveDesignDraftContent,
  saveDesignDraftLayout,
  startDesignGeneration,
} from '@/features/generation/generation-manager'
import { DesignWorkspacePage } from '@/features/design/design-workspace'
import {
  ProjectAssistantProvider,
  useProjectAssistant,
} from '@/features/project-assistant/project-assistant-provider'
import { migrateProjectAssistantConversations } from '@/features/project-assistant/domain/project-assistant'
import { projectQueryKeys } from '@/features/projects/hooks/use-projects'
import { ThemeProvider } from '@/lib/theme'
import type { AiOperationPublicRecord } from '@/schemas/ai'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import {
  getAiOperationStatusFn,
  recoverAcGenerationFn,
  recoverBuildGenerationFn,
  recoverDesignGenerationFn,
  recoverSpecGenerationFn,
  startDesignGenerationFn,
} from '@/services/ai-functions'
import { serverDesignGenerationService } from '@/services/design-generation-client'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { ApplyDesignProposalInputSchema } from '@/schemas/workspace'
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

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const OWNER_ID = 'owner_draft_edit'
const PROJECT_ID = 'proj_draft_edit'
const OP_ID = '6d3c22b5-7e1b-4a2f-8c51-2a4f9b0d1e2f'
const NOW = '2026-12-29T00:00:00.000Z'
const NAMES = ['Home', 'Catalog', 'Checkout']

function html(title: string): string {
  return `<!DOCTYPE html><html><head><title>Page</title></head><body><main><h1>${title}</h1><p>Body copy.</p></main></body></html>`
}

function draft(...statuses: DesignFrameStatus[]): DesignProvisionalDocument {
  const frames = statuses.map((status, index) => {
    const name = NAMES[index] ?? ''
    return {
      id: `screen_${name.toLowerCase()}`,
      key: name.toLowerCase(),
      name,
      description: `The ${name} screen.`,
      screenType: 'application',
      featureIds: [],
      acceptanceCriterionIds: [],
      interactions: [],
      device: 'desktop' as const,
      viewport: { width: 1440, height: 900 },
      status,
    }
  })
  const screens = frames
    .filter((frame) => frame.status === 'ready')
    .map((frame) => ({
      id: frame.id,
      name: frame.name,
      featureIds: [],
      acceptanceCriterionIds: [],
      screenType: 'application',
      viewport: frame.viewport,
      device: frame.device,
      html: html(frame.name),
      createdAt: NOW,
      updatedAt: NOW,
    }))
  return {
    screens,
    frames,
    totalScreens: frames.length,
    completedScreens: screens.length,
    updatedAt: NOW,
  }
}

function serverReports(
  status: 'running' | 'succeeded' | 'failed',
  design: DesignProvisionalDocument,
): void {
  const operation: AiOperationPublicRecord = {
    id: OP_ID,
    projectId: PROJECT_ID,
    operationType: 'design.generate-screens',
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
    progress: { design },
  }
  vi.mocked(getAiOperationStatusFn).mockResolvedValue({ ok: true, operation })
}

function createProject(): ProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_ID,
    name: 'Draft editing project',
    description: 'A shop that is still being designed.',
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
          featureId: 'feat',
          moduleTitle: 'Shop',
          sourceRequirementIds: [],
          title: 'Shows the catalog',
          givenText: 'The shop is open.',
          whenText: 'The visitor opens the catalog.',
          thenText: 'The products are listed.',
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
  }
}

const heading = firstHeadingTarget(html('Home'))
const HEADING = {
  elementId: heading?.elementId ?? null,
  path: heading?.path ?? [],
  tag: heading?.tag ?? '',
  signature: heading?.signature ?? '',
}
const projectService = createMockProjectService()
let queryClient = new QueryClient()

function open(project: ProjectRecord): void {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  queryClient.setQueryData(projectQueryKeys.detail(OWNER_ID, PROJECT_ID), project)
  configureGenerationProject(PROJECT_ID, {
    ownerId: OWNER_ID,
    projectId: PROJECT_ID,
    queryClient,
    projectService,
    designGenerationService: serverDesignGenerationService,
  })
}

async function saved(): Promise<ProjectRecord> {
  const pending = projectService.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })
  await vi.advanceTimersByTimeAsync(2_000)
  const project = await pending
  if (!project) throw new Error('Expected the stored project.')
  return project
}

/** Advances the fake clock until the check passes; statuses are polled every 1.5 s. */
async function until(check: () => unknown): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      await check()
      return
    } catch {
      await vi.advanceTimersByTimeAsync(200)
    }
  }
  await check()
}

const design = () => getGenerationOperations(PROJECT_ID).design
const storedHtml = (project: ProjectRecord, id: string) =>
  project.designGenerationResult?.screens.find((screen) => screen.id === id)?.html

/** Runs a generation until the server reported its current state. */
async function startWith(state: DesignProvisionalDocument): Promise<ProjectRecord> {
  const project = createProject()
  seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
  open(project)
  serverReports('running', state)
  const { prdWorkspaceState, acWorkspaceState } = project
  if (!prdWorkspaceState || !acWorkspaceState) throw new Error('Expected a Spec and criteria.')
  expect(
    startDesignGeneration(PROJECT_ID, {
      project,
      document: prdWorkspaceState.document,
      acWorkspace: acWorkspaceState,
    }).ok,
  ).toBe(true)
  await until(() =>
    expect(design()?.progress?.design?.provisional.completedScreens).toBe(state.completedScreens),
  )
  return project
}

describe('Design that is still being generated', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    window.sessionStorage.clear()
    clearMockProjectLibrary()
    for (const recover of [
      recoverSpecGenerationFn,
      recoverAcGenerationFn,
      recoverDesignGenerationFn,
      recoverBuildGenerationFn,
    ]) {
      vi.mocked(recover).mockReset().mockResolvedValue({ ok: true, operationId: null })
    }
    vi.mocked(startDesignGenerationFn)
      .mockReset()
      .mockResolvedValue({ ok: true, operationId: OP_ID })
    vi.spyOn(projectService, 'acceptDesignGeneration').mockImplementation((request) =>
      projectService.saveDesignGenerationResult({
        ownerId: request.ownerId,
        projectId: request.projectId,
        result: {
          ...buildDraftDesignArtifact(createProject(), draft('ready', 'ready', 'ready')),
          id: 'design_accepted',
          versionId: 'designver_1',
        },
      }),
    )
  })

  afterEach(() => {
    resetAllGenerationState()
    clearMockProjectLibrary()
    window.sessionStorage.clear()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('keeps an edit through later results and saves it as a revision of the design', async () => {
    await startWith(draft('ready', 'generating', 'queued'))
    const edit = { id: 'screen_home', html: html('Welcome back') }
    expect(saveDesignDraftContent(PROJECT_ID, [edit])).toEqual({ ok: true })
    saveDesignDraftLayout(PROJECT_ID, {
      screens: [{ id: 'screen_catalog', position: { x: 4_000, y: 80 }, device: 'tablet' }],
    })

    serverReports('running', draft('ready', 'ready', 'generating'))
    await until(() => expect(design()?.progress?.design?.provisional.completedScreens).toBe(2))
    expect(getDesignDraftChanges(PROJECT_ID)?.edits[0]?.html).toBe(edit.html)

    serverReports('succeeded', draft('ready', 'ready', 'ready'))
    await until(() => expect(design()?.status).toBe('completed'))
    const project = await saved()
    expect(storedHtml(project, 'screen_home')).toBe(edit.html)
    expect(storedHtml(project, 'screen_checkout')).toBe(html('Checkout'))
    const artifact = project.designGenerationResult
    expect(artifact?.screens.find((screen) => screen.id === 'screen_catalog')).toMatchObject({
      position: { x: 4_000, y: 80 },
      device: 'tablet',
    })
    // The generated content stays available as the version before the edit.
    expect(artifact?.versionId).not.toBe('designver_1')
    expect(
      artifact?.history?.some((entry) =>
        entry.screens.some((screen) => screen.html === html('Home')),
      ),
    ).toBe(true)
  })

  it('refuses edits of frames that are not ready and of unsafe content', async () => {
    await startWith(draft('ready', 'generating', 'queued'))
    expect(
      saveDesignDraftContent(PROJECT_ID, [{ id: 'screen_catalog', html: html('Early') }]).ok,
    ).toBe(false)
    expect(
      saveDesignDraftContent(PROJECT_ID, [
        { id: 'screen_home', html: '<html><body><script>alert(1)</script></body></html>' },
      ]).ok,
    ).toBe(false)
    expect(getDesignDraftChanges(PROJECT_ID)).toBeUndefined()
  })

  it('does not report completion before the edits are saved, and saves them on retry', async () => {
    await startWith(draft('ready', 'generating', 'queued'))
    saveDesignDraftContent(PROJECT_ID, [{ id: 'screen_home', html: html('Kept') }])
    vi.spyOn(projectService, 'updateDesignContent').mockRejectedValueOnce(new Error('offline'))
    serverReports('succeeded', draft('ready', 'ready', 'ready'))
    await until(() => expect(design()?.failureKind).toBe('save-failed'))
    expect(getDesignDraftChanges(PROJECT_ID)?.edits).toHaveLength(1)

    await retryGeneration(PROJECT_ID, 'design')
    await until(() => expect(design()?.status).toBe('completed'))
    expect(storedHtml(await saved(), 'screen_home')).toBe(html('Kept'))
    expect(startDesignGenerationFn).toHaveBeenCalledTimes(1)
  })

  it('restores edits after a reload that happened before they were saved', async () => {
    await startWith(draft('ready', 'generating', 'queued'))
    saveDesignDraftContent(PROJECT_ID, [{ id: 'screen_home', html: html('Reloaded') }])
    resetAllGenerationState()

    // The design was accepted, but the page closed before the edit was written.
    const accepting = projectService.acceptDesignGeneration({
      ownerId: OWNER_ID,
      projectId: PROJECT_ID,
      operationId: OP_ID,
    })
    await vi.advanceTimersByTimeAsync(2_000)
    const accepted = await accepting
    open(accepted)
    const recovering = recoverGenerationOperations(accepted)
    await vi.advanceTimersByTimeAsync(2_000)
    await recovering
    expect(storedHtml(await saved(), 'screen_home')).toBe(html('Reloaded'))
  })

  it('does not restore stored content that is not safe to show', async () => {
    await startWith(draft('ready', 'generating', 'queued'))
    saveDesignDraftContent(PROJECT_ID, [{ id: 'screen_home', html: html('Safe') }])
    const [key] = Object.keys(window.sessionStorage).filter((name) => name.includes('draft'))
    const stored = window.sessionStorage.getItem(key ?? '') ?? ''
    window.sessionStorage.setItem(
      key ?? '',
      stored.replace('<p>Body copy.</p>', '<script>alert(1)</script>'),
    )
    expect(window.sessionStorage.getItem(key ?? '')).not.toBe(stored)
    resetAllGenerationState()
    open(createProject())
    expect(getDesignDraftChanges(PROJECT_ID)?.edits).toEqual([])
  })

  it('reports real frame progress in one assistant response', async () => {
    const responses = async () =>
      ((await saved()).projectAssistantState?.conversations ?? [])
        .flatMap((conversation) => conversation.messages)
        .filter((message) => message.role === 'assistant')
    const labels = async () => {
      const [message] = await responses()
      return message
        ? getLiveGenerationAnswer(PROJECT_ID, 'design', message.id)?.steps.map((step) => step.label)
        : undefined
    }

    await startWith(draft('generating', 'generating', 'queued'))
    serverReports('running', draft('ready', 'ready', 'generating'))
    await until(async () =>
      expect(await labels()).toEqual([
        'Reading specification and criteria',
        'Planning screens',
        'Generating designs · 2 of 3 ready',
        'Saving designs',
      ]),
    )

    serverReports('failed', draft('ready', 'ready', 'failed'))
    await until(() => expect(design()?.status).toBe('failed'))
    const [response, ...others] = await responses()
    expect(others).toEqual([])
    expect(response?.content).toBe('2 of 3 frames are ready. One frame needs a retry.')
    const stored = response?.generation?.kind === 'completion' ? response.generation.steps : []
    expect(stored?.at(-1)).toMatchObject({
      label: 'Generating designs · 2 of 3 ready',
      state: 'error',
    })
    expect(await labels()).toEqual(stored?.map((step) => step.label))
  })

  describe('on the canvas', () => {
    let container: HTMLDivElement
    let root: Root

    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(6000)
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(900)
      container = document.createElement('div')
      document.body.append(container)
      root = createRoot(container)
    })

    afterEach(() => {
      act(() => root.unmount())
      container.remove()
    })

    const iframe = (name: string) =>
      container.querySelector<HTMLIFrameElement>(`iframe[title="${name}"]`)

    /** Sends what the editing bridge inside the Home frame reports. */
    async function homeReports(event: Record<string, unknown>) {
      const home = iframe('Home')
      const field = (name: string) =>
        new RegExp(`"${name}":"([^"]+)"`).exec(home?.srcdoc ?? '')?.[1] ?? ''
      await act(async () => {
        window.dispatchEvent(
          new MessageEvent('message', {
            source: home?.contentWindow ?? null,
            data: {
              type: DESIGN_EDIT_MESSAGE_TYPE,
              sessionId: field('sessionId'),
              screenId: 'screen_home',
              projectId: PROJECT_ID,
              artifactId: field('artifactId'),
              versionId: field('versionId'),
              label: 'Home',
              ...event,
            },
          }),
        )
        await vi.advanceTimersByTimeAsync(50)
      })
    }

    async function show(surface: () => ReactNode) {
      const router = createRouter({
        routeTree: createRootRoute({ component: () => <>{surface()}</> }),
        history: createMemoryHistory({ initialEntries: ['/'] }),
      })
      await act(async () => {
        root.render(<RouterProvider router={router} />)
        await vi.advanceTimersByTimeAsync(50)
      })
      act(() => container.querySelector<HTMLElement>('[data-testid="design-edit-tool"]')?.click())
    }

    it('edits text in a ready frame while another frame is generated', async () => {
      const project = await startWith(draft('ready', 'generating', 'queued'))
      await show(() => (
        <DesignSurface project={project} artifact={null} onPersistLayout={() => undefined} />
      ))
      await homeReports({ event: 'text-commit', target: HEADING, text: 'Edited while generating' })
      expect(container.querySelector('[role="alert"]')).toBeNull()
      expect(iframe('Home')?.srcdoc).toContain('Edited while generating')

      serverReports('running', draft('ready', 'ready', 'generating'))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3_000)
      })
      expect(iframe('Catalog')).not.toBeNull()
      expect(iframe('Home')?.srcdoc).toContain('Edited while generating')
    })

    it('does not discard text that is being typed when the design is accepted', async () => {
      const project = await startWith(draft('ready', 'ready', 'ready'))
      const accepted: ProjectDesignArtifact = {
        ...buildDraftDesignArtifact(project, draft('ready', 'ready', 'ready')),
        id: 'design_accepted',
        versionId: 'designver_1',
      }
      const onCommitContent = vi.fn(async () => ({ ok: true as const, versionId: 'designver_2' }))
      let accept = () => {}
      function Harness() {
        const [artifact, setArtifact] = useState<ProjectDesignArtifact | null>(null)
        accept = () => setArtifact(accepted)
        return (
          <DesignSurface
            project={project}
            artifact={artifact}
            onPersistLayout={() => undefined}
            onCommitContent={onCommitContent}
          />
        )
      }
      await show(() => <Harness />)
      await homeReports({ event: 'text-start', element: HEADING })
      const typing = iframe('Home')
      const source = typing?.srcdoc
      act(() => accept())
      expect(iframe('Home')).toBe(typing)
      expect(iframe('Home')?.srcdoc).toBe(source)

      await homeReports({ event: 'text-commit', target: HEADING, text: 'Finished typing' })
      expect(onCommitContent).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          baseVersionId: 'designver_1',
          screens: [{ id: 'screen_home', html: expect.stringContaining('Finished typing') }],
        }),
      )
    })

    describe('in the workspace', () => {
      let selected: ReturnType<typeof useProjectAssistant>['selectedContext'] = null
      const button = (name: string) =>
        container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
      const settle = (ms = 100) => act(() => vi.advanceTimersByTimeAsync(ms))
      async function click(name: string) {
        expect(button(name), name).not.toBeNull()
        act(() => button(name)?.click())
        await settle()
      }

      function Probe() {
        selected = useProjectAssistant().selectedContext
        return null
      }

      async function openWorkspace(state: DesignProvisionalDocument) {
        useSessionStore.getState().signInForTests(
          {
            id: OWNER_ID,
            displayName: 'Draft Owner',
            email: 'draft-owner@example.com',
            provider: 'google',
          },
          { onboardingStatus: 'completed' },
        )
        await startWith(state)
        const router = createRouter({
          routeTree: createRootRoute({
            component: () => (
              <ToastProvider>
                <ProjectAssistantProvider projectId={PROJECT_ID} projectService={projectService}>
                  <Probe />
                  <DesignWorkspacePage projectId={PROJECT_ID} projectService={projectService} />
                </ProjectAssistantProvider>
              </ToastProvider>
            ),
          }),
          history: createMemoryHistory({ initialEntries: ['/'] }),
        })
        await act(async () => {
          root.render(
            <ThemeProvider>
              <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
              </QueryClientProvider>
            </ThemeProvider>,
          )
          await vi.advanceTimersByTimeAsync(500)
        })
      }

      it('gives the assistant the selected frame and follows it into the saved design', async () => {
        await openWorkspace(draft('ready', 'generating', 'queued'))
        await click('Select frame Home')
        expect(button('Remove Home context')).not.toBeNull()

        // Another frame that becomes ready or fails does not change the selection.
        serverReports('running', draft('ready', 'ready', 'failed'))
        await settle(3_000)
        expect(iframe('Catalog')).not.toBeNull()
        expect(selected).toMatchObject({ target: 'design', context: { screenId: 'screen_home' } })

        saveDesignDraftContent(PROJECT_ID, [{ id: 'screen_home', html: html('Edited') }])
        serverReports('succeeded', draft('ready', 'ready', 'ready'))
        await settle(5_000)
        expect(design()?.status).toBe('completed')
        const artifact = (await act(() => saved())).designGenerationResult
        expect(selected).toEqual({
          target: 'design',
          context: {
            projectId: PROJECT_ID,
            artifactId: 'design_accepted',
            versionId: artifact?.versionId,
            sourceRevision: artifact?.versionId,
            screenId: 'screen_home',
            screenName: 'Home',
            scope: 'frame',
          },
        })
        expect(button('Select frame Home')?.getAttribute('aria-pressed')).toBe('true')
        expect(button('Remove Home context')).not.toBeNull()
      })

      it('offers no context for a frame without content', async () => {
        await openWorkspace(draft('ready', 'generating', 'queued'))
        await click('Select frame Home')
        await click('Select frame Catalog')
        expect(selected).toBeNull()
      })

      it('undoes an edit made during generation after the design was saved', async () => {
        await openWorkspace(draft('ready', 'generating', 'queued'))
        act(() => container.querySelector<HTMLElement>('[data-testid="design-edit-tool"]')?.click())
        await settle()
        await homeReports({ event: 'text-commit', target: HEADING, text: 'Edited early' })
        serverReports('succeeded', draft('ready', 'ready', 'ready'))
        await settle(5_000)
        expect(design()?.status).toBe('completed')
        expect(storedHtml(await act(() => saved()), 'screen_home')).toContain('Edited early')

        await click('Undo')
        await settle(2_000)
        const undone = storedHtml(await act(() => saved()), 'screen_home')
        expect(undone).toContain('<h1>Home</h1>')
        expect(undone).not.toContain('Edited early')
        await click('Redo')
        await settle(2_000)
        expect(storedHtml(await act(() => saved()), 'screen_home')).toContain('Edited early')
      })
    })
  })
})

describe('applying an assistant design proposal', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    clearMockProjectLibrary()
  })

  afterEach(() => {
    resetAllGenerationState()
    vi.restoreAllMocks()
  })

  it('sends a request the server accepts, however long the reply was', async () => {
    const base = createProject()
    const project: ProjectRecord = {
      ...base,
      designWriteRevision: 1,
      projectAssistantState: migrateProjectAssistantConversations(
        PROJECT_ID,
        { prd: [], ac: [], tasks: [], activeConversationIds: {} },
        'design',
      ),
      designGenerationResult: {
        ...buildDraftDesignArtifact(base, draft('ready', 'ready', 'ready')),
        id: 'design_accepted',
        versionId: 'designver_1',
        proposals: [
          {
            id: 'proposal_long_reply',
            projectId: PROJECT_ID,
            target: 'design',
            baseVersionId: 'designver_1',
            screenId: 'screen_home',
            scope: 'frame',
            instruction: 'Show the remaining budget.',
            assistantSummary: 'I added a budget line under the amount field. '.repeat(20),
            proposedScreens: [{ id: 'screen_home', html: html('Budget line') }],
            status: 'ready',
            createdAt: NOW,
          },
        ],
      },
    }
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [project] })
    open(project)
    useSessionStore.getState().signInForTests(
      {
        id: OWNER_ID,
        displayName: 'Draft Owner',
        email: 'draft-owner@example.com',
        provider: 'google',
      },
      { onboardingStatus: 'completed' },
    )
    const apply = vi.spyOn(projectService, 'applyDesignProposal')
    let assistant: ReturnType<typeof useProjectAssistant> | undefined
    function Probe() {
      assistant = useProjectAssistant()
      return null
    }
    const root = createRoot(document.createElement('div'))
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ProjectAssistantProvider projectId={PROJECT_ID} projectService={projectService}>
            <Probe />
          </ProjectAssistantProvider>
        </QueryClientProvider>,
      )
    })

    await act(async () => {
      await assistant?.applyProposal('proposal_long_reply')
    })

    const [request] = apply.mock.calls[0] ?? []
    if (!request) throw new Error('Expected the proposal to be sent.')
    const { ownerId: _ownerId, ...payload } = request
    expect(ApplyDesignProposalInputSchema.safeParse(payload).error?.issues).toBeUndefined()
    const stored = await projectService.getProject({ ownerId: OWNER_ID, projectId: PROJECT_ID })
    expect(storedHtml(stored!, 'screen_home')).toContain('Budget line')
    act(() => root.unmount())
  })
})
