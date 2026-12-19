// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DesignCanvas,
  type DesignCanvasLayoutPatch,
} from '@/features/design/components/design-canvas'
import { resolveFrameDisplaySize } from '@/features/design/domain/frame-document'
import type { ProjectDesignArtifact } from '@/schemas/design'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const NOW = '2026-12-12T10:00:00.000Z'
const STORED_HTML =
  '<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Stored</title></head><body><main>Stored screen</main></body></html>'

function artifact(): ProjectDesignArtifact {
  return {
    id: 'design_test',
    projectId: 'proj_test',
    versionId: 'design_test_v1',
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
        id: 'screen_stored',
        name: 'Stored dashboard',
        featureIds: [],
        acceptanceCriterionIds: [],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        html: STORED_HTML,
        position: { x: 96, y: 96 },
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'screen_built',
        name: 'Add transaction',
        featureIds: [],
        acceptanceCriterionIds: [],
        screenType: 'application',
        viewport: { width: 390, height: 844 },
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    createdAt: NOW,
    updatedAt: NOW,
  }
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  // jsdom has no layout; give the canvas a real size so its initial fit
  // view exists and pointer gestures are handled.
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
})

function renderCanvas(
  onPersistLayout: (patch: unknown) => void = () => undefined,
  canvasArtifact: ProjectDesignArtifact = artifact(),
) {
  act(() => {
    root.render(<DesignCanvas artifact={canvasArtifact} onPersistLayout={onPersistLayout} />)
  })
}

function click(element: Element) {
  act(() => {
    element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))
  })
}

function pointerDownOn(element: Element) {
  act(() => {
    element.dispatchEvent(
      new window.MouseEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: 120,
        clientY: 120,
      }),
    )
  })
}

