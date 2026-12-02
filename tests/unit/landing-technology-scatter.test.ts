import { describe, expect, it } from 'vitest'
import {
  TECHNOLOGY_COPY_ZONE,
  TECHNOLOGY_SCATTER_ITEMS,
  TECHNOLOGY_SCATTER_ITEMS_COMPACT,
  TECHNOLOGY_STAGE_SAMPLES,
  scatterItemsFor,
  type TechnologyScatterItem,
} from '@/features/landing/data/technology-scatter'

/** Scroll progress samples: initial composition, mid-flight and fully scattered. */
const PROGRESS_SAMPLES = [0, 0.5, 1] as const
/** Sub-pixel slack so a 1px seam against the stage edge is not a clipping failure. */
const EDGE_TOLERANCE = 1
/** Marks are inset inside their tile, so a few px of tile overlap never hides a logo. */
const TILE_OVERLAP_TOLERANCE = 4

interface Point {
  x: number
  y: number
}

interface Rect {
  left: number
  right: number
  top: number
  bottom: number
}

interface OrientedTile {
  center: Point
  half: number
  /** Tile rotation in degrees, including the animated extra rotation. */
  rotation: number
}

function tileAt(
  item: TechnologyScatterItem,
  stage: { width: number; height: number },
  progress: number,
): OrientedTile {
  return {
    center: {
      x: (item.x / 100) * stage.width + item.scatterX * item.depth * progress,
      y: (item.y / 100) * stage.height + item.scatterY * item.depth * progress,
    },
    half: item.size / 2,
    rotation: item.rotation + item.scatterRotation * progress,
  }
}

/** Axis-aligned bounds of the rotated tile, used for clipping and copy-zone checks. */
function boundsOf(tile: OrientedTile): Rect {
  const radians = (tile.rotation * Math.PI) / 180
  const half = tile.half * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)))
  return {
    left: tile.center.x - half,
    right: tile.center.x + half,
    top: tile.center.y - half,
    bottom: tile.center.y + half,
  }
}

/** Radius of a square's shadow on an axis, which is all SAT needs for two squares. */
function projectionRadius(tile: OrientedTile, axis: number): number {
  const delta = (tile.rotation * Math.PI) / 180 - axis
  return tile.half * (Math.abs(Math.cos(delta)) + Math.abs(Math.sin(delta)))
}

/** Separating-axis test for two rotated squares: a real overlap, not the bounding box. */
function tilesOverlap(first: OrientedTile, second: OrientedTile): boolean {
  const gap = { x: second.center.x - first.center.x, y: second.center.y - first.center.y }
  const edgeAngles = [first.rotation, second.rotation].flatMap((degrees) => [
    (degrees * Math.PI) / 180,
    (degrees * Math.PI) / 180 + Math.PI / 2,
  ])
  for (const axis of edgeAngles) {
    const distance = Math.abs(gap.x * Math.cos(axis) + gap.y * Math.sin(axis))
    const radius = projectionRadius(first, axis) + projectionRadius(second, axis)
    if (distance - radius > TILE_OVERLAP_TOLERANCE) {
      return false
    }
  }
  return true
}

function rectOverlap(rect: Rect, other: Rect, tolerance: number): boolean {
  return (
    rect.left < other.right - tolerance &&
    other.left < rect.right - tolerance &&
    rect.top < other.bottom - tolerance &&
    other.top < rect.bottom - tolerance
  )
}

