// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { ThemeProvider } from '@/lib/theme'
import { DesignWorkspacePage } from '@/features/design/design-workspace'
import { ProjectAssistantProvider } from '@/features/project-assistant/project-assistant-provider'
import { firstHeadingTarget } from '@/features/design/domain/content-editing'
import { DESIGN_EDIT_MESSAGE_TYPE } from '@/features/design/domain/editing-bridge'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { useMockSessionStore } from '@/stores/mock-session'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectDesignArtifact } from '@/schemas/design'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const USER = {
  id: 'owner_design_ws',
  displayName: 'Design Owner',
  email: 'design-owner@example.com',
  provider: 'google' as const,
}
const NOW = '2026-12-17T10:00:00.000Z'
const PROJECT_ID = 'proj_fintrack'
const CATALOG_HTML = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Catalog</title></head>
<body><main><h1>Featured Products</h1><p>Browse catalog items.</p><article class="card"><h2>Product title</h2><button>Add to cart</button></article></main></body>
</html>`
const CART_HTML = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Cart</title></head>
<body><main><h1>Your Cart</h1><p>Review selected items.</p></main></body>
</html>`

function baseArtifact(): ProjectDesignArtifact {
  return {
    id: 'design_ws_test',
    projectId: PROJECT_ID,
    versionId: 'designver_proj_fintrack_1',
    sourceReferences: {
      specificationVersionId: 'prd_r1',
      acceptanceCriteriaVersionId: 'ac_r1',
      designDirectionId: 'direction_ws',
    },
    designDirection: {
      id: 'direction_ws',
      source: 'deterministic-default',
      designSystemPreset: 'web-app-default',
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
        id: 'screen_catalog',
        name: 'Catalog',
        featureIds: [],
        acceptanceCriterionIds: [],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        html: CATALOG_HTML,
        position: { x: 96, y: 96 },
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'screen_cart',
        name: 'Cart',
        featureIds: [],
        acceptanceCriterionIds: [],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        html: CART_HTML,
        position: { x: 1700, y: 96 },
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    createdAt: NOW,
    updatedAt: NOW,
  }
}

function seededProject(artifact: ProjectDesignArtifact): ProjectRecord {
  const [fixture] = createSourceProjectFixtures(USER.id)
  return {
    ...fixture!,
    lifecycle: 'active',
    planningStage: 'workspace',
    designGenerationResult: artifact,
  }
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  clearMockProjectLibrary()
  useMockSessionStore.getState().signInMock(USER, { onboardingStatus: 'completed' })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get() {
      return 1280
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get() {
      return 800
    },
  })
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => undefined
  }
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  document.body.innerHTML = ''
  clearMockProjectLibrary()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight')
})

async function flushUi(turns = 4) {
  await act(async () => {
    for (let index = 0; index < turns; index += 1) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
    }
  })
}

function click(element: Element | null) {
  expect(element).not.toBeNull()
  act(() => {
    element!.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))
  })
}

async function renderWorkspace(artifact: ProjectDesignArtifact) {
  seedMockProjectLibrary({
    ownerId: USER.id,
    projects: [seededProject(artifact)],
  })
  const projectService = createMockProjectService()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const rootRoute = createRootRoute({
    component: () => (
      <ToastProvider>
        <Outlet />
      </ToastProvider>
    ),
  })
  const projectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/projects/$projectId',
    component: () => {
      const { projectId } = projectRoute.useParams()
      return (
        <ProjectAssistantProvider
          key={projectId}
          projectId={projectId}
          projectService={projectService}
        >
          <Outlet />
        </ProjectAssistantProvider>
      )
    },
  })
  const designRoute = createRoute({
    getParentRoute: () => projectRoute,
    path: 'design',
    component: () => {
      const { projectId } = designRoute.useParams()
      return <DesignWorkspacePage projectId={projectId} projectService={projectService} />
    },
  })
  const featuresRoute = createRoute({
    getParentRoute: () => projectRoute,
    path: 'features',
    component: () => <div>Features workspace</div>,
  })
  const acRoute = createRoute({
    getParentRoute: () => projectRoute,
    path: 'ac',
    component: () => <div>AC workspace</div>,
  })
  const tasksRoute = createRoute({
    getParentRoute: () => projectRoute,
    path: 'tasks',
    component: () => <div>Build workspace</div>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      projectRoute.addChildren([designRoute, featuresRoute, acRoute, tasksRoute]),
    ]),
    history: createMemoryHistory({ initialEntries: [`/projects/${PROJECT_ID}/design`] }),
  })
  await act(async () => {
    root.render(
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </ThemeProvider>,
    )
  })
  await flushUi(8)
  return { projectService }
}

