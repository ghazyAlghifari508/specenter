import { describe, expect, it } from 'vitest'
import {
  boundDesignProvisional,
  DESIGN_PROGRESS_LIMITS,
  DesignProvisionalDocumentSchema,
  type DesignProvisionalScreen,
} from '@/features/design/domain/generation/provisional-design'

const updatedAt = '2026-12-25T00:00:00.000Z'

function screen(index: number, htmlSize = 120): DesignProvisionalScreen {
  return {
    id: `ds_screen_${index}`,
    name: `Screen ${index}`,
    description: 'A generated screen.',
    featureIds: [],
    acceptanceCriterionIds: [],
    screenType: 'application',
    viewport: { width: 1280, height: 800 },
    html: `<!DOCTYPE html><html><body>${'x'.repeat(htmlSize)}</body></html>`,
    device: 'desktop',
    createdAt: updatedAt,
    updatedAt,
  }
}

describe('provisional Design snapshot', () => {
  it('accepts only screens with non-empty validated HTML', () => {
    const valid = DesignProvisionalDocumentSchema.safeParse({
      screens: [screen(1)],
      totalScreens: 1,
      completedScreens: 1,
      updatedAt,
    })
    expect(valid.success).toBe(true)

    const invalid = DesignProvisionalDocumentSchema.safeParse({
      screens: [{ ...screen(1), html: '' }],
      totalScreens: 1,
      completedScreens: 1,
      updatedAt,
    })
    expect(invalid.success).toBe(false)
  })

  it('drops trailing screens to keep the snapshot bounded while preserving progress counts', () => {
    const screens = Array.from({ length: 8 }, (_, index) => screen(index + 1, 40_000))
    const bounded = boundDesignProvisional({
      screens,
      totalScreens: 8,
      completedScreens: 8,
      updatedAt,
    })
    if (!bounded) throw new Error('Expected a bounded Design snapshot.')
    expect(bounded.screens.length).toBeLessThan(8)
    expect(bounded.screens[0]?.id).toBe('ds_screen_1')
    expect(bounded.totalScreens).toBe(8)
    expect(bounded.completedScreens).toBe(8)
    expect(new TextEncoder().encode(JSON.stringify(bounded)).byteLength).toBeLessThanOrEqual(
      DESIGN_PROGRESS_LIMITS.maxSerializedBytes,
    )
  })

  it('returns null when no screen fits or none is present', () => {
    expect(
      boundDesignProvisional({ screens: [], totalScreens: 2, completedScreens: 0, updatedAt }),
    ).toBeNull()
    expect(
      boundDesignProvisional({
        screens: [screen(1, DESIGN_PROGRESS_LIMITS.maxSerializedBytes + 1_000)],
        totalScreens: 1,
        completedScreens: 1,
        updatedAt,
      }),
    ).toBeNull()
  })
})