/** Relative luminance, used to decide which marks need a dark-mode variant. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map(
    (offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255,
  )
  const [red, green, blue] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!
}

function formatRect(rect: Rect): string {
  return `[${rect.left.toFixed(1)}, ${rect.right.toFixed(1)}] x [${rect.top.toFixed(1)}, ${rect.bottom.toFixed(1)}]`
}

describe('technology scatter composition', () => {
  it('keeps desktop coverage at 20-28 marks and the phone set at 10-16', () => {
    expect(TECHNOLOGY_SCATTER_ITEMS).toHaveLength(24)
    expect(TECHNOLOGY_SCATTER_ITEMS_COMPACT.length).toBeGreaterThanOrEqual(10)
    expect(TECHNOLOGY_SCATTER_ITEMS_COMPACT.length).toBeLessThanOrEqual(16)
  })

  it('uses unique ids and deliberately varied sizes, rotations and layers', () => {
    for (const items of [TECHNOLOGY_SCATTER_ITEMS, TECHNOLOGY_SCATTER_ITEMS_COMPACT]) {
      const ids = items.map((item) => item.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(new Set(items.map((item) => item.size)).size).toBeGreaterThanOrEqual(3)
      expect(new Set(items.map((item) => item.depth)).size).toBeGreaterThanOrEqual(3)
      expect(new Set(items.map((item) => item.rotation)).size).toBeGreaterThanOrEqual(6)

      for (const item of items) {
        expect(Number.isFinite(item.x)).toBe(true)
        expect(Number.isFinite(item.y)).toBe(true)
        expect(item.x).toBeGreaterThan(0)
        expect(item.x).toBeLessThan(100)
        expect(item.y).toBeGreaterThan(0)
        expect(item.y).toBeLessThan(100)
        expect(Math.abs(item.rotation)).toBeLessThanOrEqual(10)
        expect(Math.abs(item.scatterRotation)).toBeLessThanOrEqual(8)
        expect(item.depth).toBeGreaterThan(0)
        expect(item.depth).toBeLessThanOrEqual(1)
        expect(Math.abs(item.scatterX)).toBeLessThanOrEqual(100)
        expect(Math.abs(item.scatterY)).toBeLessThanOrEqual(140)
        expect(item.name.trim().length).toBeGreaterThan(0)
        expect(item.brandColor).toMatch(/^#[0-9A-Fa-f]{6}$/)
      }
    }
  })

  it('keeps every tile visible, clear of the copy zone and clear of its neighbours', () => {
    const violations: string[] = []

    for (const stage of TECHNOLOGY_STAGE_SAMPLES) {
      const items = scatterItemsFor(stage.composition)
      const zone = TECHNOLOGY_COPY_ZONE[stage.composition]
      const copyRect: Rect = {
        left: (zone.left / 100) * stage.width,
        right: (zone.right / 100) * stage.width,
        top: (zone.top / 100) * stage.height,
        bottom: (zone.bottom / 100) * stage.height,
      }

      for (const progress of PROGRESS_SAMPLES) {
        const placed = items.map((item) => ({ item, tile: tileAt(item, stage, progress) }))

        for (const { item, tile } of placed) {
          const bounds = boundsOf(tile)
          const where = `${stage.id} "${item.id}" @${progress} ${formatRect(bounds)}`
          if (bounds.left < -EDGE_TOLERANCE || bounds.top < -EDGE_TOLERANCE) {
            violations.push(`${where} clips the stage edge`)
          }
          if (
            bounds.right > stage.width + EDGE_TOLERANCE ||
            bounds.bottom > stage.height + EDGE_TOLERANCE
          ) {
            violations.push(`${where} leaves the ${stage.width}x${stage.height} stage`)
          }
          if (rectOverlap(bounds, copyRect, EDGE_TOLERANCE)) {
            violations.push(`${where} enters the copy zone ${formatRect(copyRect)}`)
          }
        }

        for (let first = 0; first < placed.length; first += 1) {
          for (let second = first + 1; second < placed.length; second += 1) {
            const a = placed[first]!
            const b = placed[second]!
            if (tilesOverlap(a.tile, b.tile)) {
              violations.push(`${stage.id} @${progress} "${a.item.id}" overlaps "${b.item.id}"`)
            }
          }
        }
      }
    }

    expect(violations.join('\n')).toBe('')
  })

  it('scatters outward: every displacement points away from the copy', () => {
    for (const item of TECHNOLOGY_SCATTER_ITEMS) {
      if (item.x < 50) {
        expect(item.scatterX, `${item.id} should drift left`).toBeLessThanOrEqual(0)
      } else {
        expect(item.scatterX, `${item.id} should drift right`).toBeGreaterThanOrEqual(0)
      }
      if (item.y < 50) {
        expect(item.scatterY, `${item.id} should drift up`).toBeLessThanOrEqual(0)
      } else {
        expect(item.scatterY, `${item.id} should drift down`).toBeGreaterThanOrEqual(0)
      }
    }

    const moving = TECHNOLOGY_SCATTER_ITEMS.filter(
      (item) => Math.abs(item.scatterX) > 0 && Math.abs(item.scatterY) > 0,
    )
    expect(moving.length).toBeGreaterThanOrEqual(12)
  })

  it('gives foreground tiles a longer travel than background tiles', () => {
    const travel = (item: TechnologyScatterItem) =>
      Math.hypot(item.scatterX, item.scatterY) * item.depth
    const foreground = TECHNOLOGY_SCATTER_ITEMS.filter((item) => item.depth >= 0.8)
    const background = TECHNOLOGY_SCATTER_ITEMS.filter((item) => item.depth <= 0.5)
    const shortestForeground = Math.min(...foreground.map(travel))
    const longestBackground = Math.max(...background.map(travel))
    expect(foreground.length).toBeGreaterThanOrEqual(4)
    expect(background.length).toBeGreaterThanOrEqual(4)
    expect(shortestForeground).toBeGreaterThan(longestBackground)
  })

  it('ships monochrome marks with a dark-mode variant and leaves colour marks alone', () => {
    for (const items of [TECHNOLOGY_SCATTER_ITEMS, TECHNOLOGY_SCATTER_ITEMS_COMPACT]) {
      for (const item of items) {
        const needsLightVariant = luminance(item.brandColor) < 0.06
        expect(Boolean(item.brandColorDark), `${item.id} dark-mode variant`).toBe(needsLightVariant)
      }
    }
  })
})
