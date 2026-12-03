import { Component, useSyncExternalStore, type ReactNode } from 'react'
import ShapeWaves, { type ShapeWavesProps } from '@/components/ui/shape-waves'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/cn'

/**
 * The approved React Bits Shape Waves configuration for the pricing closing CTA.
 * Only the theme colors are supplied at runtime, so the section keeps the
 * upstream mixed shapes, pointer splash, and intro wave untouched.
 */
const WAVE_CONFIG: Omit<ShapeWavesProps, 'color' | 'hoverColor' | 'backgroundColor'> = {
  text: '</>',
  fontFamily: 'Geist, "Geist Sans", system-ui, sans-serif',
  fontWeight: 500,
  textSize: 0.6,
  shapes: 'mixed',
  cellSize: 10,
  dotSize: 0.75,
  speed: 1,
  scale: 1,
  contrast: 1,
  brightness: 0.4,
  flow: 0,
  direction: 0,
  fade: 0.25,
  interactive: true,
  splashRadius: 40,
  splashStrength: 0.4,
  glow: 0.35,
  intro: true,
  introDuration: 1.6,
  paused: false,
}

/**
 * Resolved theme colors, because Shape Waves parses colors through a canvas and
 * cannot read CSS custom properties. The light surface takes the same brand blue
 * the landing CTA uses there (pure cyan washes out on white), the dark surface
 * keeps the neutral glyphs with the accent cyan splash. Both backgrounds match
 * the section surface (`--background`).
 */
const WAVE_COLORS = {
  light: { backgroundColor: '#ffffff', color: '#168BFF', hoverColor: '#0a6b88' },
  dark: { backgroundColor: '#141414', color: '#8a8a8a', hoverColor: '#00b8ed' },
} as const

/**
 * Per-theme treatment of the waves layer. Light mode carries the brand blue at
 * 70% with a minimal 1px blur under a light scrim: as present as the landing
 * CTA's field, without glaring or drowning the copy. Dark mode keeps the 1.5px
 * blur, 60% strength, and the stronger theme-colored scrim that turn the neutral
 * glyphs into a quiet texture.
 */
const WAVE_LAYER = {
  light: {
    className: 'opacity-70 blur-[1px]',
    scrim:
      'radial-gradient(58% 68% at 50% 46%, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0.32) 55%, rgba(255, 255, 255, 0) 100%)',
  },
  dark: {
    className: 'opacity-60 blur-[1.5px]',
    scrim:
      'radial-gradient(58% 68% at 50% 46%, rgba(20, 20, 20, 0.94) 0%, rgba(20, 20, 20, 0.7) 52%, rgba(20, 20, 20, 0) 100%)',
  },
} as const

/**
 * A rendering environment without WebGPU would make the upstream engine report
 * a failure and keep only the background color. The CTA keeps its plain section
 * background in that case instead of mounting the canvas at all.
 */
class WaveBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** WebGPU exists only in the browser, so this is probed once and cached. */
let webgpuSupport: boolean | undefined

function readWebgpuSupport(): boolean {
  if (webgpuSupport === undefined) {
    webgpuSupport = typeof navigator !== 'undefined' && 'gpu' in navigator
  }
  return webgpuSupport
}

function subscribeToNothing(): () => void {
  return () => {}
}

/** Renders only where the browser can actually run the waves. */
function useWebgpuSupport(): boolean {
  return useSyncExternalStore(subscribeToNothing, readWebgpuSupport, () => false)
}

/**
 * Background artwork for the pricing closing CTA. It is layered behind the
 * section content and never receives pointer events: Shape Waves observes the
 * pointer on `window` and only measures its own box, so the CTA keeps every
 * click, selection, and keystroke. The component pauses itself while offscreen,
 * in a hidden tab, or when the visitor prefers reduced motion.
 *
 * Light mode shows the field at the landing CTA's strength; dark mode softens it
 * (1.5px blur, 60% opacity) and lays the theme-colored central scrim above it.
 * Every layer ignores pointer events, so the CTA stays untouched.
 */
export function PricingShapeWavesBackground() {
  const { resolvedTheme } = useTheme()
  const supported = useWebgpuSupport()

  if (!supported) {
    return null
  }

  const layer = WAVE_LAYER[resolvedTheme]

  return (
    <div
      aria-hidden="true"
      data-testid="pricing-shape-waves"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className={cn('absolute inset-0', layer.className)}>
        <WaveBoundary>
          <ShapeWaves {...WAVE_CONFIG} {...WAVE_COLORS[resolvedTheme]} />
        </WaveBoundary>
      </div>

      {layer.scrim ? (
        <div
          data-testid="pricing-shape-waves-scrim"
          className="absolute inset-0"
          style={{ backgroundImage: layer.scrim }}
        />
      ) : null}
    </div>
  )
}
