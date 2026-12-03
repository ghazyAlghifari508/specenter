// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ClosingWaveBackground } from '@/features/landing/components/closing-wave-background'
import { ThemeProvider } from '@/lib/theme'

/**
 * Without WebGL2 — a browser that cannot run the engine, jsdom, or a device with
 * hardware acceleration switched off — the background renders nothing instead of
 * failing. The closing section keeps its own surface and a fully usable composer,
 * which the landing suite covers in exactly this environment.
 */
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLElement | null = null
let root: Root | null = null

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(async () => {
  if (root) {
    const mounted = root
    await act(async () => {
      mounted.unmount()
    })
  }
  container?.remove()
  container = null
  root = null
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('closing CTA without WebGL2', () => {
  it('renders no background artwork instead of failing', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    const mounted = createRoot(container)
    root = mounted

    await act(async () => {
      mounted.render(
        <ThemeProvider defaultPreference="light">
          <ClosingWaveBackground />
        </ThemeProvider>,
      )
    })

    expect(container.querySelector('[data-testid="closing-wave-background"]')).toBeNull()
    expect(container.querySelector('canvas')).toBeNull()
    expect(container.textContent).toBe('')
  })
})
