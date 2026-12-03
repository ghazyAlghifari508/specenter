import { Component, useSyncExternalStore, type ReactNode } from 'react'
import PatternWaves, { type PatternWavesProps } from '@/components/ui/pattern-waves'
import { useDocumentVisible } from '@/features/landing/lib/use-document-visible'
import { useTheme } from '@/lib/theme'

/**
 * The approved React Bits Pattern Waves configuration for the closing CTA:
 * DOT marks arranged on the SILK wave with an edge fade, at the upstream preset
 * values. Only the mark color, its strength, and the paused state are supplied
 * at runtime.
 *
 * The canvas background stays transparent, so the section's own theme-aware
 * surface shows through and no background token is duplicated.
 */
const WAVE_CONFIG: Omit<PatternWavesProps, 'color' | 'opacity' | 'paused'> = {
  preset: 'silk',
  pattern: 'dot',
  wave: 'silk',
  fade: 'edges',
  spacing: 9,
  markSize: 0.95,
  depth: 0.95,
  light: 0,
  shine: 0.8,
  contrast: 1.2,
  speed: 0.35,
  scale: 1,
  direction: 20,
  fadeSize: 0.5,
  characters: '.:-=+*#%@',
  backgroundColor: 'rgba(0, 0, 0, 0)',
  interactive: true,
  cursorSize: 50,
  cursorStrength: 0.6,
  intro: true,
}

/**
 * Resolved mark colors, because Pattern Waves parses colors through a canvas and
 * cannot read CSS custom properties: the composer's own blue reads on the white
 * light surface, the accent cyan on the dark one.
 */
const WAVE_MARK_COLORS = {
  light: '#168BFF',
  dark: '#00b8ed',
} as const

/**
 * Mark strength per theme. The dark surface carries the accent cyan at the
 * upstream 0.5 and already reads as a bright marked field; the same marks are
 * half as legible over white, so the light surface gets a stronger pass to stay
 * as vivid as dark mode instead of dissolving into the background.
 */
const WAVE_OPACITY = {
  light: 0.85,
  dark: 0.5,
} as const

/**
 * A rendering environment without WebGL2 would make the upstream engine throw
 * while it builds its context. The CTA keeps its plain section background in
 * that case instead of losing the composer.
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

/** WebGL2 exists only in the browser, so this is probed once and cached. */
let webgl2Support: boolean | undefined

function readWebgl2Support(): boolean {
  if (webgl2Support === undefined) {
    const probe = document.createElement('canvas')
    webgl2Support = Boolean(probe.getContext('webgl2'))
  }
  return webgl2Support
}

function subscribeToNothing(): () => void {
  return () => {}
}

/** Renders only where the browser can actually run the waves. */
function useWebgl2Support(): boolean {
  return useSyncExternalStore(subscribeToNothing, readWebgl2Support, () => false)
}

/**
 * Background artwork for the closing CTA. It is layered behind the section
 * content and never receives pointer events: Pattern Waves observes the pointer
 * on `window` and only measures its own box, so the composer keeps every click,
 * selection, and keystroke. Hidden tabs pause the animation, and the section
 * being offscreen suspends it through the component's own observer.
 */
export function ClosingWaveBackground() {
  const documentVisible = useDocumentVisible()
  const { resolvedTheme } = useTheme()
  const supported = useWebgl2Support()

  if (!supported) {
    return null
  }

  return (
    <div
      aria-hidden="true"
      data-testid="closing-wave-background"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <WaveBoundary>
        <PatternWaves
          {...WAVE_CONFIG}
          color={WAVE_MARK_COLORS[resolvedTheme]}
          opacity={WAVE_OPACITY[resolvedTheme]}
          paused={!documentVisible}
        />
      </WaveBoundary>
    </div>
  )
}
