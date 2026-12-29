import { z } from 'zod'
import { DesignScreenSchema, DesignViewportSchema, DesignDeviceSchema } from '@/schemas/design'

/**
 * Bounded provisional Design snapshot persisted while the durable multi-call
 * worker generates screens: the planned frames with their individual states,
 * plus the screens whose HTML passed the canonical safety validator. Only the
 * worker writes it: the user's changes are kept apart (`draft-changes.ts`), and
 * canonical Design state, layout and history are never written from it.
 */
export const DESIGN_PROGRESS_LIMITS = {
  maxScreens: 8,
  // Above the canonical total HTML limit, so a set that can be accepted is
  // never cut while it is a draft.
  maxSerializedBytes: 1_600_000,
} as const

export const DesignProvisionalScreenSchema = DesignScreenSchema.extend({
  html: z.string().min(1),
})
export type DesignProvisionalScreen = z.infer<typeof DesignProvisionalScreenSchema>

export const DesignFrameStatusSchema = z.enum([
  'queued',
  'generating',
  'validating',
  'ready',
  'failed',
  'cancelled',
])
export type DesignFrameStatus = z.infer<typeof DesignFrameStatusSchema>

/** Sanitized cause of a failed frame; provider details stay in server logs. */
export const DesignFrameFailureSchema = z.enum([
  'invalid-output',
  'timeout',
  'provider',
  'configuration',
])
export type DesignFrameFailure = z.infer<typeof DesignFrameFailureSchema>

/**
 * One planned frame. `id` is the canonical screen id from registration onward,
 * so a placeholder, its preview, a retry and the accepted screen are one frame.
 */
export const DesignPlannedFrameSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1).max(60),
  name: z.string().min(1).max(120),
  description: z.string().max(600),
  screenType: z.string().min(1).max(60),
  featureIds: z.array(z.string()).max(50),
  acceptanceCriterionIds: z.array(z.string()).max(50),
  interactions: z.array(z.string()).max(20),
  device: DesignDeviceSchema,
  viewport: DesignViewportSchema,
  status: DesignFrameStatusSchema,
  /** Identity of the provider attempt that last changed this frame. */
  attemptId: z.string().min(1).optional(),
  failure: DesignFrameFailureSchema.optional(),
})
export type DesignPlannedFrame = z.infer<typeof DesignPlannedFrameSchema>

export const DesignProvisionalDocumentSchema = z.object({
  screens: z.array(DesignProvisionalScreenSchema).max(DESIGN_PROGRESS_LIMITS.maxScreens),
  /** Every planned frame in canvas order. Absent only in older snapshots. */
  frames: z.array(DesignPlannedFrameSchema).max(DESIGN_PROGRESS_LIMITS.maxScreens).optional(),
  /** Cross-screen direction of the plan, reused when a frame is retried. */
  sharedVisualDirection: z.string().max(1_500).optional(),
  totalScreens: z.number().int().min(1).max(50),
  completedScreens: z.number().int().min(0).max(50),
  updatedAt: z.string().min(1),
})
export type DesignProvisionalDocument = z.infer<typeof DesignProvisionalDocumentSchema>

/** Keeps the persisted preview bounded by dropping trailing screens first. */
export function boundDesignProvisional(
  document: DesignProvisionalDocument,
): DesignProvisionalDocument | null {
  const hasPlan = (document.frames?.length ?? 0) > 0
  let screens = document.screens.slice(0, DESIGN_PROGRESS_LIMITS.maxScreens)
  for (;;) {
    if (screens.length === 0 && !hasPlan) return null
    const candidate: DesignProvisionalDocument = { ...document, screens }
    const bytes = new TextEncoder().encode(JSON.stringify(candidate)).byteLength
    if (bytes <= DESIGN_PROGRESS_LIMITS.maxSerializedBytes) return candidate
    if (screens.length === 0) return null
    screens = screens.slice(0, -1)
  }
}

export function isDesignFramePending(status: DesignFrameStatus): boolean {
  return status === 'queued' || status === 'generating' || status === 'validating'
}

/**
 * Closes frames that were still waiting when their operation ended, so a stopped
 * or interrupted generation never keeps a frame loading.
 */
export function settleDesignFrames(document: DesignProvisionalDocument): DesignProvisionalDocument {
  if (!document.frames?.some((frame) => isDesignFramePending(frame.status))) return document
  return {
    ...document,
    frames: document.frames.map((frame) =>
      isDesignFramePending(frame.status) ? { ...frame, status: 'cancelled' } : frame,
    ),
  }
}

/** Planned frames without valid content, in canvas order. */
export function unfinishedDesignFrames(document: DesignProvisionalDocument): DesignPlannedFrame[] {
  const ready = new Set(document.screens.map((screen) => screen.id))
  return (document.frames ?? []).filter((frame) => !ready.has(frame.id))
}

export interface DesignFrameSummary {
  total: number
  ready: number
}

export function summarizeDesignFrames(document: DesignProvisionalDocument): DesignFrameSummary {
  return {
    total: document.frames?.length ?? document.totalScreens,
    ready: document.completedScreens,
  }
}

/** Returns the requested frames to the queue without touching any other frame. */
export function queueDesignFrames(
  document: DesignProvisionalDocument,
  frameIds: readonly string[],
): DesignProvisionalDocument {
  return {
    ...document,
    frames: document.frames?.map((frame) => {
      if (!frameIds.includes(frame.id)) return frame
      const { failure: _failure, attemptId: _attemptId, ...planned } = frame
      return { ...planned, status: 'queued' }
    }),
  }
}

/** Keeps the previous object of every entry that did not change. */
function reuseUnchanged<T extends { id: string }>(
  previous: T[] | undefined,
  incoming: T[],
  same: (left: T, right: T) => boolean,
): T[] {
  const byId = new Map(previous?.map((entry) => [entry.id, entry]) ?? [])
  const next = incoming.map((entry) => {
    const known = byId.get(entry.id)
    return known && same(known, entry) ? known : entry
  })
  const unchanged =
    previous?.length === next.length && next.every((entry, index) => entry === previous[index])
  return previous && unchanged ? previous : next
}

/**
 * Applies a received snapshot to the one on screen. Frames are matched by id,
 * unchanged frames keep their object identity so their previews never reload,
 * and a snapshot older than the current one is ignored.
 */
export function reconcileDesignProvisional(
  previous: DesignProvisionalDocument | undefined,
  incoming: DesignProvisionalDocument,
): DesignProvisionalDocument {
  if (!previous) return incoming
  if (incoming.updatedAt < previous.updatedAt) return previous
  const screens = reuseUnchanged(
    previous.screens,
    incoming.screens,
    (left, right) => left.updatedAt === right.updatedAt && left.html === right.html,
  )
  const frames = incoming.frames
    ? reuseUnchanged(
        previous.frames,
        incoming.frames,
        (left, right) => JSON.stringify(left) === JSON.stringify(right),
      )
    : undefined
  if (
    screens === previous.screens &&
    frames === previous.frames &&
    incoming.totalScreens === previous.totalScreens &&
    incoming.completedScreens === previous.completedScreens
  ) {
    return previous
  }
  return { ...incoming, screens, ...(frames ? { frames } : {}) }
}
