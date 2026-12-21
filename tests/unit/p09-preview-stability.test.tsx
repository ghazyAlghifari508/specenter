// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DesignCanvas } from '@/features/design/components/design-canvas'
import type { DesignScreen, ProjectDesignArtifact } from '@/schemas/design'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const NOW = '2026-12-21T10:00:00.000Z'
const HTML_A =
  '<!DOCTYPE html><html><head><title>A</title></head><body><main><h1>Screen A</h1><p>Stable content A.</p></main></body></html>'
const HTML_B =
  '<!DOCTYPE html><html><head><title>B</title></head><body><main><h1>Screen B</h1><p>Stable content B.</p></main></body></html>'

function screen(
  id: string,
  name: string,
  html: string,
  overrides: Partial<DesignScreen> = {},
): DesignScreen {
  return {
    id,
    name,
    featureIds: [],
    acceptanceCriterionIds: [],
    screenType: 'application',
    viewport: { width: 1440, height: 900 },
    html,
    position: { x: 96, y: 96 },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

function artifact(overrides: Partial<ProjectDesignArtifact> = {}): ProjectDesignArtifact {
  return {
    id: 'design_stability',
    projectId: 'proj_stability',
    versionId: 'designver_stability_1',
    sourceReferences: {
      specificationVersionId: 'spec_rev',
      acceptanceCriteriaVersionId: 'ac_rev',
    },
    designDirection: {
      id: 'direction_stability',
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
    screens: [screen('screen_a', 'Screen A', HTML_A), screen('screen_b', 'Screen B', HTML_B)],
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

describe('P09 preview stability', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  function iframes(): HTMLIFrameElement[] {
    return Array.from(
      container.querySelectorAll<HTMLIFrameElement>('[data-testid="design-frame-iframe"]'),
    )
  }

  function render(element: React.ReactElement) {
    act(() => root.render(element))
  }

  it('keeps iframe identity and HTML across layout-only updates', () => {
    render(<DesignCanvas artifact={artifact()} onPersistLayout={() => undefined} />)
    const before = iframes()
    expect(before).toHaveLength(2)
    const htmlBefore = before.map((iframe) => iframe.srcdoc)
    expect(htmlBefore[0]).toContain('Screen A')
    render(
      <DesignCanvas
        artifact={artifact({
          screens: [
            screen('screen_a', 'Screen A', HTML_A, { position: { x: 400, y: 220 } }),
            screen('screen_b', 'Screen B', HTML_B, { device: 'tablet' }),
          ],
          canvasState: { viewport: { zoom: 1.4, pan: { x: 30, y: -10 } } },
        })}
        onPersistLayout={() => undefined}
      />,
    )
    const after = iframes()
    expect(after[0]).toBe(before[0])
    expect(after[1]).toBe(before[1])
    expect(after.map((iframe) => iframe.srcdoc)).toEqual(htmlBefore)
  })

  it('changes only the edited screen and preserves the unrelated frame', () => {
    render(<DesignCanvas artifact={artifact()} onPersistLayout={() => undefined} />)
    const before = iframes()
    const beforeA = before.find((iframe) => iframe.title === 'Screen A')
    const beforeB = before.find((iframe) => iframe.title === 'Screen B')
    const beforeASrcdoc = beforeA?.srcdoc
    const beforeBSrcdoc = beforeB?.srcdoc
    const editedHtml = HTML_A.replace('Stable content A.', 'Edited content A.')
    render(
      <DesignCanvas
        artifact={artifact({
          versionId: 'designver_stability_2',
          screens: [
            screen('screen_a', 'Screen A', editedHtml),
            screen('screen_b', 'Screen B', HTML_B),
          ],
        })}
        onPersistLayout={() => undefined}
      />,
    )
    const after = iframes()
    const afterA = after.find((iframe) => iframe.title === 'Screen A')
    const afterB = after.find((iframe) => iframe.title === 'Screen B')
    expect(afterA?.srcdoc).not.toBe(beforeASrcdoc)
    expect(afterA?.srcdoc).toContain('Edited content A.')
    expect(afterB).toBe(beforeB)
    expect(afterB?.srcdoc).toBe(beforeBSrcdoc)
  })

  it('does not regenerate HTML when the preview device changes', () => {
    render(<DesignCanvas artifact={artifact()} onPersistLayout={() => undefined} />)
    const before = iframes()
    const htmlBefore = before.map((iframe) => iframe.srcdoc)
    render(
      <DesignCanvas
        artifact={artifact({
          screens: [
            screen('screen_a', 'Screen A', HTML_A, { device: 'mobile' }),
            screen('screen_b', 'Screen B', HTML_B),
          ],
        })}
        onPersistLayout={() => undefined}
      />,
    )
    expect(iframes().map((iframe) => iframe.srcdoc)).toEqual(htmlBefore)
  })
})
