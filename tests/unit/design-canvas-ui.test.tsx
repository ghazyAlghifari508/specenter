// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DesignCanvas } from '@/features/design/components/design-canvas'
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

function renderCanvas(onPersistLayout: (patch: unknown) => void = () => undefined) {
  act(() => {
    root.render(<DesignCanvas artifact={artifact()} onPersistLayout={onPersistLayout} />)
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
    expect(storedIframe?.srcdoc).toBe(STORED_HTML)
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

  it('renders the identical document in Preview and Code', () => {
    renderCanvas()
    pointerDownOn(container.querySelector('[data-frame-hit-area="screen_stored"]')!)

    click(container.querySelector('[aria-label="Preview Stored dashboard"]')!)
    const previewIframe = document.body.querySelector<HTMLIFrameElement>(
      '[data-testid="frame-preview-iframe"]',
    )
    expect(previewIframe).not.toBeNull()
    expect(previewIframe!.getAttribute('sandbox')).toBe('')
    expect(previewIframe!.srcdoc).toBe(STORED_HTML)
    // Open Code for the same selected frame (programmatic click bypasses
    // the modal overlay; both dialogs must show the identical string).
    const codeButton = container.querySelector('[aria-label="View HTML code for Stored dashboard"]')
    expect(codeButton).not.toBeNull()
    click(codeButton!)
    const source = document.body.querySelector('[data-testid="frame-html-source"]')
    expect(source).not.toBeNull()
    expect(source!.textContent).toBe(STORED_HTML)
  })
})
