import { describe, expect, it } from 'vitest'
import {
  ADAPTIVE_GRID_BASE_DOT_DIAMETER,
  ADAPTIVE_GRID_BASE_WORLD_SPACING,
  ADAPTIVE_GRID_MIN_DOT_DIAMETER,
  computeAdaptiveGridMetrics,
  positiveModulo,
  type AdaptiveGridMetrics,
} from '@/features/feature-canvas/domain/adaptive-grid'

function dominantSpacing(metrics: AdaptiveGridMetrics): number {
  return (
    metrics.screenSpacing +
    (metrics.majorScreenSpacing - metrics.screenSpacing) * metrics.transition
  )
}

function dominantDotDiameter(metrics: AdaptiveGridMetrics): number {
  return metrics.dotDiameter + (metrics.majorDotDiameter - metrics.dotDiameter) * metrics.transition
}

describe('adaptive canvas grid policy (R38.42)', () => {
  it('returns finite, positive metrics across the supported zoom range', () => {
    for (const zoom of [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2]) {
      const metrics = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom })
      for (const value of [
        metrics.level,
        metrics.worldSpacing,
        metrics.screenSpacing,
        metrics.majorWorldSpacing,
        metrics.majorScreenSpacing,
        metrics.dotDiameter,
        metrics.majorDotDiameter,
        metrics.minorOpacity,
        metrics.transition,
        metrics.offsetX,
        metrics.offsetY,
      ]) {
        expect(Number.isFinite(value)).toBe(true)
      }
      expect(metrics.screenSpacing).toBeGreaterThan(0)
      expect(metrics.majorScreenSpacing).toBeCloseTo(metrics.screenSpacing * 2)
      expect(metrics.dotDiameter).toBeGreaterThanOrEqual(ADAPTIVE_GRID_MIN_DOT_DIAMETER)
      expect(metrics.majorDotDiameter).toBeGreaterThanOrEqual(metrics.dotDiameter)
      expect(metrics.minorOpacity).toBeGreaterThanOrEqual(0)
      expect(metrics.minorOpacity).toBeLessThanOrEqual(1)
    }
  })

  it('keeps normal density at 100% and coarsens instead of shrinking at low zoom', () => {
    const normal = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: 1 })
    expect(normal.level).toBe(0)
    expect(normal.worldSpacing).toBe(ADAPTIVE_GRID_BASE_WORLD_SPACING)
    expect(normal.screenSpacing).toBe(20)
    expect(normal.dotDiameter).toBeCloseTo(ADAPTIVE_GRID_BASE_DOT_DIAMETER)
    expect(normal.transition).toBe(0)
    expect(normal.minorOpacity).toBe(1)

    const half = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: 0.5 })
    expect(half.level).toBe(1)
    expect(half.worldSpacing).toBe(40)
    expect(half.screenSpacing).toBe(20)
    expect(half.dotDiameter).toBeCloseTo(ADAPTIVE_GRID_BASE_DOT_DIAMETER)

    const quarter = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: 0.25 })
    expect(quarter.level).toBe(2)
    expect(quarter.worldSpacing).toBe(80)
    expect(quarter.screenSpacing).toBe(20)
    expect(quarter.dotDiameter).toBeCloseTo(ADAPTIVE_GRID_BASE_DOT_DIAMETER)

    const tenth = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: 0.1 })
    expect(tenth.level).toBe(3)
    expect(tenth.screenSpacing).toBeGreaterThanOrEqual(14)
    expect(tenth.dotDiameter).toBeGreaterThanOrEqual(ADAPTIVE_GRID_MIN_DOT_DIAMETER)
  })

  it('interpolates minor opacity and major dot size through a transition', () => {
    const mid = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: 0.6 })
    expect(mid.level).toBe(0)
    expect(mid.screenSpacing).toBeCloseTo(12)
    expect(mid.transition).toBeCloseTo(0.5)
    expect(mid.minorOpacity).toBeCloseTo(0.5)
    expect(mid.majorDotDiameter).toBeGreaterThan(mid.dotDiameter)
    expect(mid.majorDotDiameter).toBeLessThan(mid.screenSpacing * 2 * 0.09)
  })

  it('is continuous across grid-level boundaries', () => {
    for (const boundary of [0.5, 0.25]) {
      const above = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: boundary + 0.0001 })
      const at = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: boundary })
      expect(at.level).toBe(above.level + 1)
      expect(dominantSpacing(above)).toBeCloseTo(dominantSpacing(at), 1)
      expect(dominantDotDiameter(above)).toBeCloseTo(dominantDotDiameter(at), 1)
      expect(above.minorOpacity).toBeLessThan(0.01)
      expect(at.minorOpacity).toBe(1)
    }
  })

  it('keeps every coarser level nested in the finer world grid', () => {
    const level0 = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: 1 })
    const level1 = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: 0.5 })
    const level2 = computeAdaptiveGridMetrics({ x: 0, y: 0, zoom: 0.25 })
    expect(level1.worldSpacing).toBe(level0.majorWorldSpacing)
    expect(level2.worldSpacing).toBe(level1.majorWorldSpacing)
    expect(level2.majorWorldSpacing).toBe(level1.majorWorldSpacing * 2)
  })

  it('anchors the pattern to the world origin for negative translations', () => {
    for (const viewport of [
      { x: -35, y: -15, zoom: 1 },
      { x: -123.5, y: 71, zoom: 0.5 },
      { x: 1000, y: -1000, zoom: 2 },
      { x: -0.5, y: -0.5, zoom: 0.25 },
    ]) {
      const metrics = computeAdaptiveGridMetrics(viewport)
      const tile = metrics.majorScreenSpacing
      expect(positiveModulo(metrics.offsetX + tile / 4 - viewport.x, tile)).toBeCloseTo(0)
      expect(positiveModulo(metrics.offsetY + tile / 4 - viewport.y, tile)).toBeCloseTo(0)
      expect(metrics.offsetX).toBeGreaterThanOrEqual(0)
      expect(metrics.offsetX).toBeLessThan(tile)
      expect(metrics.offsetY).toBeGreaterThanOrEqual(0)
      expect(metrics.offsetY).toBeLessThan(tile)
    }
  })
})
