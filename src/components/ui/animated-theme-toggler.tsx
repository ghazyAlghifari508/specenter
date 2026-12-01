import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react'
import { Moon, Sun } from 'lucide-react'
import { flushSync } from 'react-dom'
import { cn } from '@/lib/cn'

export type TransitionVariant =
  | 'circle'
  | 'square'
  | 'triangle'
  | 'diamond'
  | 'hexagon'
  | 'rectangle'
  | 'star'

interface AnimatedThemeTogglerProps extends Omit<ComponentPropsWithoutRef<'button'>, 'children'> {
  duration?: number
  variant?: TransitionVariant
  /** When true, the transition expands from the viewport center instead of the button center. */
  fromCenter?: boolean
  /**
   * Controlled theme value. When provided, the parent owns persistence and this
   * component never writes to localStorage or toggles the document class itself.
   */
  theme?: 'light' | 'dark'
  /** Called synchronously inside the View Transition callback. */
  onThemeChange?: (theme: 'light' | 'dark') => void
  children?: ReactNode
}

const TRANSITION_MARKER = 'magicuiThemeVt'
const DURATION_VARIABLE = '--magicui-theme-toggle-vt-duration'
const CLIP_FROM_VARIABLE = '--magicui-theme-vt-clip-from'

function polygonCollapsed(point: string, vertexCount: number): string {
  const pairs = Array.from({ length: vertexCount }, () => point).join(', ')
  return `polygon(${pairs})`
}

// All coordinates are percentages of the snapshot reference box: Chrome 150
// renders absolute px clip-path coordinates on ::view-transition-new(root)
// unscaled on fractional display scales (e.g. Windows 150%) for the first
// transition after load, so px values land at the wrong position (#989).
function getThemeTransitionClipPaths(
  variant: TransitionVariant,
  cx: number,
  cy: number,
  maxRadius: number,
  viewportWidth: number,
  viewportHeight: number,
): [string, string] {
  const toX = (x: number) => `${(x / viewportWidth) * 100}%`
  const toY = (y: number) => `${(y / viewportHeight) * 100}%`
  const point = (x: number, y: number) => `${toX(x)} ${toY(y)}`
  // circle() percentage radii resolve against hypot(w, h) / sqrt(2) of the reference box.
  const toRadius = (r: number) =>
    `${(r / (Math.hypot(viewportWidth, viewportHeight) / Math.SQRT2)) * 100}%`

  switch (variant) {
    case 'circle':
      return [
        `circle(0% at ${point(cx, cy)})`,
        `circle(${toRadius(maxRadius)} at ${point(cx, cy)})`,
      ]
    case 'square': {
      const halfW = Math.max(cx, viewportWidth - cx)
      const halfH = Math.max(cy, viewportHeight - cy)
      const halfSide = Math.max(halfW, halfH) * 1.05
      const end = [
        point(cx - halfSide, cy - halfSide),
        point(cx + halfSide, cy - halfSide),
        point(cx + halfSide, cy + halfSide),
        point(cx - halfSide, cy + halfSide),
      ].join(', ')
      return [polygonCollapsed(point(cx, cy), 4), `polygon(${end})`]
    }
    case 'triangle': {
      const scale = maxRadius * 2.2
      const dx = (Math.sqrt(3) / 2) * scale
      const verts = [
        point(cx, cy - scale),
        point(cx + dx, cy + 0.5 * scale),
        point(cx - dx, cy + 0.5 * scale),
      ].join(', ')
      return [polygonCollapsed(point(cx, cy), 3), `polygon(${verts})`]
    }
    case 'diamond': {
      // Slightly larger than the view-transition circle radius so axis-aligned coverage matches the circle reveal.
      const R = maxRadius * Math.SQRT2
      const end = [point(cx, cy - R), point(cx + R, cy), point(cx, cy + R), point(cx - R, cy)].join(
        ', ',
      )
      return [polygonCollapsed(point(cx, cy), 4), `polygon(${end})`]
    }
    case 'hexagon': {
      const R = maxRadius * Math.SQRT2
      const verts: string[] = []
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 3
        verts.push(point(cx + R * Math.cos(a), cy + R * Math.sin(a)))
      }
      return [polygonCollapsed(point(cx, cy), 6), `polygon(${verts.join(', ')})`]
    }
    case 'rectangle': {
      const halfW = Math.max(cx, viewportWidth - cx)
      const halfH = Math.max(cy, viewportHeight - cy)
      const end = [
        point(cx - halfW, cy - halfH),
        point(cx + halfW, cy - halfH),
        point(cx + halfW, cy + halfH),
        point(cx - halfW, cy + halfH),
      ].join(', ')
      return [polygonCollapsed(point(cx, cy), 4), `polygon(${end})`]
    }
    case 'star': {
      // Small overscan so the last frames never leave a 1px seam before the transition group ends.
      const R = maxRadius * Math.SQRT2 * 1.03
      const innerRatio = 0.42
      const starPolygon = (radius: number) => {
        const verts: string[] = []
        for (let i = 0; i < 5; i++) {
          const outerA = -Math.PI / 2 + (i * 2 * Math.PI) / 5
          verts.push(point(cx + radius * Math.cos(outerA), cy + radius * Math.sin(outerA)))
          const innerA = outerA + Math.PI / 5
          verts.push(
            point(
              cx + radius * innerRatio * Math.cos(innerA),
              cy + radius * innerRatio * Math.sin(innerA),
            ),
          )
        }
        return `polygon(${verts.join(', ')})`
      }
      const startR = Math.max(2, R * 0.025)
      return [starPolygon(startR), starPolygon(R)]
    }
    default:
      return [
        `circle(0% at ${point(cx, cy)})`,
        `circle(${toRadius(maxRadius)} at ${point(cx, cy)})`,
      ]
  }
}

