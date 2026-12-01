import { useEffect, useState } from 'react'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'

const TYPE_MS = 45
const DELETE_MS = 28
const HOLD_MS = 2100
const RESTART_MS = 420

/**
 * Typing/deleting placeholder adapted from Magic UI `Typing Animation` and
 * React Bits `Text Type`, reduced to a self-contained timer loop.
 *
 * Purely decorative: it renders in an `aria-hidden` overlay, never writes into
 * the textarea value and never participates in validation or submission.
 */
export function TypingPlaceholder({
  examples,
  active,
}: {
  examples: readonly string[]
  active: boolean
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [exampleIndex, setExampleIndex] = useState(0)
  const [visibleCharacters, setVisibleCharacters] = useState(0)
  const [phase, setPhase] = useState<'typing' | 'holding' | 'deleting' | 'restarting'>('typing')

  useEffect(() => {
    if (!active || prefersReducedMotion || examples.length === 0) {
      return
    }

    const current = examples[exampleIndex % examples.length] ?? ''

    if (phase === 'typing') {
      if (visibleCharacters < current.length) {
        const timer = setTimeout(() => setVisibleCharacters((prev) => prev + 1), TYPE_MS)
        return () => clearTimeout(timer)
      }
      const timer = setTimeout(() => setPhase('holding'), HOLD_MS)
      return () => clearTimeout(timer)
    }

    if (phase === 'holding') {
      const timer = setTimeout(() => setPhase('deleting'), 0)
      return () => clearTimeout(timer)
    }

    if (phase === 'deleting') {
      if (visibleCharacters > 0) {
        const timer = setTimeout(
          () => setVisibleCharacters((prev) => Math.max(prev - 1, 0)),
          DELETE_MS,
        )
        return () => clearTimeout(timer)
      }
      const timer = setTimeout(() => setPhase('restarting'), RESTART_MS)
      return () => clearTimeout(timer)
    }

    const timer = setTimeout(() => {
      setExampleIndex((prev) => (prev + 1) % examples.length)
      setPhase('typing')
    }, 0)
    return () => clearTimeout(timer)
  }, [active, exampleIndex, examples, phase, prefersReducedMotion, visibleCharacters])

  if (!active || prefersReducedMotion) {
    return null
  }

  const current = examples[exampleIndex % examples.length] ?? ''
  const text = current.slice(0, visibleCharacters)

  return (
    <span
      aria-hidden="true"
      data-testid="composer-typing-placeholder"
      className="pointer-events-none absolute inset-0 text-[16px] leading-6 text-foreground-muted"
    >
      {text}
      <span
        className="ml-px inline-block h-[1.05em] w-px translate-y-[0.18em] bg-foreground-muted motion-safe:animate-caret-blink"
        aria-hidden="true"
      />
    </span>
  )
}
