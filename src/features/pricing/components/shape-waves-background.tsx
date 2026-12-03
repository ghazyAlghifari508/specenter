import { Component, useSyncExternalStore, type ReactNode } from 'react'
import ShapeWaves, { type ShapeWavesProps } from '@/components/ui/shape-waves'
import { useTheme } from '@/lib/theme'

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
 * cannot read CSS custom properties. The background matches the section surface
 * (`--background`), the glyphs stay neutral, and a splash lights up in the
 * Specenter cyan accent.
 */
const WAVE_COLORS = {
  light: { backgroundColor: '#ffffff', color: '#bdbdbd', hoverColor: '#00b8ed' },
  dark: { backgroundColor: '#141414', color: '#8a8a8a', hoverColor: '#00b8ed' },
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
 */
export function PricingShapeWavesBackground() {
  const { resolvedTheme } = useTheme()
  const supported = useWebgpuSupport()

  if (!supported) {
    return null
  }

  return (
    <div
      aria-hidden="true"
      data-testid="pricing-shape-waves"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <WaveBoundary>
        <ShapeWaves {...WAVE_CONFIG} {...WAVE_COLORS[resolvedTheme]} />
      </WaveBoundary>
    </div>
  )
}
