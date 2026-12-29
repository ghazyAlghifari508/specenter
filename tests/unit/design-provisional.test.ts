import { describe, expect, it } from 'vitest'
import {
  boundDesignProvisional,
  DESIGN_PROGRESS_LIMITS,
  DesignProvisionalDocumentSchema,
  queueDesignFrames,
  reconcileDesignProvisional,
  settleDesignFrames,
  unfinishedDesignFrames,
  type DesignFrameStatus,
  type DesignPlannedFrame,
  type DesignProvisionalDocument,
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

function frame(index: number, status: DesignFrameStatus): DesignPlannedFrame {
  return {
    id: `ds_screen_${index}`,
    key: `screen-${index}`,
    name: `Screen ${index}`,
    description: 'A planned screen.',
    screenType: 'application',
    featureIds: [],
    acceptanceCriterionIds: [],
    interactions: [],
    device: 'desktop',
    viewport: { width: 1440, height: 900 },
    status,
    ...(status === 'failed' ? { attemptId: 'attempt_1', failure: 'timeout' as const } : {}),
  }
}

/** Screen 1 is ready, 2 failed and 3 is still being generated. */
function partialDraft(): DesignProvisionalDocument {
  return {
    screens: [screen(1)],
    frames: [frame(1, 'ready'), frame(2, 'failed'), frame(3, 'generating')],
    totalScreens: 3,
    completedScreens: 1,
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
    const screens = Array.from({ length: 8 }, (_, index) =>
      screen(index + 1, DESIGN_PROGRESS_LIMITS.maxSerializedBytes / 6),
    )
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
  it('keeps a plan whose frames have no content yet', () => {
    const planned: DesignProvisionalDocument = {
      screens: [],
      frames: [frame(1, 'queued'), frame(2, 'queued')],
      totalScreens: 2,
      completedScreens: 0,
      updatedAt,
    }
    expect(boundDesignProvisional(planned)?.frames?.map((entry) => entry.id)).toEqual([
      'ds_screen_1',
      'ds_screen_2',
    ])
  })
})

describe('Design frame lifecycle', () => {
  it('closes only the frames that were still waiting when the operation ended', () => {
    const settled = settleDesignFrames(partialDraft())
    expect(settled.frames?.map((entry) => entry.status)).toEqual(['ready', 'failed', 'cancelled'])
    expect(settled.screens).toHaveLength(1)
    expect(unfinishedDesignFrames(settled).map((entry) => entry.id)).toEqual([
      'ds_screen_2',
      'ds_screen_3',
    ])
  })

  it('queues only the requested frame and keeps its identity and dimensions', () => {
    const queued = queueDesignFrames(settleDesignFrames(partialDraft()), ['ds_screen_2'])
    expect(queued.frames?.map((entry) => entry.status)).toEqual(['ready', 'queued', 'cancelled'])
    expect(queued.frames?.[1]).toEqual(frame(2, 'queued'))
  })

  it('keeps the objects of unchanged frames when another frame becomes ready', () => {
    const previous = partialDraft()
    const incoming: DesignProvisionalDocument = {
      screens: [screen(1), screen(3)],
      frames: [frame(1, 'ready'), frame(2, 'failed'), frame(3, 'ready')],
      totalScreens: 3,
      completedScreens: 2,
      updatedAt: '2026-12-25T00:00:05.000Z',
    }
    const next = reconcileDesignProvisional(previous, incoming)
    expect(next.screens[0]).toBe(previous.screens[0])
    expect(next.frames?.[1]).toBe(previous.frames?.[1])
    expect(next.frames?.[2]?.status).toBe('ready')
    expect(reconcileDesignProvisional(next, structuredClone(next))).toBe(next)
  })

  it('ignores a snapshot that is older than the current one', () => {
    const current = { ...partialDraft(), updatedAt: '2026-12-25T00:00:05.000Z' }
    const late: DesignProvisionalDocument = {
      ...partialDraft(),
      screens: [],
      completedScreens: 0,
      updatedAt,
    }
    expect(reconcileDesignProvisional(current, late)).toBe(current)
  })
})
