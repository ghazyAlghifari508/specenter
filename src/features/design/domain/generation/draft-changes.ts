import { z } from 'zod'
import {
  DesignCanvasStateSchema,
  DesignDeviceSchema,
  type DesignCanvasState,
  type DesignDevice,
  type DesignScreen,
} from '@/schemas/design'
import { computeDesignHtmlRevision } from '../content-revision'
import { DESIGN_PROGRESS_LIMITS } from './provisional-design'

/**
 * What the user changed on a design that is still being generated. It is kept
 * apart from the generated draft, so a later snapshot can never overwrite it,
 * and becomes an ordinary design revision once the design is accepted.
 */
export const DesignDraftChangesSchema = z.object({
  edits: z
    .array(
      z.object({
        screenId: z.string().min(1),
        /** Generated content the edit was made on; it applies to no other. */
        baseRevision: z.string().min(1),
        html: z.string().min(1),
      }),
    )
    .max(DESIGN_PROGRESS_LIMITS.maxScreens),
  frames: z.record(
    z.string(),
    z.object({
      position: z.object({ x: z.number(), y: z.number() }).optional(),
      device: DesignDeviceSchema.optional(),
    }),
  ),
  canvasState: DesignCanvasStateSchema.optional(),
})
export type DesignDraftChanges = z.infer<typeof DesignDraftChangesSchema>

export const EMPTY_DESIGN_DRAFT_CHANGES: DesignDraftChanges = { edits: [], frames: {} }

export interface DesignDraftLayoutPatch {
  screens?: readonly {
    id: string
    position?: { x: number; y: number }
    device?: DesignDevice
  }[]
  canvasState?: DesignCanvasState
}

export function mergeDraftLayout(
  changes: DesignDraftChanges,
  patch: DesignDraftLayoutPatch,
): DesignDraftChanges {
  const frames = { ...changes.frames }
  for (const { id, ...layout } of patch.screens ?? []) frames[id] = { ...frames[id], ...layout }
  return { ...changes, frames, ...(patch.canvasState ? { canvasState: patch.canvasState } : {}) }
}

/** Records edited HTML against the generated content of the same screen. */
export function mergeDraftEdits(
  changes: DesignDraftChanges,
  generated: readonly DesignScreen[],
  patches: readonly { id: string; html: string }[],
): DesignDraftChanges {
  const edits = new Map(changes.edits.map((edit) => [edit.screenId, edit]))
  for (const patch of patches) {
    const base = generated.find((screen) => screen.id === patch.id)?.html
    if (!base) continue
    edits.set(patch.id, {
      screenId: patch.id,
      baseRevision: computeDesignHtmlRevision(base),
      html: patch.html,
    })
  }
  return { ...changes, edits: [...edits.values()] }
}

/** The edits that were made on exactly the given screen contents. */
export function resolveDraftEdits(
  changes: DesignDraftChanges,
  screens: readonly DesignScreen[],
): { id: string; html: string }[] {
  return changes.edits.flatMap((edit) => {
    const current = screens.find((screen) => screen.id === edit.screenId)?.html
    return current &&
      current !== edit.html &&
      computeDesignHtmlRevision(current) === edit.baseRevision
      ? [{ id: edit.screenId, html: edit.html }]
      : []
  })
}
