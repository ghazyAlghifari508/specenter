/**
 * Wheel-gesture policy for the Design canvas (R38.34), adapted from the
 * proven EVVibe Studio classification (`studio-canvas-gesture.ts`): a
 * two-finger trackpad scroll pans, pinch / Ctrl+wheel zooms, and the two
 * NEVER apply at once (p3 §16). A physical mouse notch zooms; ambiguous
 * micro-steps pan so slow trackpad scrolls never jump the zoom.
 */

export interface WheelGestureLike {
  deltaX: number
  deltaY: number
  deltaMode: number
  ctrlKey?: boolean
  metaKey?: boolean
}

export type WheelGestureType = 'zoom' | 'pan'

/** Pixel delta characteristic of a physical mouse-wheel notch (~100-120). */
export const WHEEL_DISCRETE_NOTCH_THRESHOLD_PX = 40

export function classifyWheelGesture(event: WheelGestureLike): WheelGestureType {
  // Pinch-to-zoom and Ctrl/Cmd+wheel arrive with ctrlKey/metaKey set.
  if (event.ctrlKey || event.metaKey) return 'zoom'

  // Line/page-mode deltas come from physical mouse wheels (unless purely
  // horizontal, which stays a pan).
  if (event.deltaMode !== 0) {
    if (event.deltaY !== 0) return 'zoom'
    return 'pan'
  }

  // Any horizontal component is two-finger trackpad scrolling → pan.
  if (Math.abs(event.deltaX) > 0 || event.deltaY === 0) return 'pan'

  // Fractional deltas are continuous trackpads → pan.
  if (!Number.isInteger(event.deltaY)) return 'pan'

  // Discrete integer notch → zoom; small integer micro-steps → pan.
  if (Math.abs(event.deltaY) >= WHEEL_DISCRETE_NOTCH_THRESHOLD_PX) return 'zoom'
  return 'pan'
}

/** Normalise line/page-mode wheel deltas into pixels for panning. */
export function normalizeWheelDelta(delta: number, deltaMode: number, pageSizePx: number): number {
  if (deltaMode === 1) return delta * 16
  if (deltaMode === 2) return delta * Math.max(1, pageSizePx)
  return delta
}

/**
 * Frame hit-areas carry `data-canvas-gesture-surface` (the unit belongs to
 * the canvas even when wrapped in a <button> for keyboard access), so wheel
 * and pan gestures keep working over frames exactly as over the background.
 */
export const CANVAS_GESTURE_SURFACE_SELECTOR = '[data-canvas-gesture-surface]'

/** Real overlays that own their own wheel/press: toolbar, dialogs, fields. */
export const CANVAS_CONTROL_SELECTOR =
  'button, a, input, textarea, select, [contenteditable=true], [role=menu], [role=menuitem], [role=menuitemradio], [role=option], [role=listbox], [role=dialog], [role=alertdialog]'

export function closestMatch(target: EventTarget | null, selector: string): Element | null {
  if (!(target instanceof Element)) return null
  return target.closest(selector)
}

export function isCanvasGestureSurface(target: EventTarget | null): boolean {
  return closestMatch(target, CANVAS_GESTURE_SURFACE_SELECTOR) !== null
}

/** Whether the canvas must leave this event to the overlay control. */
export function isCanvasControlTarget(target: EventTarget | null): boolean {
  if (isCanvasGestureSurface(target)) return false
  return closestMatch(target, CANVAS_CONTROL_SELECTOR) !== null
}

/**
 * Keyboard shortcuts and Space-pan must never fire while the user is typing
 * in a field, the assistant composer, or a dialog (§15/§16).
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    Boolean(target.closest('[role="dialog"], [role="alertdialog"]'))
  )
}