function catalogIframe() {
  return container.querySelector<HTMLIFrameElement>('[data-frame-id="screen_catalog"] iframe')!
}

function sessionFromIframe(iframe: HTMLIFrameElement): string {
  return /"sessionId":"([^"]+)"/.exec(iframe.srcdoc)?.[1] ?? ''
}

function dispatchEditMessage(iframe: HTMLIFrameElement, data: Record<string, unknown>) {
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        source: iframe.contentWindow,
      }),
    )
  })
}

describe('Design workspace history and editing integration', () => {
  it('opens the Design History sidebar with an honest empty state when no revisions exist', async () => {
    await renderWorkspace(baseArtifact())
    const historyButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Version History"]',
    )
    click(historyButton)
    await flushUi()
    expect(container.textContent).toContain('Version history')
    expect(container.querySelector('[data-testid="version-history-empty-state"]')).not.toBeNull()
    expect(container.textContent).toContain('No revisions yet')
    expect(container.textContent).toContain(
      'Previous versions will appear here as you refine the design.',
    )
    // Clicking History again collapses the sidebar (WorkspaceLayout retains
    // the panel node hidden and inert to preserve local panel state).
    click(container.querySelector('button[aria-label="Version History"]'))
    await flushUi()
    expect(
      container
        .querySelector('aside[aria-label="Workspace secondary panel"]')
        ?.getAttribute('aria-hidden'),
    ).toBe('true')
  })

  it('attaches concise frame and element context chips and persists inline edits across Preview, Code and history', async () => {
    const { projectService } = await renderWorkspace(baseArtifact())
    await flushUi(4)

    // Clicking the Catalog frame title selects the frame and attaches a compact chip.
    const title = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Select frame Catalog"]',
    )
    click(title)
    await flushUi(2)
    expect(title?.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('button[aria-label="Remove Catalog context"]')).not.toBeNull()
    expect(container.textContent).not.toContain('Selected · Catalog')

    // Removing the chip detaches context without deleting frame content.
    click(container.querySelector('button[aria-label="Remove Catalog context"]'))
    await flushUi()
    expect(container.querySelector('button[aria-label="Remove Catalog context"]')).toBeNull()
    expect(container.querySelector('[data-testid="design-edit-tool"]')).not.toBeNull()

    // Enable Edit mode, select the heading element, and attach it for AI review.
    click(container.querySelector('[data-testid="design-edit-tool"]'))
    await flushUi()
    const editingIframe = catalogIframe()
    const heading = firstHeadingTarget(CATALOG_HTML)!
    const elementInfo = {
      elementId: heading.elementId ?? null,
      path: [...(heading.path ?? [])],
      tag: heading.tag ?? 'h1',
      signature: heading.signature ?? '',
      label: 'Featured Products',
      kind: 'heading' as const,
      textEditable: true,
      rect: { left: 20, top: 20, width: 240, height: 32 },
    }
    const baseMessage = {
      type: DESIGN_EDIT_MESSAGE_TYPE,
      sessionId: sessionFromIframe(editingIframe),
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: 'design_ws_test',
      versionId: 'designver_proj_fintrack_1',
    }
    dispatchEditMessage(editingIframe, {
      ...baseMessage,
      event: 'select',
      element: elementInfo,
    })
    await flushUi()
    const menu = container.querySelector('[data-testid="design-element-menu"]')
    expect(menu).not.toBeNull()
    click(
      Array.from(menu!.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')).find(
        (button) => button.textContent?.trim() === 'Edit with AI',
      ) ?? null,
    )
    await flushUi(2)
    expect(
      container.querySelector('button[aria-label="Remove Featured Products context"]'),
    ).not.toBeNull()
    const composerInput = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Ask anything about your project"]',
    )
    expect(composerInput).not.toBeNull()
    expect(document.activeElement).toBe(composerInput)

    // Commit an inline text edit through the bridge message; the workspace
    // persists it through the project service, advances the revision, and
    // keeps History honest.
    dispatchEditMessage(editingIframe, {
      ...baseMessage,
      event: 'text-commit',
      target: {
        elementId: elementInfo.elementId,
        path: elementInfo.path,
        tag: elementInfo.tag,
        signature: elementInfo.signature,
      },
      label: 'Featured Products',
      text: 'Fresh arrivals',
    })
    await flushUi(8)
    const saved = await projectService.getProject({ ownerId: USER.id, projectId: PROJECT_ID })
    expect(saved?.designGenerationResult?.versionId).toBe('designver_proj_fintrack_2')
    expect(saved?.designGenerationResult?.history).toHaveLength(1)
    expect(saved?.designGenerationResult?.screens[0]?.html).toContain('Fresh arrivals')
    expect(saved?.designGenerationResult?.screens[1]?.html).toBe(CART_HTML)

    // The updated canonical document appears in Code and has no bridge script.
    const codeButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="View HTML code for Catalog"]',
    )
    click(codeButton)
    await flushUi()
    const source = document.body.querySelector('[data-testid="frame-html-source"]')
    expect(source?.textContent).toContain('Fresh arrivals')
    expect(source?.textContent).not.toContain('specenter:design-edit')
    expect(source?.textContent).not.toContain('data-specenter-bridge')

    // History now lists the real initial version; preview is read-only and Restore
    // creates a new current version while preserving newer history.
    click(container.querySelector('button[aria-label="Version History"]'))
    await flushUi()
    const historyButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button'),
    ).filter((button) => button.textContent?.includes('Initial version'))
    expect(historyButtons.length).toBeGreaterThan(0)
    click(historyButtons[0]!)
    await flushUi()
    expect(container.querySelector('[data-testid="design-history-preview-banner"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="design-edit-tool"]')).toBeNull()
    const historicalIframe = catalogIframe()
    expect(historicalIframe.srcdoc).toContain('Featured Products')
    expect(historicalIframe.srcdoc).not.toContain('Fresh arrivals')
    expect(historicalIframe.getAttribute('sandbox')).toBe('')

    // Return to the current version.
    click(
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
        (button) => button.textContent?.trim() === 'Return to current',
      ) ?? null,
    )
    await flushUi()
    expect(container.querySelector('[data-testid="design-history-preview-banner"]')).toBeNull()
    expect(catalogIframe().srcdoc).toContain('Fresh arrivals')

    // Restore the initial version via the shared confirmation dialog.
    click(
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
        button.textContent?.includes('Initial version'),
      ) ?? null,
    )
    await flushUi()
    click(
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
        (button) => button.textContent?.trim() === 'Restore',
      ) ?? null,
    )
    await flushUi()
    const confirm = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ).find((button) => button.textContent?.trim() === 'Restore')
    click(confirm ?? null)
    await flushUi(8)
    const restored = await projectService.getProject({ ownerId: USER.id, projectId: PROJECT_ID })
    expect(restored?.designGenerationResult?.versionId).toBe('designver_proj_fintrack_3')
    expect(restored?.designGenerationResult?.screens[0]?.html).toContain('Featured Products')
    expect(restored?.designGenerationResult?.history?.length).toBeGreaterThanOrEqual(2)
    expect(container.querySelector('[data-testid="design-history-preview-banner"]')).toBeNull()
  })
})