export interface ThemeViewTransitionOptions {
  /** Canonical theme mutation. Runs synchronously inside the View Transition callback. */
  apply: () => void
  /** Element whose center is the reveal origin. Falls back to the viewport center. */
  origin?: Element | null
  duration?: number
  variant?: TransitionVariant
  fromCenter?: boolean
}

/**
 * Specenter adapter for Magic UI's Animated Theme Toggler transition engine.
 *
 * Owns the single View Transition for a user-triggered appearance change: it
 * captures the origin, pins the transition marker and CSS variables, applies
 * the canonical mutation synchronously, and cleans every temporary attribute
 * up when the transition finishes, is cancelled, or fails.
 */
export function startThemeViewTransition({
  apply,
  origin,
  duration = 400,
  variant = 'circle',
  fromCenter = false,
}: ThemeViewTransitionOptions): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    apply()
    return
  }

  const root = document.documentElement
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (
    typeof document.startViewTransition !== 'function' ||
    prefersReducedMotion ||
    root.dataset[TRANSITION_MARKER] === 'active'
  ) {
    apply()
    return
  }

  // innerWidth/innerHeight (not visualViewport): percentages must resolve
  // against the snapshot reference box, which includes classic scrollbars.
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight

  let x: number
  let y: number
  const rect = fromCenter ? null : origin?.getBoundingClientRect()
  if (rect) {
    x = rect.left + rect.width / 2
    y = rect.top + rect.height / 2
  } else {
    x = viewportWidth / 2
    y = viewportHeight / 2
  }

  const maxRadius = Math.hypot(Math.max(x, viewportWidth - x), Math.max(y, viewportHeight - y))
  const clipPath = getThemeTransitionClipPaths(
    variant,
    x,
    y,
    maxRadius,
    viewportWidth,
    viewportHeight,
  )

  root.dataset[TRANSITION_MARKER] = 'active'
  root.style.setProperty(DURATION_VARIABLE, `${duration}ms`)
  // Pin the collapsed clip-path via CSS so Firefox does not paint the new
  // theme unclipped between snapshot and the ready.then() JS animation.
  root.style.setProperty(CLIP_FROM_VARIABLE, clipPath[0])

  let activeAnimation: Animation | null = null
  let cleanedUp = false
  const cleanup = () => {
    if (cleanedUp) return
    cleanedUp = true
    delete root.dataset[TRANSITION_MARKER]
    root.style.removeProperty(DURATION_VARIABLE)
    root.style.removeProperty(CLIP_FROM_VARIABLE)
    activeAnimation?.cancel()
    activeAnimation = null
  }

  let applied = false
  const applyTheme = () => {
    if (applied) return
    applied = true
    flushSync(apply)
  }

  let transition: ViewTransition | undefined
  try {
    transition = document.startViewTransition(applyTheme)
  } catch {
    cleanup()
    applyTheme()
    return
  }

  const finished = transition?.finished
  if (finished && typeof finished.finally === 'function') {
    finished.finally(cleanup).catch(() => {})
  } else {
    cleanup()
  }

  const ready = transition?.ready
  if (ready && typeof ready.then === 'function') {
    ready
      .then(() => {
        if (cleanedUp || typeof root.animate !== 'function') return
        activeAnimation = root.animate(
          { clipPath },
          {
            duration,
            // Star: linear avoids easing overshoot that fights polygon interpolation at t→1; VT group duration is synced in CSS.
            easing: variant === 'star' ? 'linear' : 'ease-in-out',
            fill: 'forwards',
            pseudoElement: '::view-transition-new(root)',
          },
        )
      })
      .catch(() => cleanup())
  }
}

/**
 * Magic UI Animated Theme Toggler, adapted for Specenter's canonical theme
 * provider. Controlled mode delegates persistence to `onThemeChange` and never
 * toggles the document class on its own, so the stored preference, resolved
 * theme, React state, and document color scheme stay in agreement.
 */
export function AnimatedThemeToggler({
  className,
  duration = 400,
  variant,
  fromCenter = false,
  theme,
  onThemeChange,
  children,
  ...props
}: AnimatedThemeTogglerProps) {
  const shape = variant ?? 'circle'
  const isControlled = theme !== undefined
  const [internalIsDark, setInternalIsDark] = useState(false)
  const isDark = isControlled ? theme === 'dark' : internalIsDark
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (isControlled) return

    const updateTheme = () => {
      setInternalIsDark(document.documentElement.classList.contains('dark'))
    }

    updateTheme()

    const observer = new MutationObserver(updateTheme)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })

    return () => observer.disconnect()
  }, [isControlled])

  const toggleTheme = useCallback(() => {
    const button = buttonRef.current
    if (!button) return

    const nextTheme = isDark ? 'light' : 'dark'
    startThemeViewTransition({
      origin: button,
      duration,
      variant: shape,
      fromCenter,
      apply: () => {
        if (isControlled) {
          onThemeChange?.(nextTheme)
          return
        }
        document.documentElement.classList.toggle('dark')
        setInternalIsDark(nextTheme === 'dark')
      },
    })
  }, [duration, fromCenter, isControlled, isDark, onThemeChange, shape])

  return (
    <button
      type="button"
      ref={buttonRef}
      onClick={toggleTheme}
      className={cn(className)}
      {...props}
    >
      {children ?? (isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />)}
      {!children && !props['aria-label'] ? <span className="sr-only">Toggle theme</span> : null}
    </button>
  )
}
