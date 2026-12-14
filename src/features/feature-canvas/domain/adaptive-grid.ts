/**
 * Shared adaptive dot-grid policy for every Specenter canvas (R38.42).
 *
 * The grid is a world-space hierarchical pattern: level `L` has a world spacing
 * of `BASE_WORLD_SPACING * 2^L`, so every coarser level is a subset of the
 * finer one. As the projected spacing shrinks, minor dots fade out while the
 * surviving major dots grow to the coarser level's natural size. All values
 * derive from the live viewport transform, never from content or storage.
 */

export interface CanvasGridViewport {
  x: number
  y: number
  zoom: number
}

export interface AdaptiveGridMetrics {
  /** Fine grid level being rendered (0 = base 20 world-unit grid). */
  level: number
  /** Fine level world spacing (`BASE * 2^level`). */
  worldSpacing: number
  /** Fine level projected spacing in screen pixels. */
  screenSpacing: number
  /** Coarse (major-dot) world spacing; always twice `worldSpacing`. */
  majorWorldSpacing: number
  /** Coarse (major-dot) projected spacing in screen pixels. */
  majorScreenSpacing: number
  /** Fine dot diameter in screen pixels. */
  dotDiameter: number
  /** Interpolated major-dot diameter in screen pixels. */
  majorDotDiameter: number
  /** Opacity of the minor dots (1 at the fine level, 0 at the coarse level). */
  minorOpacity: number
  /** Smoothed fine-to-coarse transition progress. */
  transition: number
  /** Screen-space pattern origin for the major tile. */
  offsetX: number
  offsetY: number
}

/** Base world spacing at level 0 (20px at 100% zoom). */
export const ADAPTIVE_GRID_BASE_WORLD_SPACING = 20
/** Base dot diameter at 100% zoom on level 0. */
export const ADAPTIVE_GRID_BASE_DOT_DIAMETER = 1.8
/** Projected fine spacing where the transition to the next level begins. */
export const ADAPTIVE_GRID_TRANSITION_START_PX = 14
/** Projected fine spacing where the coarser level is fully established. */
export const ADAPTIVE_GRID_TRANSITION_END_PX = 10
/** Every coarser level doubles the world spacing. */
export const ADAPTIVE_GRID_LEVEL_MULTIPLIER = 2
/** Prevent the fading fine dots from disappearing below a readable size. */
export const ADAPTIVE_GRID_MIN_DOT_DIAMETER = 0.9

const BASE_DOT_RATIO = ADAPTIVE_GRID_BASE_DOT_DIAMETER / ADAPTIVE_GRID_BASE_WORLD_SPACING

export function smoothstep(value: number): number {
  const clamped = Math.max(0, Math.min(1, value))
  return clamped * clamped * (3 - 2 * clamped)
}

export function positiveModulo(value: number, modulo: number): number {
  return ((value % modulo) + modulo) % modulo
}

/**
 * Grid metrics for the live viewport. Invalid or missing camera values fall
 * back to the 100% identity view so the background never divides by zero.
 */
export function computeAdaptiveGridMetrics(
  viewport: CanvasGridViewport | null | undefined,
): AdaptiveGridMetrics {
  const zoom = viewport && Number.isFinite(viewport.zoom) && viewport.zoom > 0 ? viewport.zoom : 1
  const x = viewport && Number.isFinite(viewport.x) ? viewport.x : 0
  const y = viewport && Number.isFinite(viewport.y) ? viewport.y : 0

  // level 0 for zoom >= 1; each halving of zoom advances one level.
  const level = Math.max(0, Math.floor(Math.log2(1 / zoom)))
  const worldSpacing = ADAPTIVE_GRID_BASE_WORLD_SPACING * ADAPTIVE_GRID_LEVEL_MULTIPLIER ** level
  const screenSpacing = worldSpacing * zoom

  const transition = smoothstep(
    (ADAPTIVE_GRID_TRANSITION_START_PX - screenSpacing) /
      (ADAPTIVE_GRID_TRANSITION_START_PX - ADAPTIVE_GRID_TRANSITION_END_PX),
  )

  const majorWorldSpacing = worldSpacing * ADAPTIVE_GRID_LEVEL_MULTIPLIER
  const majorScreenSpacing = majorWorldSpacing * zoom
  const dotDiameter = Math.max(ADAPTIVE_GRID_MIN_DOT_DIAMETER, screenSpacing * BASE_DOT_RATIO)
  const coarseDotDiameter = Math.max(
    ADAPTIVE_GRID_MIN_DOT_DIAMETER,
    majorScreenSpacing * BASE_DOT_RATIO,
  )
  const majorDotDiameter = dotDiameter + (coarseDotDiameter - dotDiameter) * transition
  const offsetX = positiveModulo(x - majorScreenSpacing / 4, majorScreenSpacing)
  const offsetY = positiveModulo(y - majorScreenSpacing / 4, majorScreenSpacing)

  return {
    level,
    worldSpacing,
    screenSpacing,
    majorWorldSpacing,
    majorScreenSpacing,
    dotDiameter,
    majorDotDiameter,
    minorOpacity: 1 - transition,
    transition,
    offsetX,
    offsetY,
  }
}
