import { z } from 'zod'
import { DesignScreenSchema } from '@/schemas/design'

/**
 * Bounded provisional Design snapshot persisted while the durable multi-call
 * worker generates screens. Only screens whose HTML passed the canonical
 * safety validator are included. It is a read-only preview: canonical Design
 * state, direction, layout, versionId and history are never written from it.
 */
export const DESIGN_PROGRESS_LIMITS = {
  maxScreens: 8,
  maxSerializedBytes: 256 * 1024,
} as const

export const DesignProvisionalScreenSchema = DesignScreenSchema.extend({
  html: z.string().min(1),
})
export type DesignProvisionalScreen = z.infer<typeof DesignProvisionalScreenSchema>

export const DesignProvisionalDocumentSchema = z.object({
  screens: z.array(DesignProvisionalScreenSchema).max(DESIGN_PROGRESS_LIMITS.maxScreens),
  totalScreens: z.number().int().min(1).max(50),
  completedScreens: z.number().int().min(0).max(50),
  updatedAt: z.string().min(1),
})
export type DesignProvisionalDocument = z.infer<typeof DesignProvisionalDocumentSchema>

/** Keeps the persisted preview bounded by dropping trailing screens first. */
export function boundDesignProvisional(
  document: DesignProvisionalDocument,
): DesignProvisionalDocument | null {
  let screens = document.screens.slice(0, DESIGN_PROGRESS_LIMITS.maxScreens)
  for (;;) {
    if (screens.length === 0) return null
    const candidate: DesignProvisionalDocument = { ...document, screens }
    const bytes = new TextEncoder().encode(JSON.stringify(candidate)).byteLength
    if (bytes <= DESIGN_PROGRESS_LIMITS.maxSerializedBytes) return candidate
    screens = screens.slice(0, -1)
  }
}
