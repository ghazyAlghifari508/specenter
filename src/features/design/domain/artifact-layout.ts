import type { DesignLayoutState, DesignScreen } from '@/schemas/design'
import { computeInitialPositions } from './canvas-layout'
import { resolveFrameDisplaySize } from './frame-document'

/**
 * Content/layout reconciliation for canonical Design artifacts.
 *
 * Screens are content; frame position, preferred preview device and canvas
 * viewport are presentation. They are persisted independently so a frame move
 * never rewrites HTML and an HTML edit never resets the canvas.
 */

/** Merges persisted layout fields into content screens for display. */
export function applyDesignLayoutToScreens(
  screens: readonly DesignScreen[],
  layout: DesignLayoutState | null | undefined,
): DesignScreen[] {
  return screens.map((screen) => {
    const frame = layout?.frames[screen.id]
    return {
      ...screen,
      ...(frame?.position ? { position: { ...frame.position } } : {}),
      ...(frame?.device ? { device: frame.device } : {}),
    }
  })
}

/** Extracts only layout-bearing fields from screens (never HTML). */
export function extractDesignLayoutFromScreens(
  screens: readonly DesignScreen[],
  canvasState?: DesignLayoutState['canvasState'],
): DesignLayoutState {
  const frames: DesignLayoutState['frames'] = {}
  for (const screen of screens) {
    if (!screen.position && !screen.device) continue
    frames[screen.id] = {
      ...(screen.position ? { position: { ...screen.position } } : {}),
      ...(screen.device ? { device: screen.device } : {}),
    }
  }
  return { frames, ...(canvasState !== undefined ? { canvasState } : {}) }
}

/** Strips layout fields from content screens before canonical content writes. */
export function stripDesignLayoutFromScreens(
  screens: readonly DesignScreen[],
): DesignScreen[] {
  return screens.map((screen) => {
    const { position: _position, device: _device, ...content } = screen
    return content
  })
}

/**
 * Reconciles a layout document with a (possibly restored) screen set by stable
 * screen id: unchanged screens keep their layout, removed screens drop it, and
 * new screens receive deterministic initial placement without discarding the
 * canvas viewport.
 */
export function reconcileDesignLayout(
  screens: readonly DesignScreen[],
  layout: DesignLayoutState | null | undefined,
): DesignLayoutState {
  const ids = new Set(screens.map((screen) => screen.id))
  const frames: DesignLayoutState['frames'] = {}
  for (const [screenId, frame] of Object.entries(layout?.frames ?? {})) {
    if (ids.has(screenId)) frames[screenId] = { ...frame }
  }
  const missing = screens.filter((screen) => !frames[screen.id])
  if (missing.length > 0) {
    const positions = computeInitialPositions(
      missing.map((screen) => {
        const size = resolveFrameDisplaySize(screen, screen.html ?? '')
        return { id: screen.id, width: size.width, height: size.height, groupKey: screen.name }
      }),
    )
    for (const screen of missing) {
      const position = positions.get(screen.id)
      if (position) frames[screen.id] = { position }
    }
  }
  return {
    frames,
    ...(layout?.canvasState !== undefined ? { canvasState: layout.canvasState } : {}),
  }
}

/** Deterministic initial layout for a newly accepted artifact. */
export function buildInitialDesignLayout(screens: readonly DesignScreen[]): DesignLayoutState {
  return reconcileDesignLayout(screens, { frames: {} })
}