describe('DesignCanvas', () => {
  it('renders one isolated iframe per screen with the canonical document as srcDoc', () => {
    renderCanvas()
    // Fully sandboxed: scripts disabled, no same-origin escape (§8).
    const iframes = [
      ...container.querySelectorAll<HTMLIFrameElement>('[data-testid="design-frame-iframe"]'),
    ]
    expect(iframes).toHaveLength(2)
    for (const iframe of iframes) {
      expect(iframe.getAttribute('sandbox')).toBe('')
      expect(iframe.srcdoc.length).toBeGreaterThan(0)
    }

    const storedIframe = container
      .querySelector('[data-frame-id="screen_stored"]')
      ?.querySelector('iframe') as HTMLIFrameElement | null
    // R38.36.3 §6: the canvas iframe receives the display preparation
    // (scrollbar chrome hidden) — content verbatim, stored data untouched.
    expect(storedIframe?.srcdoc).toContain('<main>Stored screen</main>')
    expect(storedIframe?.srcdoc).toContain('scrollbar-width:none')
    expect(storedIframe?.srcdoc).toContain('::-webkit-scrollbar')
    expect(storedIframe?.srcdoc).not.toBe(STORED_HTML)
    // Legacy screen without stored html falls back to the Direction builder.
    const builtIframe = container
      .querySelector('[data-frame-id="screen_built"]')
      ?.querySelector('iframe') as HTMLIFrameElement | null
    expect(builtIframe?.srcdoc).toContain('Add transaction')
    expect(builtIframe?.srcdoc).toContain('#2563eb')
    expect(builtIframe?.srcdoc).not.toContain('<script')
  })

  it('no toolbar floats before selection; selecting a frame reveals its toolbar', () => {
    renderCanvas()
    expect(container.querySelector('[data-testid="frame-toolbar"]')).toBeNull()

    const hitArea = container.querySelector('[data-frame-hit-area="screen_stored"]')
    expect(hitArea).not.toBeNull()
    pointerDownOn(hitArea!)

    const toolbar = container.querySelector('[data-testid="frame-toolbar"]')
    expect(toolbar).not.toBeNull()
    expect(toolbar!.querySelector('[aria-label="Preview Stored dashboard"]')).not.toBeNull()
    expect(
      toolbar!.querySelector('[aria-label="View HTML code for Stored dashboard"]'),
    ).not.toBeNull()
    expect(toolbar!.querySelector('[aria-label="Focus Stored dashboard"]')).not.toBeNull()
  })

  it('renders a prepared copy in Preview and the canonical document in Code', () => {
    renderCanvas()
    pointerDownOn(container.querySelector('[data-frame-hit-area="screen_stored"]')!)

    click(container.querySelector('[aria-label="Preview Stored dashboard"]')!)
    const previewIframe = document.body.querySelector<HTMLIFrameElement>(
      '[data-testid="frame-preview-iframe"]',
    )
    expect(previewIframe).not.toBeNull()
    expect(previewIframe!.getAttribute('sandbox')).toBe('allow-scripts')
    // Preview keeps the display-only scrollbar treatment, then adds the
    // trusted navigation bridge and restrictive CSP on top.
    expect(previewIframe!.srcdoc).toContain('<main>Stored screen</main>')
    expect(previewIframe!.srcdoc).toContain('scrollbar-width:none')
    expect(previewIframe!.srcdoc).toContain('Content-Security-Policy')
    expect(previewIframe!.srcdoc).toContain('specenter:prototype:navigate')
    expect(previewIframe!.srcdoc).not.toBe(STORED_HTML)
    // Open Code for the same selected frame (programmatic click bypasses
    // the modal overlay). Code must still show the exact canonical string;
    // Preview intentionally uses a sanitized, bridge-enabled copy.
    const codeButton = container.querySelector('[aria-label="View HTML code for Stored dashboard"]')
    expect(codeButton).not.toBeNull()
    click(codeButton!)
    const source = document.body.querySelector('[data-testid="frame-html-source"]')
    expect(source).not.toBeNull()
    expect(source!.textContent).toBe(STORED_HTML)
  })
  it('navigates preview only for a valid message from the active preview iframe', () => {
    renderCanvas()
    pointerDownOn(container.querySelector('[data-frame-hit-area="screen_stored"]')!)
    click(container.querySelector('[aria-label="Preview Stored dashboard"]')!)

    const preview = () =>
      document.body.querySelector<HTMLIFrameElement>('[data-testid="frame-preview-iframe"]')
    const iframe = preview()!
    const sessionId = /"sessionId":"([^"]+)"/.exec(iframe.srcdoc)![1]!
    const data = {
      type: 'specenter:prototype:navigate',
      sessionId,
      documentId: 'screen_stored',
      targetScreenId: 'screen_built',
    }

    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data, source: window }))
    })
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain(
      'Stored dashboard',
    )

    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data, source: iframe.contentWindow }))
    })
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain('Add transaction')
    expect(preview()?.srcdoc).toContain('Add transaction')
    expect(preview()?.getAttribute('sandbox')).toBe('allow-scripts')
  })

  it('uses the unified floating canvas toolbar with tools, zoom, devices, and arrange', () => {
    renderCanvas()
    const selectTool = container.querySelector('[aria-label="Select tool"]')
    const handTool = container.querySelector('[aria-label="Hand tool"]')
    expect(selectTool).not.toBeNull()
    expect(handTool).not.toBeNull()
    const toolbar = container.querySelector<HTMLElement>(
      '[role="toolbar"][aria-label="Design canvas tools"]',
    )
    expect(toolbar).not.toBeNull()
    expect(toolbar!.closest('.bottom-4')).not.toBeNull()
    expect(toolbar!.contains(selectTool!)).toBe(true)
    expect(toolbar!.contains(handTool!)).toBe(true)
    expect(toolbar!.querySelector('[data-testid="design-edit-tool"]')).not.toBeNull()
    expect(toolbar!.querySelector('[aria-label="Canvas zoom controls"]')).not.toBeNull()
    expect(toolbar!.querySelector('[aria-label="Arrange frames"]')).not.toBeNull()
    expect(toolbar!.querySelector('[aria-label="Desktop preview"]')).not.toBeNull()
    expect(toolbar!.querySelector('[aria-label="Tablet preview"]')).not.toBeNull()
    expect(toolbar!.querySelector('[aria-label="Mobile preview"]')).not.toBeNull()
  })

  it('switches the selected frame device from the shared canvas toolbar', () => {
    const patches: DesignCanvasLayoutPatch[] = []
    act(() => {
      root.render(
        <DesignCanvas artifact={artifact()} onPersistLayout={(patch) => patches.push(patch)} />,
      )
    })
    pointerDownOn(container.querySelector('[data-frame-hit-area="screen_stored"]')!)
    const tabletButton = container.querySelector<HTMLButtonElement>('[aria-label="Tablet preview"]')
    expect(tabletButton?.disabled).toBe(false)
    click(tabletButton!)
    expect(
      patches.some((patch) =>
        patch.screens?.some((entry) => entry.id === 'screen_stored' && entry.device === 'tablet'),
      ),
    ).toBe(true)
    const frame = container.querySelector<HTMLElement>('[data-frame-id="screen_stored"]')!
    expect(frame.querySelector('iframe')?.style.width).toBe('768px')
  })

  it('falls back to the comfortable initial focus when a saved viewport is invalid', () => {
    const invalid = {
      ...artifact(),
      canvasState: {
        viewport: { zoom: Number.NaN, pan: { x: Number.POSITIVE_INFINITY, y: 0 } },
        selectedScreenId: null,
      },
    }
    renderCanvas(() => undefined, invalid)
    const world = container.querySelector<HTMLElement>(
      '[data-testid="design-canvas"] > div[style*="transform"]',
    )
    expect(world).not.toBeNull()
    expect(world!.style.transform).toContain('scale(1)')
    expect(world!.style.transform).not.toContain('NaN')
    expect(world!.style.transform).not.toContain('Infinity')
  })

  it('keeps the toolbar screen-space constant and label attached at fit zoom (R38.36.3 §5)', () => {
    renderCanvas()
    // R38.36.2 §7: the initial zoom is comfortable (1), so fit-zoom
    // behaviour is verified after an explicit Fit all instead of
    // relying on an automatic initial fit.
    click(container.querySelector('[aria-label="Fit canvas to view"]')!)
    pointerDownOn(container.querySelector('[data-frame-hit-area="screen_stored"]')!)
    const toolbar = container.querySelector<HTMLElement>('[data-testid="frame-toolbar"]')
    expect(toolbar).not.toBeNull()
    // The toolbar lives in the screen-space overlay at constant size:
    // no counter-scale transform inside the scaled canvas layer.
    expect(toolbar!.style.transform).not.toContain('scale(')
    const overlay = container.querySelector('[data-frame-overlay="screen_stored"]')
    expect(overlay).not.toBeNull()
    expect(overlay!.contains(toolbar)).toBe(true)

    // Header keeps its previous net screen size at fit zoom (≤1×,
    // never inflated by the screen-space overlay): regression guard
    // for oversized frame-title text at low zoom.
    const header = container.querySelector<HTMLElement>('[data-frame-header="screen_stored"]')!
    expect(header.style.transform).toBe('scale(1)')
    // §4: canvas headers carry device icon + screen name only — no
    // dimension labels anywhere on the canvas.
    expect(header.textContent).toContain('Stored dashboard')
    expect(header.textContent).not.toContain('×')
    expect(header.textContent).not.toContain('Desktop')
  })

  it('renders no orphaned overlay when the selected frame is panned offscreen (R38.36.3 §5)', () => {
    const offscreen = {
      ...artifact(),
      canvasState: {
        viewport: { zoom: 1, pan: { x: -5000, y: 0 } },
        selectedScreenId: 'screen_stored',
      },
    }
    renderCanvas(() => undefined, offscreen)
    // Frames exist in the world, but no header/toolbar floats in the
    // empty visible canvas while every frame is offscreen.
    expect(container.querySelectorAll('[data-testid="design-frame"]')).toHaveLength(2)
    expect(container.querySelector('[data-frame-overlay="screen_stored"]')).toBeNull()
    expect(container.querySelector('[data-testid="frame-toolbar"]')).toBeNull()
  })

  it('sizes a built document frame from its trusted full-page height', () => {
    renderCanvas()
    const builtFrame = container.querySelector('[data-frame-id="screen_built"]')!
    const iframe = builtFrame.querySelector<HTMLIFrameElement>('iframe')!
    const expected = resolveFrameDisplaySize(artifact().screens[1]!, iframe.srcdoc)
    expect(iframe.style.height).toBe(`${expected.height}px`)
    expect(iframe.style.width).toBe(`${expected.width}px`)
  })

  it('Arrange frames persists a non-overlapping arrangement layout-only', () => {
    const base = artifact()
    const overlapping = {
      ...base,
      screens: [
        { ...base.screens[0]!, position: { x: 10, y: 10 } },
        { ...base.screens[1]!, position: { x: 20, y: 20 } },
      ],
    }
    const patches: DesignCanvasLayoutPatch[] = []
    act(() => {
      root.render(
        <DesignCanvas artifact={overlapping} onPersistLayout={(patch) => patches.push(patch)} />,
      )
    })
    click(container.querySelector('[aria-label="Arrange frames"]')!)
    const arrangePatch = patches.find((patch) =>
      patch.screens?.some((entry) => entry.position !== undefined),
    )
    expect(arrangePatch).toBeDefined()
    const positions = new Map(
      (arrangePatch!.screens ?? []).map((entry) => [entry.id, entry.position]),
    )
    expect(positions.get('screen_stored')).toEqual({ x: 96, y: 96 })
    expect(positions.get('screen_built')).toEqual({ x: 96 + 1440 + 144, y: 96 })
  })

  it('Arrange frames recovers far-away frames and persists the corrected viewport layout-only (R38.37)', () => {
    const base = artifact()
    const farAway: ProjectDesignArtifact = {
      ...base,
      canvasState: { viewport: { zoom: 1, pan: { x: 0, y: 0 } }, selectedScreenId: null },
      screens: [
        { ...base.screens[0]!, position: { x: 100000, y: 80000 } },
        { ...base.screens[1]!, position: { x: 103000, y: 81000 } },
      ],
    }
    const patches: DesignCanvasLayoutPatch[] = []
    act(() => {
      root.render(
        <DesignCanvas artifact={farAway} onPersistLayout={(patch) => patches.push(patch)} />,
      )
    })
    // Frames exist in the world but are far offscreen: no overlay floats.
    expect(container.querySelector('[data-frame-overlay="screen_stored"]')).toBeNull()

    click(container.querySelector('[aria-label="Arrange frames"]')!)
    const arrangePatch = patches.find((patch) =>
      patch.screens?.some((entry) => entry.position !== undefined),
    )
    expect(arrangePatch).toBeDefined()
    const positions = new Map(
      (arrangePatch!.screens ?? []).map((entry) => [entry.id, entry.position]),
    )
    expect(positions.get('screen_stored')).toEqual({ x: 96, y: 96 })
    expect(positions.get('screen_built')).toEqual({ x: 96 + 1440 + 144, y: 96 })
    // Viewport persisted in the SAME patch, anchored at the row beginning.
    expect(arrangePatch!.canvasState).toEqual({
      viewport: { zoom: 1, pan: { x: 0, y: 0 } },
      selectedScreenId: null,
    })
    // Layout-only: patch entries carry identity + position and nothing else
    // (no HTML, names, devices, or content fields are ever sent).
    for (const entry of arrangePatch!.screens ?? []) {
      expect(Object.keys(entry).sort()).toEqual(['id', 'position'])
    }
    // Frames are visible again in the live canvas.
    const frame = container.querySelector<HTMLElement>('[data-frame-id="screen_stored"]')!
    expect(frame.style.left).toBe('96px')
    expect(frame.style.top).toBe('96px')
    expect(container.querySelector('[data-frame-overlay="screen_stored"]')).not.toBeNull()
  })

  it('Arrange frames keeps the selected frame visible and selected (R38.37)', () => {
    const patches: DesignCanvasLayoutPatch[] = []
    act(() => {
      root.render(
        <DesignCanvas artifact={artifact()} onPersistLayout={(patch) => patches.push(patch)} />,
      )
    })
    pointerDownOn(container.querySelector('[data-frame-hit-area="screen_stored"]')!)
    expect(container.querySelector('[data-testid="frame-toolbar"]')).not.toBeNull()

    click(container.querySelector('[aria-label="Arrange frames"]')!)
    const arrangePatch = patches.find((patch) =>
      patch.screens?.some((entry) => entry.position !== undefined),
    )
    expect(arrangePatch).toBeDefined()
    expect(arrangePatch!.canvasState?.selectedScreenId).toBe('screen_stored')
    // The selected frame stays on screen after arranging (focused view):
    // its overlay + toolbar render and the selection is preserved.
    expect(container.querySelector('[data-frame-overlay="screen_stored"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="frame-toolbar"]')).not.toBeNull()
    const positions = new Map(
      (arrangePatch!.screens ?? []).map((entry) => [entry.id, entry.position]),
    )
    expect(positions.get('screen_stored')).toEqual({ x: 96, y: 96 })
  })

  it('syncs the adaptive grid to the live camera: nested tile and world offset (R38.42)', () => {
    const base = artifact()
    const withViewport: ProjectDesignArtifact = {
      ...base,
      canvasState: { viewport: { zoom: 2, pan: { x: 35, y: -15 } }, selectedScreenId: null },
    }
    renderCanvas(() => undefined, withViewport)
    const grid = container.querySelector<SVGSVGElement>('[data-testid="adaptive-grid-background"]')!
    expect(grid).not.toBeNull()
    const pattern = grid.querySelector('pattern')!
    expect(pattern.getAttribute('width')).toBe('80')
    expect(pattern.getAttribute('x')).toBe('15')
    expect(pattern.getAttribute('y')).toBe('45')
    const circles = pattern.querySelectorAll('circle')
    expect(circles).toHaveLength(4)
    expect(circles[0]!.getAttribute('r')).toBeCloseTo(1.8)
    expect(circles[0]!.getAttribute('fill')).toBe('var(--feature-canvas-dot)')
    expect(grid.querySelector('rect')!.getAttribute('fill')).toBe(`url(#${pattern.id})`)
  })

  it('restores the arranged layout and viewport when the workspace reopens (R38.37)', () => {
    const base = artifact()
    const farAway: ProjectDesignArtifact = {
      ...base,
      canvasState: { viewport: { zoom: 1, pan: { x: 0, y: 0 } }, selectedScreenId: null },
      screens: [
        { ...base.screens[0]!, position: { x: 100000, y: 80000 } },
        { ...base.screens[1]!, position: { x: 103000, y: 81000 } },
      ],
    }
    const patches: DesignCanvasLayoutPatch[] = []
    act(() => {
      root.render(
        <DesignCanvas artifact={farAway} onPersistLayout={(patch) => patches.push(patch)} />,
      )
    })
    click(container.querySelector('[aria-label="Arrange frames"]')!)
    const arrangePatch = patches.find((patch) =>
      patch.screens?.some((entry) => entry.position !== undefined),
    )
    expect(arrangePatch).toBeDefined()
    // Apply the patch exactly as the persistence layer does (positions +
    // canvasState only), then remount as a reopened workspace would.
    const reopened: ProjectDesignArtifact = {
      ...farAway,
      canvasState: arrangePatch!.canvasState ?? farAway.canvasState,
      screens: farAway.screens.map((screen) => ({
        ...screen,
        position:
          arrangePatch!.screens?.find((entry) => entry.id === screen.id)?.position ??
          screen.position,
      })),
    }
    expect(reopened.screens.map((s) => s.id)).toEqual(farAway.screens.map((s) => s.id))
    act(() => root.unmount())
    const reopenedRoot = createRoot(container)
    act(() => {
      reopenedRoot.render(<DesignCanvas artifact={reopened} onPersistLayout={() => undefined} />)
    })
    const frame = container.querySelector<HTMLElement>('[data-frame-id="screen_stored"]')!
    expect(frame.style.left).toBe('96px')
    expect(frame.style.top).toBe('96px')
    expect(container.querySelector('[data-frame-overlay="screen_stored"]')).not.toBeNull()
    act(() => reopenedRoot.unmount())
  })

  it('auto-corrects a legacy seed layout once on mount without touching content', () => {
    const base = artifact()
    const legacy = {
      ...base,
      screens: [
        { ...base.screens[0]!, viewport: { width: 1440, height: 900 }, position: { x: 0, y: 0 } },
        {
          ...base.screens[1]!,
          viewport: { width: 1440, height: 900 },
          position: { x: 480, y: 0 },
        },
      ],
    }
    const patches: DesignCanvasLayoutPatch[] = []
    act(() => {
      root.render(
        <DesignCanvas artifact={legacy} onPersistLayout={(patch) => patches.push(patch)} />,
      )
    })
    const correction = patches.find((patch) =>
      patch.screens?.some((entry) => entry.position !== undefined),
    )
    expect(correction).toBeDefined()
    const positions = new Map(
      (correction!.screens ?? []).map((entry) => [entry.id, entry.position]),
    )
    expect(positions.get('screen_stored')).toEqual({ x: 96, y: 96 })
    expect(positions.get('screen_built')).toEqual({ x: 96 + 1440 + 144, y: 96 })
    const frame = container.querySelector<HTMLElement>('[data-frame-id="screen_built"]')!
    expect(frame.style.left).toBe(`${96 + 1440 + 144}px`)
  })

  it('shows a labeled Design system control in the top-right overlay, not the floating palette icon (R38.35.2)', () => {
    renderCanvas()
    expect(container.querySelector('[aria-label="Design direction"]')).toBeNull()
    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Design system"]',
    )!
    expect(trigger.textContent).toContain('Design system')
    expect(trigger.classList.contains('size-9')).toBe(false)
    const positioned = [...container.querySelectorAll('div')].find(
      (element) => element.classList.contains('top-4') && element.classList.contains('right-4'),
    )
    expect(positioned).toBeDefined()
    expect(positioned!.contains(trigger)).toBe(true)
  })

  it('opens a visual design-system popover from the committed direction without raw preset ids (R38.35.2)', () => {
    renderCanvas()
    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Design system"]',
    )!
    click(trigger)
    const popupText = document.body.textContent ?? ''
    expect(popupText).toContain('Automatic')
    expect(popupText).toContain('Project visual direction')
    expect(popupText).not.toContain('Default design system')
    for (const hex of ['#2563eb', '#ffffff', '#f8fafc', '#0f172a']) {
      expect(popupText).toContain(hex)
    }
    expect(popupText).not.toContain('web-app-default')
    expect(popupText).not.toContain('None recorded')
    expect(popupText).toContain('Typography')
    expect(popupText).toContain('Inter')
    expect(popupText).toContain('Color palette')
    for (const role of ['Primary', 'Background', 'Surface', 'Text']) {
      expect(popupText).toContain(role)
    }
    expect(popupText).toContain('Components')
    expect(popupText).toContain('Input field')
    const swatchColors = [...document.querySelectorAll<HTMLElement>('span')]
      .map((element) => element.style.backgroundColor)
      .filter((value) => value.length > 0)
    expect(swatchColors.some((value) => value.includes('37, 99, 235'))).toBe(true)
  })

  it('names a selected preset with the Design system caption (R38.35.2 §9/§10)', () => {
    const selected = artifact()
    selected.designDirection = {
      ...selected.designDirection,
      source: 'selected',
      designSystemPreset: 'web-app-default',
    }
    renderCanvas(() => undefined, selected)
    click(container.querySelector<HTMLButtonElement>('button[aria-label="Design system"]')!)
    const popupText = document.body.textContent ?? ''
    expect(popupText).toContain('Web App')
    expect(popupText).not.toContain('web-app-default')
  })

  it('names a website template with the Website reference caption (R38.35.2 §9/§10)', () => {
    const templated = artifact()
    templated.designDirection = {
      ...templated.designDirection,
      source: 'selected',
      websiteTemplate: 'notion-inspired',
    }
    renderCanvas(() => undefined, templated)
    click(container.querySelector<HTMLButtonElement>('button[aria-label="Design system"]')!)
    const popupText = document.body.textContent ?? ''
    expect(popupText).toContain('Notion Inspired')
    expect(popupText).toContain('Website reference')
    expect(popupText).not.toContain('notion-inspired')
  })
})
