import { describe, expect, it } from 'vitest'
import {
  clampZoom,
  computeFitView,
  computeFocusView,
  computeArrangeView,
  computeInitialPositions,
  deviceForViewport,
  DESIGN_CANVAS_PADDING_PX,
  DESIGN_CANVAS_MIN_ZOOM,
  DESIGN_DEVICE_VIEWPORTS,
  DESIGN_FRAME_GROUP_GAP_PX,
  DESIGN_FRAME_HEADER_PX,
  DESIGN_FRAME_VARIANT_GAP_PX,
  DESIGN_LEGACY_SEED_COLUMN_STEP_PX,
  DESIGN_LEGACY_SEED_ROW_STEP_PX,
  hasOverlappingFrames,
  isLegacySeedLayout,
  isObsoleteWrappedLayout,
  labelScaleForZoom,
  headerScaleForZoom,
  screenRectForFrame,
  screenRectIntersectsViewport,
  resolveFrameBounds,
  resolveScreenViewport,
  screenDeltaToCanvas,
  visiblePartOfFrame,
  zoomAtPoint,
  type FrameBounds,
} from '@/features/design/domain/canvas-layout'
import { classifyWheelGesture, normalizeWheelDelta } from '@/features/design/domain/canvas-gesture'
import { DESIGN_MAX_SCREENS, type DesignScreen } from '@/schemas/design'

const NOW = '2026-12-12T10:00:00.000Z'

