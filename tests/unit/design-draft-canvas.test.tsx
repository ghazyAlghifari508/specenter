// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesignCanvas } from '@/features/design/components/design-canvas'
import { buildDraftDesignArtifact } from '@/features/design/domain/generation/draft-artifact'
import type {
  DesignFrameStatus,
  DesignPlannedFrame,
  DesignProvisionalDocument,
} from '@/features/design/domain/generation/provisional-design'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const NOW = '2026-12-29T10:00:00.000Z'
const NAMES = ['Home', 'Catalog', 'Checkout']

const project: ProjectRecord = {
  id: 'proj_draft',
  ownerId: 'owner_draft',
  name: 'Draft project',
  description: 'Draft canvas project.',
  lifecycle: 'active',
  planningStage: 'workspace',
  isDraft: false,
  createdAt: NOW,
  updatedAt: NOW,
  archivedAt: null,
  mainPreview: { kind: 'prd', documentLabel: 'Spec', overviewHeading: 'Overview' },
  acceptancePreview: null,
  taskGraphPreview: null,
}

function html(name: string): string {
  return `<!DOCTYPE html><html><head><title>${name}</title></head><body><main><h1>${name}</h1></main></body></html>`
}

function frame(
  name: string,
  status: DesignFrameStatus,
  overrides: Partial<DesignPlannedFrame> = {},
): DesignPlannedFrame {
  return {
    id: `screen_${name.toLowerCase()}`,
    key: name.toLowerCase(),
    name,
    description: `The ${name} screen.`,
    screenType: 'application',
    featureIds: [],
    acceptanceCriterionIds: [],
    interactions: [],
    device: 'desktop',
    viewport: { width: 1440, height: 900 },
    status,
    ...overrides,
  }
}

