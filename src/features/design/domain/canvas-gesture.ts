/**
 * Wheel-gesture policy for the Design canvas, aligned with the Feature
 * Canvas and Task Canvas (React Flow `panOnScroll`, `zoomOnScroll={false}`,
 * `zoomOnPinch`, `zoomActivationKeyCode={['Control', 'Meta']}`): ordinary
 * wheel input — physical mouse notches in any deltaMode and two-finger
 * trackpad scrolling on either axis — pans and never zooms. Only
 * Ctrl/Meta+wheel (the pinch gesture encoding and the supported modifier
 * activation) zooms, so a single gesture is processed as pan xor zoom.
 */

export interface WheelGestureLike {
  deltaX: number
  deltaY: number
  deltaMode: number
  ctrlKey?: boolean
  metaKey?: boolean
}

export type WheelGestureType = 'zoom' | 'pan'

export function classifyWheelGesture(event: WheelGestureLike): WheelGestureType {
  // Pinch-to-zoom (ctrlKey) and Control/Meta+wheel arrive with the
  // modifier set — the only wheel inputs that zoom, matching the Feature
  // and Task canvases' zoom activation keys. Every other wheel event is
  // ordinary scrolling and pans, whatever its deltaMode or magnitude:
  // physical mouse wheels report line/page deltas and discrete notches,
  // trackpads report fractional pixel deltas on either axis.
  if (event.ctrlKey || event.metaKey) return 'zoom'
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