function screen(overrides: Partial<DesignScreen> = {}): DesignScreen {
  return {
    id: 'screen_1',
    name: 'Screen',
    featureIds: [],
    acceptanceCriterionIds: [],
    screenType: 'application',
    viewport: { width: 1440, height: 900 },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

function overlaps(a: FrameBounds, b: FrameBounds): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

describe('initial placement and frame bounds', () => {
  it('places mixed-size frames in one row without overlap, header included', () => {
    const positions = computeInitialPositions([
      { id: 'desktop', width: 1440, height: 900 },
      { id: 'mobile', width: 390, height: 844 },
      { id: 'tablet', width: 768, height: 1024 },
      { id: 'desktop-2', width: 1440, height: 900 },
    ])

    expect(positions.get('desktop')).toEqual({
      x: DESIGN_CANVAS_PADDING_PX,
      y: DESIGN_CANVAS_PADDING_PX,
    })

    // R38.36.2: one continuous row — neighbour x-advance = actual
    // width + group gap, every frame on the same top edge, and the
    // fourth frame does NOT wrap to a second row.
    expect(positions.get('mobile')).toEqual({
      x: DESIGN_CANVAS_PADDING_PX + 1440 + DESIGN_FRAME_GROUP_GAP_PX,
      y: DESIGN_CANVAS_PADDING_PX,
    })
    expect(positions.get('tablet')).toEqual({
      x:
        DESIGN_CANVAS_PADDING_PX +
        1440 +
        DESIGN_FRAME_GROUP_GAP_PX +
        390 +
        DESIGN_FRAME_GROUP_GAP_PX,
      y: DESIGN_CANVAS_PADDING_PX,
    })
    expect(positions.get('desktop-2')).toEqual({
      x:
        DESIGN_CANVAS_PADDING_PX +
        1440 +
        DESIGN_FRAME_GROUP_GAP_PX +
        390 +
        DESIGN_FRAME_GROUP_GAP_PX +
        768 +
        DESIGN_FRAME_GROUP_GAP_PX,
      y: DESIGN_CANVAS_PADDING_PX,
    })

    const bounds: FrameBounds[] = [
      {
        screenId: 'desktop',
        x: positions.get('desktop')!.x,
        y: positions.get('desktop')!.y,
        width: 1440,
        height: DESIGN_FRAME_HEADER_PX + 900,
      },
      {
        screenId: 'mobile',
        x: positions.get('mobile')!.x,
        y: positions.get('mobile')!.y,
        width: 390,
        height: DESIGN_FRAME_HEADER_PX + 844,
      },
      {
        screenId: 'tablet',
        x: positions.get('tablet')!.x,
        y: positions.get('tablet')!.y,
        width: 768,
        height: DESIGN_FRAME_HEADER_PX + 1024,
      },
      {
        screenId: 'desktop-2',
        x: positions.get('desktop-2')!.x,
        y: positions.get('desktop-2')!.y,
        width: 1440,
        height: DESIGN_FRAME_HEADER_PX + 900,
      },
    ]
    for (let i = 0; i < bounds.length; i += 1) {
      for (let j = i + 1; j < bounds.length; j += 1) {
        expect(overlaps(bounds[i]!, bounds[j]!)).toBe(false)
      }
    }
  })

  it('keeps stored positions and lets the device preference resize the frame', () => {
    const bounds = resolveFrameBounds([
      screen({ id: 'stored', position: { x: 500, y: 700 }, device: 'mobile' }),
      screen({ id: 'fresh' }),
    ])

    const stored = bounds.find((b) => b.screenId === 'stored')!
    expect(stored.x).toBe(500)
    expect(stored.y).toBe(700)
    expect(stored.width).toBe(DESIGN_DEVICE_VIEWPORTS.mobile.width)
    expect(stored.height).toBe(DESIGN_FRAME_HEADER_PX + DESIGN_DEVICE_VIEWPORTS.mobile.height)

    const fresh = bounds.find((b) => b.screenId === 'fresh')!
    expect(fresh.width).toBe(1440)
    expect(fresh.height).toBe(DESIGN_FRAME_HEADER_PX + 900)
  })

  it('resolves the viewport device-first and classifies stored viewports', () => {
    expect(
      resolveScreenViewport(screen({ device: 'tablet', viewport: { width: 390, height: 844 } })),
    ).toEqual(DESIGN_DEVICE_VIEWPORTS.tablet)
    expect(resolveScreenViewport(screen({ viewport: { width: 390, height: 844 } }))).toEqual({
      width: 390,
      height: 844,
    })
    expect(deviceForViewport({ width: 390, height: 844 })).toBe('mobile')
    expect(deviceForViewport({ width: 768, height: 1024 })).toBe('tablet')
    expect(deviceForViewport({ width: 1440, height: 900 })).toBe('desktop')
  })
})

describe('single-row arrangement (R38.36.2)', () => {
  it('arranges 3, 8, and 20 frames in exactly one row: same Y, cumulative X, no overlap', () => {
    for (const count of [3, 8, 20]) {
      const widths = [1440, 390, 768]
      const frames = Array.from({ length: count }, (_, i) => ({
        id: `f${i}`,
        width: widths[i % widths.length]!,
        height: 600 + (i % 5) * 431,
      }))
      const positions = computeInitialPositions(frames)
      let expectedX = DESIGN_CANVAS_PADDING_PX
      const bounds: FrameBounds[] = []
      for (const frame of frames) {
        const position = positions.get(frame.id)!
        expect(position).toEqual({ x: expectedX, y: DESIGN_CANVAS_PADDING_PX })
        bounds.push({
          screenId: frame.id,
          x: position.x,
          y: position.y,
          width: frame.width,
          height: DESIGN_FRAME_HEADER_PX + frame.height,
        })
        expectedX += frame.width + DESIGN_FRAME_GROUP_GAP_PX
      }
      expect(hasOverlappingFrames(bounds)).toBe(false)
    }
  })

  it('uses the variant gap only between consecutive variants of the same screen', () => {
    const positions = computeInitialPositions([
      { id: 'home-desktop', width: 1440, height: 900, groupKey: 'Home' },
      { id: 'home-mobile', width: 390, height: 844, groupKey: 'Home' },
      { id: 'catalog', width: 1440, height: 900, groupKey: 'Catalog' },
    ])
    expect(positions.get('home-mobile')!.x).toBe(
      DESIGN_CANVAS_PADDING_PX + 1440 + DESIGN_FRAME_VARIANT_GAP_PX,
    )
    expect(positions.get('catalog')!.x).toBe(
      DESIGN_CANVAS_PADDING_PX +
        1440 +
        DESIGN_FRAME_VARIANT_GAP_PX +
        390 +
        DESIGN_FRAME_GROUP_GAP_PX,
    )
    expect(DESIGN_FRAME_VARIANT_GAP_PX).toBeGreaterThanOrEqual(64)
    expect(DESIGN_FRAME_VARIANT_GAP_PX).toBeLessThanOrEqual(96)
    expect(DESIGN_FRAME_GROUP_GAP_PX).toBeGreaterThanOrEqual(120)
    expect(DESIGN_FRAME_GROUP_GAP_PX).toBeLessThanOrEqual(180)
  })

  it('identifies only the exact superseded wrapped layout as obsolete automatic placement', () => {
    const wrappedY = DESIGN_CANVAS_PADDING_PX + DESIGN_FRAME_HEADER_PX + 900 + 160
    const wrappedPositions = [
      { x: DESIGN_CANVAS_PADDING_PX, y: DESIGN_CANVAS_PADDING_PX },
      { x: DESIGN_CANVAS_PADDING_PX + 1440 + 88, y: DESIGN_CANVAS_PADDING_PX },
      { x: DESIGN_CANVAS_PADDING_PX, y: wrappedY },
      { x: DESIGN_CANVAS_PADDING_PX + 1440 + 88, y: wrappedY },
    ]
    const screens = wrappedPositions.map((position, i) =>
      screen({ id: `screen_${i + 1}`, position }),
    )
    expect(isObsoleteWrappedLayout(screens)).toBe(true)

    const tampered = screens.map((s, i) =>
      i === 2 ? { ...s, position: { x: 500, y: wrappedY } } : s,
    )
    expect(isObsoleteWrappedLayout(tampered)).toBe(false)

    const singleRow = [0, 1].map((i) =>
      screen({
        id: `row_${i}`,
        position: {
          x: DESIGN_CANVAS_PADDING_PX + i * (1440 + 88),
          y: DESIGN_CANVAS_PADDING_PX,
        },
      }),
    )
    expect(isObsoleteWrappedLayout(singleRow)).toBe(false)
    expect(isObsoleteWrappedLayout([])).toBe(false)
  })
})

describe('display sizes, overlap detection, and legacy seed layouts (R38.35.1)', () => {
  it('uses actual display sizes over viewport sizes in bounds', () => {
    const displaySizes = new Map([
      ['screen_1', { width: 1440, height: 2600 }],
      ['screen_2', { width: 390, height: 1700 }],
    ])
    const bounds = resolveFrameBounds(
      [screen({ id: 'screen_1' }), screen({ id: 'screen_2' })],
      displaySizes,
    )
    expect(bounds[0]).toMatchObject({
      width: 1440,
      height: DESIGN_FRAME_HEADER_PX + 2600,
    })
    expect(bounds[1]).toMatchObject({
      width: 390,
      height: DESIGN_FRAME_HEADER_PX + 1700,
    })
    // Second frame sits beside the first using its DISPLAY width +
    // the variant gap (both screens share the default name, so they
    // count as variants of one screen).
    expect(bounds[1]!.x).toBe(DESIGN_CANVAS_PADDING_PX + 1440 + DESIGN_FRAME_VARIANT_GAP_PX)
  })

  it('detects overlap and treats merely touching edges as adjacent', () => {
    const a: FrameBounds = { screenId: 'a', x: 0, y: 0, width: 100, height: 100 }
    const touching: FrameBounds = { screenId: 'b', x: 100, y: 0, width: 100, height: 100 }
    const overlapping: FrameBounds = { screenId: 'c', x: 99, y: 0, width: 100, height: 100 }
    expect(hasOverlappingFrames([a, touching])).toBe(false)
    expect(hasOverlappingFrames([a, overlapping])).toBe(true)
    expect(hasOverlappingFrames([a])).toBe(false)
    expect(hasOverlappingFrames([])).toBe(false)
  })

  it('recognises only the exact legacy seed grid as an automatic layout', () => {
    const seeded = [0, 1, 2, 3].map((i) =>
      screen({
        id: `screen_${i + 1}`,
        position: {
          x: (i % 3) * DESIGN_LEGACY_SEED_COLUMN_STEP_PX,
          y: Math.floor(i / 3) * DESIGN_LEGACY_SEED_ROW_STEP_PX,
        },
      }),
    )
    expect(isLegacySeedLayout(seeded)).toBe(true)

    const shifted = seeded.map((s, i) =>
      i === 3 ? { ...s, position: { x: 1, y: s.position!.y } } : s,
    )
    expect(isLegacySeedLayout(shifted)).toBe(false)
    expect(isLegacySeedLayout([screen({ id: 'screen_1' })])).toBe(false)
    expect(isLegacySeedLayout([])).toBe(false)
  })

  it('counter-scales labels so they stay readable at low zoom (toolbar is screen-space, R38.36.3 §5)', () => {
    expect(labelScaleForZoom(0.25)).toBe(3)
    expect(labelScaleForZoom(0.5)).toBe(2)
    expect(labelScaleForZoom(1)).toBe(1)
    expect(labelScaleForZoom(2)).toBe(1)
    expect(labelScaleForZoom(0)).toBe(1)
  })

  it('keeps header text at its previous net screen size in the screen-space overlay (no fit-zoom inflation)', () => {
    // Net screen size parity with the old in-layer header:
    // world × labelScale × zoom. At fit zoom it must stay 1×, never 3×.
    expect(headerScaleForZoom(0.25)).toBe(1)
    expect(headerScaleForZoom(0.5)).toBe(1)
    expect(headerScaleForZoom(1)).toBe(1)
    expect(headerScaleForZoom(2)).toBe(2)
    expect(headerScaleForZoom(4)).toBe(3)
    expect(headerScaleForZoom(0)).toBe(1)
  })

  it('projects frame bounds into screen space for overlays (R38.36.3 §5)', () => {
    const bound: FrameBounds = { screenId: 'a', x: 96, y: 96, width: 1440, height: 928 }
    expect(screenRectForFrame(bound, { zoom: 0.5, pan: { x: -100, y: 40 } })).toEqual({
      x: -52,
      y: 88,
      width: 720,
      height: 464,
    })
    // Dragging is just a different bound: the rect follows exactly.
    expect(screenRectForFrame({ ...bound, x: 196 }, { zoom: 1, pan: { x: 0, y: 0 } }).x).toBe(196)
  })

  it('culls overlays whose frame is fully outside the viewport (R38.36.3 §5)', () => {
    const viewport = { width: 1200, height: 800 }
    const onScreen = { x: -52, y: 88, width: 720, height: 464 }
    expect(screenRectIntersectsViewport(onScreen, viewport)).toBe(true)
    // Panned fully offscreen left: no floating label/toolbar remains.
    expect(screenRectIntersectsViewport({ ...onScreen, x: -721 }, viewport)).toBe(false)
    expect(screenRectIntersectsViewport({ ...onScreen, y: 801 }, viewport)).toBe(false)
    expect(screenRectIntersectsViewport({ ...onScreen, x: 1200 }, viewport)).toBe(false)
    // Unmeasured viewport (before first layout) never culls.
    expect(screenRectIntersectsViewport(onScreen, { width: 0, height: 0 })).toBe(true)
  })
})

describe('the on-screen part of a frame', () => {
  const phone = { width: 390, height: 740 }
  const least = { width: 160, height: 96 }

  it('is the whole frame when it fits and only the visible side when it is cut off', () => {
    expect(visiblePartOfFrame({ x: 10, y: 300, width: 360, height: 225 }, phone, least)).toEqual({
      x: 0,
      y: 0,
      width: 360,
      height: 225,
    })
    // Zoomed in, the frame reaches past the right and bottom edge.
    expect(visiblePartOfFrame({ x: 96, y: 124, width: 1440, height: 900 }, phone, least)).toEqual({
      x: 0,
      y: 0,
      width: 294,
      height: 616,
    })
    // Panned to the left, its visible side starts inside the frame.
    expect(visiblePartOfFrame({ x: -183, y: 300, width: 360, height: 225 }, phone, least)).toEqual({
      x: 183,
      y: 0,
      width: 177,
      height: 225,
    })
  })

  it('stays inside a frame that is leaving the screen instead of being squeezed', () => {
    const left = visiblePartOfFrame({ x: -340, y: 300, width: 360, height: 225 }, phone, least)
    expect(left).toMatchObject({ x: 200, width: 160 })
    const right = visiblePartOfFrame({ x: 380, y: 300, width: 360, height: 225 }, phone, least)
    expect(right).toMatchObject({ x: 0, width: 160 })
    const tiny = visiblePartOfFrame({ x: 0, y: 0, width: 90, height: 60 }, phone, least)
    expect(tiny).toEqual({ x: 0, y: 0, width: 90, height: 60 })
  })

  it('is the whole frame before the canvas has been measured', () => {
    const rect = { x: -50, y: 20, width: 360, height: 225 }
    expect(visiblePartOfFrame(rect, { width: 0, height: 0 }, least)).toEqual({
      x: 0,
      y: 0,
      width: 360,
      height: 225,
    })
  })
})

describe('fit, focus, and zoom math', () => {
  const bounds: FrameBounds[] = [
    { screenId: 'a', x: 96, y: 96, width: 1440, height: 928 },
    { screenId: 'b', x: 1592, y: 96, width: 390, height: 872 },
  ]
  const available = { width: 1600, height: 1000 }

  it('fits every frame inside the visible canvas', () => {
    const view = computeFitView(bounds, available)
    for (const bound of bounds) {
      const left = bound.x * view.zoom + view.pan.x
      const top = bound.y * view.zoom + view.pan.y
      const right = left + bound.width * view.zoom
      const bottom = top + bound.height * view.zoom
      expect(left).toBeGreaterThanOrEqual(0)
      expect(top).toBeGreaterThanOrEqual(0)
      expect(right).toBeLessThanOrEqual(available.width)
      expect(bottom).toBeLessThanOrEqual(available.height)
    }
  })

  it('fits an empty canvas at identity view', () => {
    expect(computeFitView([], available)).toEqual({ zoom: 1, pan: { x: 0, y: 0 } })
  })

  it('focuses a frame centred without moving it and caps zoom-in', () => {
    const target = bounds[1]!
    const view = computeFocusView(target, available)
    const centreX = (target.x + target.width / 2) * view.zoom + view.pan.x
    const centreY = (target.y + target.height / 2) * view.zoom + view.pan.y
    expect(centreX).toBeCloseTo(available.width / 2)
    expect(centreY).toBeCloseTo(available.height / 2)
    expect(view.zoom).toBeLessThanOrEqual(1.25)
  })

  it('keeps the content point under the pointer fixed while zooming', () => {
    const view = { zoom: 0.5, pan: { x: 120, y: -40 } }
    const point = { x: 640, y: 380 }
    const contentX = (point.x - view.pan.x) / view.zoom
    const contentY = (point.y - view.pan.y) / view.zoom

    const zoomed = zoomAtPoint(view, point, 1.25)
    expect(contentX * zoomed.zoom + zoomed.pan.x).toBeCloseTo(point.x)
    expect(contentY * zoomed.zoom + zoomed.pan.y).toBeCloseTo(point.y)
    expect(zoomed.zoom).toBe(1.25)

    // Zoom requests are clamped to the canonical limits.
    expect(zoomAtPoint(view, point, 99).zoom).toBe(2)
    expect(zoomAtPoint(view, point, 0.001).zoom).toBe(DESIGN_CANVAS_MIN_ZOOM)
  })

  it('converts screen drag deltas at any zoom level', () => {
    expect(screenDeltaToCanvas({ x: 100, y: -50 }, 0.5)).toEqual({ x: 200, y: -100 })
    expect(screenDeltaToCanvas({ x: 100, y: -50 }, 2)).toEqual({ x: 50, y: -25 })
    expect(screenDeltaToCanvas({ x: 10, y: 10 }, 0)).toEqual({ x: 10, y: 10 })
    expect(clampZoom(0)).toBe(DESIGN_CANVAS_MIN_ZOOM)
    expect(clampZoom(3)).toBe(2)
  })
})

describe('arrange viewport recovery (R38.37 §2)', () => {
  const available = { width: 1200, height: 800 }

  function arrangedBounds(count: number): FrameBounds[] {
    const widths = [1440, 390, 768]
    const heights = [900, 844, 1024]
    const frames = Array.from({ length: count }, (_, i) => ({
      id: `f${i}`,
      width: widths[i % widths.length]!,
      height: heights[i % heights.length]!,
    }))
    const positions = computeInitialPositions(frames)
    return frames.map((frame) => ({
      screenId: frame.id,
      x: positions.get(frame.id)!.x,
      y: positions.get(frame.id)!.y,
      width: frame.width,
      height: DESIGN_FRAME_HEADER_PX + frame.height,
    }))
  }

  it('keeps the selected frame fully visible after arranging a large row, at readable zoom', () => {
    const bounds = arrangedBounds(20)
    // Single continuous row, same top edge.
    expect(new Set(bounds.map((b) => b.y)).size).toBe(1)
    const view = computeArrangeView(bounds, available, 'f19')
    const rect = screenRectForFrame(bounds[19]!, view)
    expect(rect.x).toBeGreaterThanOrEqual(0)
    expect(rect.y).toBeGreaterThanOrEqual(0)
    expect(rect.x + rect.width).toBeLessThanOrEqual(available.width)
    expect(rect.y + rect.height).toBeLessThanOrEqual(available.height)
    // Focused, not fit-all: a 20-frame row must not shrink to min zoom.
    expect(view.zoom).toBeGreaterThan(DESIGN_CANVAS_MIN_ZOOM)
    expect(view.zoom).toBeLessThanOrEqual(1.25)
  })

  it('fits every frame of the largest design inside the canvas', () => {
    const frames = Array.from({ length: DESIGN_MAX_SCREENS }, (_, i) => ({
      id: `f${i}`,
      width: 1440,
      height: 900,
    }))
    const positions = computeInitialPositions(frames)
    const bounds = frames.map((frame) => ({
      screenId: frame.id,
      x: positions.get(frame.id)!.x,
      y: positions.get(frame.id)!.y,
      width: frame.width,
      height: DESIGN_FRAME_HEADER_PX + frame.height,
    }))
    const view = computeFitView(bounds, available)

    for (const frame of bounds) {
      const rect = screenRectForFrame(frame, view)
      expect(rect.x).toBeGreaterThanOrEqual(0)
      expect(rect.x + rect.width).toBeLessThanOrEqual(available.width)
    }
  })

  it('anchors near the row beginning at zoom 1 when nothing is selected', () => {
    const bounds = arrangedBounds(3)
    const view = computeArrangeView(bounds, available, null)
    expect(view).toEqual({
      zoom: 1,
      pan: {
        x: DESIGN_CANVAS_PADDING_PX - bounds[0]!.x,
        y: DESIGN_CANVAS_PADDING_PX - bounds[0]!.y,
      },
    })
    const rect = screenRectForFrame(bounds[0]!, view)
    expect(rect.x).toBe(DESIGN_CANVAS_PADDING_PX)
    expect(rect.y).toBe(DESIGN_CANVAS_PADDING_PX)
  })

  it('falls back to the row beginning for unknown selection or unmeasured viewport', () => {
    const bounds = arrangedBounds(3)
    expect(computeArrangeView(bounds, available, 'missing')).toEqual(
      computeArrangeView(bounds, available, null),
    )
    // No measured size yet (mount-time auto-correction): still recoverable.
    expect(computeArrangeView(bounds, { width: 0, height: 0 }, 'f2')).toEqual({
      zoom: 1,
      pan: {
        x: DESIGN_CANVAS_PADDING_PX - bounds[2]!.x,
        y: DESIGN_CANVAS_PADDING_PX - bounds[2]!.y,
      },
    })
    expect(computeArrangeView([], available, 'f0')).toEqual({ zoom: 1, pan: { x: 0, y: 0 } })
  })

  it('arrangement overrides move frames layout-only: same ids, sizes, and one row', () => {
    const screens = [
      screen({ id: 'a', position: { x: 50000, y: -30000 } }),
      screen({ id: 'b', position: { x: -9000, y: 12345 }, viewport: { width: 390, height: 844 } }),
    ]
    const positions = computeInitialPositions(
      screens.map((s) => ({ id: s.id, width: s.viewport.width, height: s.viewport.height })),
    )
    const bounds = resolveFrameBounds(screens, undefined, positions)
    expect(bounds.map((b) => b.screenId)).toEqual(['a', 'b'])
    expect(bounds.map((b) => b.width)).toEqual([1440, 390])
    expect(bounds[0]!.y).toBe(bounds[1]!.y)
    expect(bounds[1]!.x).toBe(bounds[0]!.x + 1440 + DESIGN_FRAME_GROUP_GAP_PX)
    expect(hasOverlappingFrames(bounds)).toBe(false)
  })
})

describe('wheel gesture classification (pan xor zoom)', () => {
  const cases: Array<{
    event: Parameters<typeof classifyWheelGesture>[0]
    expected: 'pan' | 'zoom'
    label: string
  }> = [
    {
      label: 'pinch / ctrl+wheel zooms',
      event: { deltaX: 0, deltaY: -12, deltaMode: 0, ctrlKey: true },
      expected: 'zoom',
    },
    {
      label: 'cmd+wheel zooms',
      event: { deltaX: 0, deltaY: -12, deltaMode: 0, metaKey: true },
      expected: 'zoom',
    },
    {
      label: 'fractional trackpad scroll pans',
      event: { deltaX: 0, deltaY: 12.5, deltaMode: 0 },
      expected: 'pan',
    },
    {
      label: 'discrete mouse notch pans (ordinary scroll never zooms)',
      event: { deltaX: 0, deltaY: 120, deltaMode: 0 },
      expected: 'pan',
    },
    {
      label: 'negative mouse notch pans',
      event: { deltaX: 0, deltaY: -120, deltaMode: 0 },
      expected: 'pan',
    },
    {
      label: 'small integer micro-step pans',
      event: { deltaX: 0, deltaY: 10, deltaMode: 0 },
      expected: 'pan',
    },
    {
      label: 'horizontal scroll pans',
      event: { deltaX: 40, deltaY: 4, deltaMode: 0 },
      expected: 'pan',
    },
    {
      label: 'pure horizontal pans',
      event: { deltaX: -30, deltaY: 0, deltaMode: 0 },
      expected: 'pan',
    },
    {
      label: 'diagonal two-finger scroll pans on both axes',
      event: { deltaX: 30, deltaY: 40, deltaMode: 0 },
      expected: 'pan',
    },
    {
      label: 'line-mode mouse wheel pans',
      event: { deltaX: 0, deltaY: 3, deltaMode: 1 },
      expected: 'pan',
    },
    {
      label: 'line-mode horizontal pans',
      event: { deltaX: 3, deltaY: 0, deltaMode: 1 },
      expected: 'pan',
    },
    {
      label: 'page-mode mouse wheel pans',
      event: { deltaX: 0, deltaY: 1, deltaMode: 2 },
      expected: 'pan',
    },
  ]

  for (const { label, event, expected } of cases) {
    it(label, () => {
      expect(classifyWheelGesture(event)).toBe(expected)
    })
  }

  it('normalises line/page deltas to pixels', () => {
    expect(normalizeWheelDelta(3, 1, 800)).toBe(48)
    expect(normalizeWheelDelta(1, 2, 800)).toBe(800)
    expect(normalizeWheelDelta(12.5, 0, 800)).toBe(12.5)
  })
})