function provisional(...statuses: DesignFrameStatus[]): DesignProvisionalDocument {
  const frames = statuses.map((status, index) => frame(NAMES[index] ?? '', status))
  const screens = frames
    .filter((entry) => entry.status === 'ready')
    .map((entry) => ({
      id: entry.id,
      name: entry.name,
      featureIds: [],
      acceptanceCriterionIds: [],
      screenType: 'application',
      viewport: entry.viewport,
      device: entry.device,
      html: html(entry.name),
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

describe('Design canvas while the design is a draft', () => {
  let container: HTMLDivElement
  let root: Root
  const onRetryFrame = vi.fn()
  const onPersistLayout = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(6000)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(900)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    onRetryFrame.mockReset()
    onPersistLayout.mockReset()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function renderDraft(draft: DesignProvisionalDocument | undefined, active = true) {
    act(() =>
      root.render(
        <DesignCanvas
          artifact={buildDraftDesignArtifact(project, draft)}
          draft={{ frames: draft?.frames ?? [], active, onRetryFrame }}
          onPersistLayout={onPersistLayout}
        />,
      ),
    )
  }

  function renderAccepted(artifact: ProjectDesignArtifact) {
    act(() => root.render(<DesignCanvas artifact={artifact} onPersistLayout={onPersistLayout} />))
  }

  const frames = () =>
    Array.from(container.querySelectorAll<HTMLElement>('[data-testid="design-frame"]'))
  const boxes = () =>
    frames().map((entry) => [entry.dataset.frameId, entry.style.left, entry.style.width])
  const iframe = (name: string) =>
    container.querySelector<HTMLIFrameElement>(`iframe[title="${name}"]`)
  const button = (name: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
  const layer = () => frames()[0]?.parentElement?.style.transform

  it('shows every planned frame before any content exists and invents none', () => {
    renderDraft(provisional('generating', 'generating', 'queued'))
    expect(frames().map((entry) => entry.getAttribute('aria-label'))).toEqual([
      'Frame Home',
      'Frame Catalog',
      'Frame Checkout',
    ])
    expect(container.querySelectorAll('[data-testid="design-frame-placeholder"]')).toHaveLength(3)
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('fills frames in completion order without moving or reloading the others', () => {
    renderDraft(provisional('ready', 'generating', 'generating'))
    const before = boxes()
    const home = iframe('Home')
    act(() => button('Zoom in')?.click())
    act(() => button('Select frame Home')?.click())
    const view = layer()

    renderDraft(provisional('ready', 'generating', 'ready'))
    expect(boxes()).toEqual(before)
    expect(iframe('Home')).toBe(home)
    expect(iframe('Checkout')?.srcdoc).toContain('Checkout')
    expect(iframe('Checkout')?.getAttribute('sandbox')).toBe('')
    expect(iframe('Catalog')).toBeNull()
    expect(layer()).toBe(view)
    expect(button('Select frame Home')?.getAttribute('aria-pressed')).toBe('true')
  })

  it('carries the canvas over to the accepted design', () => {
    const done = provisional('ready', 'ready', 'ready')
    renderDraft(done)
    act(() => button('Zoom in')?.click())
    act(() => vi.runAllTimers())
    // The owner of the draft receives the view, to store it with the design.
    expect(onPersistLayout).toHaveBeenCalledTimes(1)
    const before = boxes()
    const home = iframe('Home')
    const view = layer()

    renderAccepted({
      ...buildDraftDesignArtifact(project, done),
      id: 'design_accepted',
      versionId: 'designver_1',
    })
    expect(iframe('Home')).toBe(home)
    expect(boxes()).toEqual(before)
    expect(layer()).toBe(view)
  })

  it('allows editing from the first ready frame, in ready frames only', () => {
    renderDraft(provisional('generating', 'queued', 'queued'))
    expect(button('Edit tool')?.disabled).toBe(true)

    renderDraft(provisional('ready', 'generating', 'failed'))
    act(() => button('Edit tool')?.click())
    expect(iframe('Home')?.getAttribute('sandbox')).toBe('allow-scripts')
    expect(container.querySelectorAll('iframe')).toHaveLength(1)
    const home = iframe('Home')
    const source = home?.srcdoc

    // Another frame finishing neither reloads nor leaves the frame being edited.
    renderDraft(provisional('ready', 'ready', 'failed'))
    expect(iframe('Home')).toBe(home)
    expect(iframe('Home')?.srcdoc).toBe(source)
    expect(iframe('Catalog')).not.toBeNull()
  })

  it('reports a failure inside its frame and retries only that frame', () => {
    renderDraft(provisional('ready', 'failed', 'ready'), false)
    const recovery = container.querySelectorAll('[data-testid="design-frame-recovery"]')
    expect(recovery).toHaveLength(1)
    expect(recovery[0]?.textContent).toContain("Couldn't generate this frame.")
    expect(iframe('Home')).not.toBeNull()
    act(() => button('Retry frame Catalog')?.click())
    expect(onRetryFrame).toHaveBeenCalledExactlyOnceWith('screen_catalog')
  })

  it('does not start a second generation while one is running', () => {
    renderDraft(provisional('ready', 'failed', 'generating'))
    expect(button('Retry frame Catalog')?.disabled).toBe(true)
  })

  it('keeps one toolbar and enables content actions only for ready frames', () => {
    renderDraft(undefined)
    const toolbar = () => container.querySelectorAll('[aria-label="Design canvas tools"]')
    expect(toolbar()).toHaveLength(1)
    expect(button('Zoom in')?.disabled).toBe(false)
    expect(button('Edit tool')?.disabled).toBe(true)

    renderDraft(provisional('ready', 'generating', 'queued'))
    expect(toolbar()).toHaveLength(1)
    act(() => button('Select frame Catalog')?.click())
    expect(button('Focus Catalog')).not.toBeNull()
    expect(button('Preview Catalog')).toBeNull()
    act(() => button('Select frame Home')?.click())
    expect(button('Preview Home')).not.toBeNull()
  })
})
