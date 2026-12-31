// @vitest-environment jsdom
import { JSDOM } from 'jsdom'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DesignCanvas,
  type DesignContentCommitInput,
  type DesignContentCommitResult,
} from '@/features/design/components/design-canvas'
import {
  deleteDesignElement,
  findElementByText,
  firstHeadingTarget,
  patchDesignElementText,
  inspectDesignHtml,
} from '@/features/design/domain/content-editing'
import {
  createDesignEditSessionId,
  isTrustedDesignEditMessage,
  parseDesignEditMessage,
  prepareDesignEditingHtml,
  DESIGN_EDIT_MESSAGE_TYPE,
} from '@/features/design/domain/editing-bridge'
import {
  applyDesignContentPatch,
  applyDesignProposalToArtifact,
  archiveDesignHistoryEntry,
} from '@/features/design/domain/content-revision'
import { mockDesignAssistantService } from '@/services/mock/design-assistant'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import { useSessionStore } from '@/stores/session'
import type { DesignScreen, DesignProposal, ProjectDesignArtifact } from '@/schemas/design'
import type { DesignEditElementInfo } from '@/features/design/domain/editing-bridge'
import type { DesignElementTarget } from '@/features/design/domain/content-editing'
import type { ProjectRecord } from '@/schemas/project'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const NOW = '2026-12-17T10:00:00.000Z'
const PROJECT_ID = 'proj_catalog'
const ARTIFACT_ID = 'design_catalog'
const VERSION_ID = 'designver_proj_catalog_1'
const CATALOG_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Catalog</title>
<style>body{margin:0;font-family:Arial,sans-serif} .card{border:1px solid #ddd;padding:12px}</style>
</head>
<body>
<main>
  <header><h1>Featured Products</h1><p>Browse the latest items.</p></header>
  <div class="grid">
    <article class="card">
      <h2 data-design-id="product-title">Product title</h2>
      <img src="data:image/png;base64,AAAA" alt="Product image">
      <button><svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 2h20"/></svg>Add to cart</button>
    </article>
    <article class="card">
      <h2>Second product</h2>
      <button>Add to cart</button>
    </article>
  </div>
</main>
</body>
</html>`

function makeArtifact(overrides: Partial<ProjectDesignArtifact> = {}): ProjectDesignArtifact {
  return {
    id: ARTIFACT_ID,
    projectId: PROJECT_ID,
    versionId: VERSION_ID,
    sourceReferences: {
      specificationVersionId: 'prd_rev_1',
      acceptanceCriteriaVersionId: 'ac_rev_1',
      designDirectionId: 'direction_test',
    },
    designDirection: {
      id: 'direction_test',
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
        html: CATALOG_HTML.replace('Featured Products', 'Your Cart'),
        position: { x: 1700, y: 96 },
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

function headingElementInfo() {
  const target = firstHeadingTarget(CATALOG_HTML)
  if (!target) throw new Error('Expected heading target')
  return {
    elementId: target.elementId ?? null,
    path: [...(target.path ?? [])],
    tag: target.tag ?? 'h1',
    signature: target.signature ?? '',
    label: 'Featured Products',
    kind: 'heading' as const,
    textEditable: true,
    rect: { left: 24, top: 16, width: 220, height: 32 },
  }
}

describe('design content editing primitives', () => {
  it('patches only the target heading and escapes HTML-like user text', () => {
    const target = firstHeadingTarget(CATALOG_HTML)!
    const result = patchDesignElementText(CATALOG_HTML, target, '<script>alert(1)</script>', {
      assignId: 'de_heading_1',
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(result.html).not.toContain('<script>alert(1)</script>')
    expect(result.html).toContain('Browse the latest items.')
    expect(result.html).toContain('Second product')
    expect(result.html).toContain('data-design-id="de_heading_1"')
    expect(result.elementId).toBe('de_heading_1')
  })

  it('supports editing text next to an icon while preserving the icon subtree', () => {
    const match = findElementByText(CATALOG_HTML, 'Add to cart')
    expect(match).not.toBeNull()
    const result = patchDesignElementText(CATALOG_HTML, match!.target, 'Buy now')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.html).toContain('Buy now')
    expect(result.html).toContain('<svg width="12" height="12"')
    expect(result.html).toContain('Second product')
  })

  it('rejects mixed-content text edits and deletes only the intended element', () => {
    const mixed = '<html><body><p>Hello <strong>world</strong></p></body></html>'
    const mixedTarget = findElementByText(mixed, 'Hello world')!.target
    const mixedResult = patchDesignElementText(mixed, mixedTarget, 'Changed')
    expect(mixedResult.ok).toBe(false)

    const productTarget = findElementByText(CATALOG_HTML, 'Product title')!.target
    const deleted = deleteDesignElement(CATALOG_HTML, productTarget)
    expect(deleted.ok).toBe(true)
    if (!deleted.ok) return
    expect(deleted.html).not.toContain('Product title')
    expect(deleted.html).toContain('Second product')
    expect(deleted.html).toContain('Browse the latest items.')
    expect(deleted.html).toContain('<img src="data:image/png;base64,AAAA"')
  })

  it('rejects root document deletion and stale element signatures', () => {
    const text = inspectDesignHtml(CATALOG_HTML).text
    const rootResult = deleteDesignElement(CATALOG_HTML, {
      elementId: null,
      path: [0, 1],
      tag: 'body',
      signature: `body|${text}|`,
    })
    expect(rootResult.ok).toBe(false)

    const target = firstHeadingTarget(CATALOG_HTML)!
    const updated = patchDesignElementText(CATALOG_HTML, target, 'New title', {
      assignId: 'de_heading',
    })
    expect(updated.ok).toBe(true)
    if (!updated.ok) return
    // Locating by the same id after the text changed must reject the stale
    // signature rather than guessing another element with similar text.
    const stale = patchDesignElementText(updated.html, target, 'Overwrite')
    expect(stale.ok).toBe(false)
  })
})

describe('design editing bridge HTML and message validation', () => {
  it('strips active content, blocks navigation, injects CSP and a valid bridge script', () => {
    const hostile = `<!DOCTYPE html><html><head><meta http-equiv="refresh" content="0;url=https://evil.test"><meta http-equiv="Content-Security-Policy" content="script-src *"></head><body>
      <a id="link" href="https://evil.test/phish">External</a>
      <img id="remote" src="https://evil.test/track.png">
      <form action="https://evil.test/post"><button type="submit">Send</button></form>
      <script>window.__pwned = true</script>
      <div onclick="window.__pwned = true" data-design-id="keep-me">Hello</div>
    </body></html>`
    const prepared = prepareDesignEditingHtml({
      html: hostile,
      sessionId: 'design-edit-test',
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
    })
    expect(prepared).not.toContain('window.__pwned')
    expect(prepared).not.toContain('https://evil.test/phish')
    expect(prepared).not.toContain('https://evil.test/track.png')
    expect(prepared).not.toContain('https://evil.test/post')
    expect(prepared).not.toContain('onclick=')
    expect(prepared).not.toContain('window.__pwned')
    expect(prepared).toContain('Content-Security-Policy')
    expect(prepared).toContain("script-src 'nonce-")
    expect(prepared).toContain('specenter:design-edit')
    expect(prepared).toContain('data-design-id="keep-me"')
    expect(hostile).toContain('window.__pwned = true')

    const parsed = new DOMParser().parseFromString(prepared, 'text/html')
    expect(parsed.querySelectorAll('[data-specenter-selected]')).toHaveLength(0)
    expect(parsed.querySelectorAll('[data-specenter-hover]')).toHaveLength(0)
    const scripts = parsed.querySelectorAll('script')
    expect(scripts).toHaveLength(1)
    expect(scripts[0]?.hasAttribute('data-specenter-bridge')).toBe(true)
    const nonce = scripts[0]?.getAttribute('nonce') ?? ''
    expect(nonce.length).toBeGreaterThan(0)
    expect(prepared).toContain(`nonce-${nonce}`)
    // The generated bridge script must be syntactically valid JavaScript.
    expect(() => new Function(scripts[0]?.textContent ?? '')).not.toThrow()
    expect(scripts[0]?.textContent).toContain('parent.postMessage')
  })

  it('validates message shape, frame source, session, project, artifact and revision', () => {
    const message = {
      type: DESIGN_EDIT_MESSAGE_TYPE,
      sessionId: 'session-a',
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      event: 'clear',
    } as const
    expect(parseDesignEditMessage(message)).not.toBeNull()
    expect(parseDesignEditMessage({ ...message, event: 'forged' })).toBeNull()
    expect(
      parseDesignEditMessage({ ...message, event: 'select', element: { bogus: true } }),
    ).toBeNull()

    const base = {
      message: parseDesignEditMessage(message)!,
      sessionId: 'session-a',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      screenId: 'screen_catalog',
      sourceMatchesFrame: true,
    }
    expect(isTrustedDesignEditMessage(base)).toBe(true)
    expect(isTrustedDesignEditMessage({ ...base, sourceMatchesFrame: false })).toBe(false)
    expect(isTrustedDesignEditMessage({ ...base, sessionId: 'stale-session' })).toBe(false)
    expect(isTrustedDesignEditMessage({ ...base, projectId: 'other-project' })).toBe(false)
    expect(isTrustedDesignEditMessage({ ...base, versionId: 'old-version' })).toBe(false)
    expect(isTrustedDesignEditMessage({ ...base, screenId: 'screen_cart' })).toBe(false)
  })
})

describe('design editing bridge document behavior', () => {
  it('reports the same target identity as the server patcher, commits text on Enter, and cancels on Escape', async () => {
    const sessionId = 'design-edit-bridge-test'
    const prepared = prepareDesignEditingHtml({
      html: CATALOG_HTML,
      sessionId,
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
    })
    const dom = new JSDOM(prepared, {
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      url: 'http://localhost/',
    })
    const messages: Array<Record<string, unknown>> = []
    dom.window.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as Record<string, unknown>
      if (data && data.type === DESIGN_EDIT_MESSAGE_TYPE) messages.push(data)
    })
    const wait = () =>
      new Promise<void>((resolve) => {
        dom.window.setTimeout(resolve, 10)
      })
    const heading = dom.window.document.querySelector('h1')!
    heading.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }))
    await wait()
    const selectMessage = messages.find((message) => message.event === 'select')
    expect(selectMessage).toBeDefined()
    expect(selectMessage?.sessionId).toBe(sessionId)
    expect(selectMessage?.screenId).toBe('screen_catalog')
    const selected = selectMessage?.element as ReturnType<typeof headingElementInfo>
    const serverTarget = firstHeadingTarget(CATALOG_HTML)!
    expect(selected.path).toEqual([...(serverTarget.path ?? [])])
    expect(selected.tag).toBe('h1')
    expect(selected.signature).toBe(serverTarget.signature)
    expect(selected.textEditable).toBe(true)

    const sendCommand = (command: string) => {
      dom.window.dispatchEvent(
        new dom.window.MessageEvent('message', {
          data: {
            type: 'specenter:design-edit-command',
            sessionId,
            screenId: 'screen_catalog',
            command,
          },
          source: dom.window,
        }),
      )
    }
    sendCommand('begin-text')
    await wait()
    expect(heading.getAttribute('contenteditable')).toBe('true')
    heading.textContent = 'Fresh arrivals'
    heading.dispatchEvent(
      new dom.window.KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    )
    await wait()
    const commitMessage = messages.find((message) => message.event === 'text-commit')
    expect(commitMessage).toBeDefined()
    expect(commitMessage?.text).toBe('Fresh arrivals')
    const committed = patchDesignElementText(
      CATALOG_HTML,
      commitMessage?.target as DesignElementTarget,
      String(commitMessage?.text ?? ''),
    )
    expect(committed.ok).toBe(true)
    if (!committed.ok) return
    expect(committed.html).toContain('Fresh arrivals')
    expect(committed.html).toContain('Browse the latest items.')
    dom.window.close()

    // In the real canvas the committed revision reloads the frame; verify
    // Escape cancels and restores the previous text in a fresh document.
    const refreshedDom = new JSDOM(
      prepareDesignEditingHtml({
        html: committed.html,
        sessionId,
        screenId: 'screen_catalog',
        projectId: PROJECT_ID,
        artifactId: ARTIFACT_ID,
        versionId: 'designver_proj_catalog_2',
      }),
      { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' },
    )
    const refreshedMessages: Array<Record<string, unknown>> = []
    refreshedDom.window.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as Record<string, unknown>
      if (data && data.type === DESIGN_EDIT_MESSAGE_TYPE) refreshedMessages.push(data)
    })
    const waitRefreshed = () =>
      new Promise<void>((resolve) => {
        refreshedDom.window.setTimeout(resolve, 10)
      })
    const refreshedHeading = refreshedDom.window.document.querySelector('h1')!
    refreshedHeading.dispatchEvent(
      new refreshedDom.window.MouseEvent('click', { bubbles: true, cancelable: true }),
    )
    await waitRefreshed()
    refreshedDom.window.dispatchEvent(
      new refreshedDom.window.MessageEvent('message', {
        data: {
          type: 'specenter:design-edit-command',
          sessionId,
          screenId: 'screen_catalog',
          command: 'begin-text',
        },
        source: refreshedDom.window,
      }),
    )
    await waitRefreshed()
    expect(refreshedHeading.getAttribute('contenteditable')).toBe('true')
    refreshedHeading.textContent = 'Should not persist'
    refreshedHeading.dispatchEvent(
      new refreshedDom.window.KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    )
    await waitRefreshed()
    expect(refreshedHeading.textContent).toBe('Fresh arrivals')
    expect(refreshedHeading.hasAttribute('contenteditable')).toBe(false)
    expect(refreshedMessages.some((message) => message.event === 'text-cancel')).toBe(true)
    refreshedDom.window.close()
  })

  it('rejects text editing for mixed content and supports deleting selected elements', async () => {
    const mixedHtml =
      '<!DOCTYPE html><html><head><title>Mixed</title></head><body><main><p>Hello <strong>world</strong></p><img alt="Photo" src="data:image/png;base64,AAAA"></main></body></html>'
    const prepared = prepareDesignEditingHtml({
      html: mixedHtml,
      sessionId: 'design-edit-mixed',
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
    })
    const dom = new JSDOM(prepared, {
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      url: 'http://localhost/',
    })
    const messages: Array<Record<string, unknown>> = []
    dom.window.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as Record<string, unknown>
      if (data && data.type === DESIGN_EDIT_MESSAGE_TYPE) messages.push(data)
    })
    const wait = () =>
      new Promise<void>((resolve) => {
        dom.window.setTimeout(resolve, 10)
      })
    const paragraph = dom.window.document.querySelector('p')!
    paragraph.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }))
    await wait()
    const selectMessage = messages.find((message) => message.event === 'select')
    const element = selectMessage?.element as ReturnType<typeof headingElementInfo>
    expect(element.textEditable).toBe(false)
    dom.window.dispatchEvent(
      new dom.window.MessageEvent('message', {
        data: {
          type: 'specenter:design-edit-command',
          sessionId: 'design-edit-mixed',
          screenId: 'screen_catalog',
          command: 'begin-text',
        },
        source: dom.window,
      }),
    )
    await wait()
    expect(paragraph.getAttribute('contenteditable')).toBeNull()

    // Delete via the server patcher using the bridge-reported identity.
    const deleted = deleteDesignElement(mixedHtml, {
      elementId: element.elementId,
      path: element.path,
      tag: element.tag,
      signature: element.signature,
    })
    expect(deleted.ok).toBe(true)
    if (deleted.ok) expect(deleted.html).not.toContain('Hello')
    dom.window.close()
  })
})

describe('design revision model and Design assistant service', () => {
  it('archives history and advances version on content changes but not layout', () => {
    const artifact = makeArtifact()
    const before = archiveDesignHistoryEntry(artifact, NOW)
    expect(before.title).toBe('Initial version')
    expect(before.versionId).toBe(VERSION_ID)
    const updated = applyDesignContentPatch(
      artifact,
      {
        screens: [
          {
            id: 'screen_catalog',
            html: CATALOG_HTML.replace('Browse the latest items.', 'Updated copy.'),
          },
        ],
        title: 'Edit copy',
        source: 'manual',
      },
      NOW,
    )
    expect(updated.versionId).toBe('designver_proj_catalog_2')
    expect(updated.history).toHaveLength(1)
    expect(updated.history?.[0]?.screens[0]?.html).toBe(CATALOG_HTML)
    expect(updated.screens[0]?.html).toContain('Updated copy.')
    expect(updated.screens[1]?.html).toBe(CATALOG_HTML.replace('Featured Products', 'Your Cart'))
  })

  it('applies valid AI proposals to the intended screen and rejects stale proposals', async () => {
    const artifact = makeArtifact()
    const target = headingElementInfo()
    const response = await mockDesignAssistantService.sendInstruction({
      projectId: PROJECT_ID,
      projectName: 'Catalog project',
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      screenId: 'screen_catalog',
      screenName: 'Catalog',
      scope: 'element',
      elementId: target.elementId,
      elementLabel: target.label,
      elementPath: target.path,
      elementTag: target.tag,
      elementSignature: target.signature,
      screens: artifact.screens,
      instruction: 'Change the heading to "New arrivals"',
      designDirection: artifact.designDirection,
      sourceDocument: null,
      criteria: [],
      delayMs: 0,
    })
    expect(response.kind).toBe('proposal')
    const proposal = response.proposal as DesignProposal
    expect(proposal.screenId).toBe('screen_catalog')
    expect(proposal.proposedScreens).toHaveLength(1)
    expect(proposal.proposedScreens[0]?.html).toContain('New arrivals')
    expect(proposal.proposedScreens[0]?.html).not.toContain('Featured Products')

    const applied = applyDesignProposalToArtifact(artifact, proposal, NOW)
    expect(applied.kind).toBe('applied')
    expect(applied.artifact.versionId).toBe('designver_proj_catalog_2')
    expect(applied.artifact.screens[0]?.html).toContain('New arrivals')
    expect(applied.artifact.screens[1]?.html).toContain('Your Cart')

    const newerArtifact = {
      ...artifact,
      versionId: 'designver_proj_catalog_5',
      proposals: [proposal],
    }
    const stale = applyDesignProposalToArtifact(newerArtifact, proposal, NOW)
    expect(stale.kind).toBe('outdated')
    expect(stale.artifact.screens[0]?.html).toBe(CATALOG_HTML)
    expect(stale.artifact.proposals?.find((item) => item.id === proposal.id)?.status).toBe(
      'outdated',
    )

    const unsupported = await mockDesignAssistantService.sendInstruction({
      projectId: PROJECT_ID,
      projectName: 'Catalog project',
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      screenId: 'screen_catalog',
      screenName: 'Catalog',
      scope: 'frame',
      screens: artifact.screens,
      instruction: 'Redesign the whole layout with a new visual style',
      designDirection: artifact.designDirection,
      sourceDocument: null,
      criteria: [],
      delayMs: 0,
    })
    expect(unsupported.kind).toBe('informational')
    expect(unsupported.proposal).toBeNull()
    expect(unsupported.limited).toBe(true)
  })

  it('persists content revisions and previews without mutating screens in mock service', async () => {
    clearMockProjectLibrary()
    const ownerId = 'owner_design_edit'
    const [fixture] = createSourceProjectFixtures(ownerId)
    const project: ProjectRecord = {
      ...fixture!,
      id: PROJECT_ID,
      designGenerationResult: makeArtifact(),
    }
    seedMockProjectLibrary({ ownerId, projects: [project] })
    useSessionStore.getState().signInForTests(
      {
        id: ownerId,
        displayName: 'Editor',
        email: 'editor@example.com',
        provider: 'google',
      },
      { onboardingStatus: 'completed' },
    )
    const service = createMockProjectService()
    const layoutUpdated = await service.updateDesignLayout({
      ownerId,
      projectId: PROJECT_ID,
      screens: [{ id: 'screen_catalog', position: { x: 300, y: 120 } }],
    })
    expect(layoutUpdated.designGenerationResult?.versionId).toBe(VERSION_ID)
    expect(layoutUpdated.designGenerationResult?.history).toBeUndefined()

    const updated = await service.updateDesignContent({
      ownerId,
      projectId: PROJECT_ID,
      baseVersionId: VERSION_ID,
      screens: [
        {
          id: 'screen_catalog',
          html: CATALOG_HTML.replace('Browse the latest items.', 'Saved copy.'),
        },
      ],
      title: 'Edit copy',
      source: 'manual',
    })
    expect(updated.designGenerationResult?.versionId).toBe('designver_proj_catalog_2')
    expect(updated.designGenerationResult?.history).toHaveLength(1)
    expect(updated.designGenerationResult?.screens[0]?.html).toContain('Saved copy.')
    expect(updated.designGenerationResult?.screens[0]?.position).toEqual({ x: 300, y: 120 })

    await expect(
      service.updateDesignContent({
        ownerId,
        projectId: PROJECT_ID,
        baseVersionId: VERSION_ID,
        screens: [{ id: 'screen_catalog', html: CATALOG_HTML }],
        title: 'Stale edit',
        source: 'manual',
      }),
    ).rejects.toThrow(/newer changes/i)
    clearMockProjectLibrary()
  })
})

describe('DesignCanvas direct editing UI', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() {
        return 1200
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return 800
      },
    })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    document.body.innerHTML = ''
    Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
    Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight')
    vi.restoreAllMocks()
  })

  interface RenderOptions {
    artifact?: ProjectDesignArtifact
    readOnly?: boolean
    onCommitContent?: (input: DesignContentCommitInput) => Promise<DesignContentCommitResult>
    onAttachFrameContext?: (screen: DesignScreen) => void
    onAttachElementContext?: (screen: DesignScreen, element: DesignEditElementInfo) => void
    onElementDeleted?: (screen: DesignScreen, target: DesignElementTarget) => void
  }

  function render(options: RenderOptions = {}) {
    const canvasArtifact = options.artifact ?? makeArtifact()
    const onPersistLayout = vi.fn()
    act(() => {
      root.render(
        <DesignCanvas
          artifact={canvasArtifact}
          onPersistLayout={onPersistLayout}
          readOnly={options.readOnly}
          onCommitContent={options.onCommitContent}
          onAttachFrameContext={options.onAttachFrameContext}
          onAttachElementContext={options.onAttachElementContext}
          onElementDeleted={options.onElementDeleted}
        />,
      )
    })
    return { artifact: canvasArtifact, onPersistLayout }
  }

  function editIframe(screenId = 'screen_catalog') {
    return container.querySelector<HTMLIFrameElement>(`[data-frame-id="${screenId}"] iframe`)!
  }

  function sessionFromIframe(iframe: HTMLIFrameElement): string {
    return /"sessionId":"([^"]+)"/.exec(iframe.srcdoc)?.[1] ?? ''
  }

  function dispatchMessage(
    iframe: HTMLIFrameElement,
    data: Record<string, unknown>,
    source: MessageEventSource | null = iframe.contentWindow,
  ) {
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data,
          source: source as MessageEventSource | null,
        }),
      )
    })
  }

  function selectHeading(screenId = 'screen_catalog', element = headingElementInfo()) {
    const iframe = editIframe(screenId)
    dispatchMessage(iframe, {
      type: DESIGN_EDIT_MESSAGE_TYPE,
      sessionId: sessionFromIframe(iframe),
      screenId,
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      event: 'select',
      element,
    })
  }

  function click(element: Element | null) {
    expect(element).not.toBeNull()
    act(() => {
      element!.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))
    })
  }

  it('shows the Edit tool only on Design and enables sandboxed bridge frames in Edit mode', () => {
    render()
    const editTool = container.querySelector<HTMLButtonElement>('[data-testid="design-edit-tool"]')
    expect(editTool).not.toBeNull()
    const iframe = editIframe()
    expect(iframe.getAttribute('sandbox')).toBe('')

    click(editTool)
    const selectTool = container.querySelector<HTMLButtonElement>('[aria-label="Select tool"]')
    expect(selectTool?.getAttribute('aria-pressed')).toBe('false')
    expect(editTool?.getAttribute('aria-pressed')).toBe('true')
    const editingIframe = editIframe()
    expect(editingIframe.getAttribute('sandbox')).toBe('allow-scripts')
    expect(editingIframe.getAttribute('data-editing')).toBe('true')
    expect(editingIframe.srcdoc).toContain('Content-Security-Policy')
    expect(editingIframe.srcdoc).toContain('specenter:design-edit')
    const editingDocument = new DOMParser().parseFromString(editingIframe.srcdoc, 'text/html')
    expect(editingDocument.querySelectorAll('[data-specenter-selected]')).toHaveLength(0)
    expect(
      container.querySelector('[data-testid="design-canvas"]')?.getAttribute('data-tool-mode'),
    ).toBe('edit')

    const handButton = container.querySelector<HTMLButtonElement>('[aria-label="Hand tool"]')
    click(handButton)
    expect(editIframe().getAttribute('sandbox')).toBe('')

    click(editTool)
    click(selectTool)
    expect(selectTool?.getAttribute('aria-pressed')).toBe('true')
    expect(editTool?.getAttribute('aria-pressed')).toBe('false')
    expect(editIframe().getAttribute('sandbox')).toBe('')
  })

  it('clicking a frame title selects the frame and attaches compact frame context', () => {
    const onAttachFrameContext = vi.fn()
    const onCommitContent = vi.fn(async () => ({ ok: true as const, versionId: 'v2' }))
    render({ onAttachFrameContext, onCommitContent })
    const title = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Select frame Catalog"]',
    )
    click(title)
    expect(title?.getAttribute('aria-pressed')).toBe('true')
    expect(onAttachFrameContext).toHaveBeenCalledTimes(1)
    expect(onAttachFrameContext.mock.calls[0]?.[0]).toMatchObject({
      id: 'screen_catalog',
      name: 'Catalog',
    })
    expect(onCommitContent).not.toHaveBeenCalled()
  })

  it('selects real elements in Edit mode, tracks zoom, and exposes contextual actions without AI requests', () => {
    const onAttachElementContext = vi.fn()
    const onCommitContent = vi.fn(async () => ({ ok: true as const, versionId: 'v2' }))
    render({ onAttachElementContext, onCommitContent })
    click(container.querySelector('button[aria-label="Select frame Catalog"]'))
    const frameSurface = container.querySelector<HTMLElement>(
      '[data-frame-id="screen_catalog"] > div',
    )!
    expect(frameSurface.className).toContain('outline-accent')
    expect(container.querySelector('[data-testid="frame-toolbar"]')).not.toBeNull()
    click(container.querySelector('[data-testid="design-edit-tool"]'))
    selectHeading()
    // Selecting an element leaves only that element outlined and hides the
    // frame-level selection outline/toolbar.
    const editingFrameSurface = container.querySelector<HTMLElement>(
      '[data-frame-id="screen_catalog"] > div',
    )!
    expect(editingFrameSurface.className).not.toContain('outline-accent')
    expect(container.querySelector('[data-testid="frame-toolbar"]')).toBeNull()

    const menu = container.querySelector('[data-testid="design-element-menu"]')
    expect(menu).not.toBeNull()
    expect(menu?.textContent).toContain('Edit with AI')
    expect(menu?.textContent).toContain('Edit text')
    expect(menu?.textContent).toContain('Delete')
    expect(menu?.getAttribute('aria-label')).toContain('Featured Products')
    const outline = container.querySelector<HTMLElement>('[data-testid="design-element-outline"]')
    expect(outline).not.toBeNull()
    const widthBefore = Number.parseFloat(outline!.style.width)

    click(container.querySelector('[aria-label="Zoom in"]'))
    const outlineAfter = container.querySelector<HTMLElement>(
      '[data-testid="design-element-outline"]',
    )
    expect(Number.parseFloat(outlineAfter!.style.width)).toBeGreaterThan(widthBefore)

    click(
      Array.from(container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')).find(
        (button) => button.textContent?.trim() === 'Edit with AI',
      ) ?? null,
    )
    expect(onAttachElementContext).toHaveBeenCalledTimes(1)
    expect(onAttachElementContext.mock.calls[0]?.[1]).toMatchObject({
      elementId: null,
      tag: 'h1',
      label: 'Featured Products',
      kind: 'heading',
    })
    expect(onCommitContent).not.toHaveBeenCalled()
  })

  it('keeps the element menu inside the canvas when the selection is near the right and bottom edges', () => {
    const onCommitContent = vi.fn(async () => ({ ok: true as const, versionId: 'v2' }))
    render({ onCommitContent })
    click(container.querySelector('[data-testid="design-edit-tool"]'))
    selectHeading('screen_catalog', {
      ...headingElementInfo(),
      rect: { left: 1400, top: 1000, width: 200, height: 40 },
    })
    const menu = container.querySelector<HTMLElement>('[data-testid="design-element-menu"]')!
    const left = Number.parseFloat(menu.style.left)
    const top = Number.parseFloat(menu.style.top)
    expect(left).toBeGreaterThanOrEqual(8)
    expect(left + 280).toBeLessThanOrEqual(1200 - 8)
    expect(top).toBeGreaterThanOrEqual(8)
    expect(top + 42).toBeLessThanOrEqual(800 - 8)
  })

  it('moves keyboard focus into the frame when text editing starts from the menu', () => {
    const onCommitContent = vi.fn(async () => ({ ok: true as const, versionId: 'v2' }))
    render({ onCommitContent })
    click(container.querySelector('[data-testid="design-edit-tool"]'))
    selectHeading()
    const editText = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    ).find((button) => button.textContent?.trim() === 'Edit text')!
    editText.focus()

    click(editText)

    // The frame cannot take focus by itself, so typing would reach the app instead.
    expect(document.activeElement).toBe(editIframe())
  })

  it('omits Edit text for image-only elements and distinguishes identical labels by identity', () => {
    const onCommitContent = vi.fn(async () => ({ ok: true as const, versionId: 'v2' }))
    render({ onCommitContent })
    click(container.querySelector('[data-testid="design-edit-tool"]'))
    const iframe = editIframe()
    // Position-based target for the image inside the first product card.
    const imageInfo = {
      elementId: null,
      path: [0, 1, 0, 1, 0, 1, 0],
      tag: 'img',
      signature: 'img||Product image',
      label: 'Product image',
      kind: 'image' as const,
      textEditable: false,
      rect: { left: 24, top: 64, width: 120, height: 80 },
    }
    dispatchMessage(iframe, {
      type: DESIGN_EDIT_MESSAGE_TYPE,
      sessionId: sessionFromIframe(iframe),
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      event: 'select',
      element: imageInfo,
    })
    const menu = container.querySelector('[data-testid="design-element-menu"]')
    expect(menu?.textContent).not.toContain('Edit text')
    expect(menu?.textContent).toContain('Delete')

    const secondHeading = findElementByText(CATALOG_HTML, 'Second product')!
    const secondInfo = {
      ...headingElementInfo(),
      elementId: secondHeading.target.elementId ?? null,
      path: [...(secondHeading.target.path ?? [])],
      tag: secondHeading.target.tag ?? 'h2',
      signature: secondHeading.target.signature ?? '',
      label: 'Second product',
    }
    selectHeading('screen_catalog', secondInfo)
    const updatedMenu = container.querySelector('[data-testid="design-element-menu"]')
    expect(updatedMenu?.getAttribute('aria-label')).toContain('Second product')
    expect(updatedMenu?.getAttribute('data-selected-element-id')).toBe('')
  })

  it('deletes directly from canonical HTML and supports Undo/Redo without AI', async () => {
    let version = 1
    const commits: DesignContentCommitInput[] = []
    const onCommitContent = vi.fn(async (input: DesignContentCommitInput) => {
      commits.push(input)
      version += 1
      return { ok: true as const, versionId: `designver_proj_catalog_${version}` }
    })
    const onAttachElementContext = vi.fn()
    render({ onCommitContent, onAttachElementContext })
    click(container.querySelector('[data-testid="design-edit-tool"]'))
    selectHeading()
    click(
      Array.from(container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')).find(
        (button) => button.textContent?.trim() === 'Delete',
      ) ?? null,
    )
    await act(async () => {
      await Promise.resolve()
    })
    expect(onCommitContent).toHaveBeenCalledTimes(1)
    expect(commits[0]?.baseVersionId).toBe(VERSION_ID)
    expect(commits[0]?.screens[0]?.html).not.toContain('Featured Products')
    expect(commits[0]?.screens[0]?.html).toContain('Browse the latest items.')
    expect(onAttachElementContext).not.toHaveBeenCalled()
    expect(container.querySelector('[data-testid="design-element-menu"]')).toBeNull()

    const undoButton = container.querySelector<HTMLButtonElement>('button[aria-label="Undo"]')
    expect(undoButton?.disabled).toBe(false)
    click(undoButton)
    await act(async () => {
      await Promise.resolve()
    })
    expect(commits[1]?.screens[0]?.html).toContain('Featured Products')
    expect(commits[1]?.baseVersionId).toBe('designver_proj_catalog_2')

    const redoButton = container.querySelector<HTMLButtonElement>('button[aria-label="Redo"]')
    expect(redoButton?.disabled).toBe(false)
    click(redoButton)
    await act(async () => {
      await Promise.resolve()
    })
    expect(commits[2]?.screens[0]?.html).not.toContain('Featured Products')
    expect(commits[2]?.baseVersionId).toBe('designver_proj_catalog_3')
  })

  it('commits inline text edits with escaped text and never invokes AI', async () => {
    const onCommitContent = vi.fn<
      (input: DesignContentCommitInput) => Promise<DesignContentCommitResult>
    >(async () => ({
      ok: true as const,
      versionId: 'designver_proj_catalog_2',
    }))
    const onAttachElementContext = vi.fn()
    render({ onCommitContent, onAttachElementContext })
    click(container.querySelector('[data-testid="design-edit-tool"]'))
    selectHeading()
    const iframe = editIframe()
    const element = headingElementInfo()
    const target = {
      elementId: element.elementId,
      path: element.path,
      tag: element.tag,
      signature: element.signature,
    }
    dispatchMessage(iframe, {
      type: DESIGN_EDIT_MESSAGE_TYPE,
      sessionId: sessionFromIframe(iframe),
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      event: 'text-start',
      element: target,
      label: 'Featured Products',
    })
    dispatchMessage(iframe, {
      type: DESIGN_EDIT_MESSAGE_TYPE,
      sessionId: sessionFromIframe(iframe),
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      event: 'text-commit',
      target,
      label: 'Featured Products',
      text: '<script>alert(1)</script>',
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(onCommitContent).toHaveBeenCalledTimes(1)
    expect(onCommitContent.mock.calls[0]?.[0].screens[0]?.html).toContain(
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    )
    expect(onCommitContent.mock.calls[0]?.[0].screens[0]?.html).not.toContain(
      '<script>alert(1)</script>',
    )
    expect(onAttachElementContext).not.toHaveBeenCalled()
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('keeps a proposed text edit visible for retry/discard when saving fails', async () => {
    const onCommitContent = vi.fn<
      (input: DesignContentCommitInput) => Promise<DesignContentCommitResult>
    >(async () => ({
      ok: false as const,
      error: 'Save failed. Try again.',
    }))
    render({ onCommitContent })
    click(container.querySelector('[data-testid="design-edit-tool"]'))
    selectHeading()
    const iframe = editIframe()
    const postSpy = vi.spyOn(iframe.contentWindow!, 'postMessage')
    const element = headingElementInfo()
    const target = {
      elementId: element.elementId,
      path: element.path,
      tag: element.tag,
      signature: element.signature,
    }
    dispatchMessage(iframe, {
      type: DESIGN_EDIT_MESSAGE_TYPE,
      sessionId: sessionFromIframe(iframe),
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      event: 'text-commit',
      target,
      label: 'Featured Products',
      text: 'Safe title',
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(onCommitContent).toHaveBeenCalledTimes(1)
    const alert = container.querySelector('[role="alert"]')
    expect(alert?.textContent).toContain('Save failed. Try again.')
    expect(alert?.textContent).toContain('Retry')
    expect(alert?.textContent).toContain('Discard')
    expect(
      postSpy.mock.calls.some(([command]) => {
        const data = command as { command?: string }
        return data.command === 'text-commit-failed'
      }),
    ).toBe(true)
    click(
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
        (button) => button.textContent?.trim() === 'Discard',
      ) ?? null,
    )
    expect(
      postSpy.mock.calls.some(([command]) => {
        const data = command as { command?: string }
        return data.command === 'cancel-text'
      }),
    ).toBe(true)
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('ignores forged, stale, wrong-project, and wrong-source messages', () => {
    render()
    click(container.querySelector('[data-testid="design-edit-tool"]'))
    const iframe = editIframe()
    const session = sessionFromIframe(iframe)
    const element = headingElementInfo()
    const base = {
      type: DESIGN_EDIT_MESSAGE_TYPE,
      sessionId: session,
      screenId: 'screen_catalog',
      projectId: PROJECT_ID,
      artifactId: ARTIFACT_ID,
      versionId: VERSION_ID,
      event: 'select',
      element,
    }
    dispatchMessage(iframe, base, window)
    expect(container.querySelector('[data-testid="design-element-menu"]')).toBeNull()
    dispatchMessage(iframe, { ...base, sessionId: createDesignEditSessionId() })
    expect(container.querySelector('[data-testid="design-element-menu"]')).toBeNull()
    dispatchMessage(iframe, { ...base, versionId: 'designver_other_9' })
    expect(container.querySelector('[data-testid="design-element-menu"]')).toBeNull()
    dispatchMessage(iframe, { ...base, projectId: 'other_project' })
    expect(container.querySelector('[data-testid="design-element-menu"]')).toBeNull()
    dispatchMessage(iframe, { ...base, event: 'select', element: { ...element, elementId: 42 } })
    expect(container.querySelector('[data-testid="design-element-menu"]')).toBeNull()
    // The valid trusted message still works after forged messages.
    dispatchMessage(iframe, base)
    expect(container.querySelector('[data-testid="design-element-menu"]')).not.toBeNull()
  })

  it('keeps historical previews read-only and hides the Edit tool', () => {
    const onCommitContent = vi.fn(async () => ({ ok: true as const, versionId: 'v2' }))
    render({ readOnly: true, onCommitContent })
    expect(container.querySelector('[data-testid="design-edit-tool"]')).toBeNull()
    expect(editIframe().getAttribute('sandbox')).toBe('')
    expect(container.querySelector('[data-testid="design-element-menu"]')).toBeNull()
  })
})
