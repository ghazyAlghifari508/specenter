import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/cn'

/*
 * Adapted from React Bits StarBorder
 * https://reactbits.dev/animations/star-border
 * Copyright (c) 2026 David Haz
 * MIT + Commons Clause License Condition v1.0
 * https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md
 *
 * Only the decorative canvas border engine is adapted here. The composer form,
 * layout, copy, and interactions remain Specenter's.
 */

const STAR_COLOR = '#168BFF'
const TRAIL_COLOR = '#60A5FA'
const DURATION_SECONDS = 4
const TRAIL_LENGTH = 0.12
const THICKNESS = 1
const RADIUS = 16
const GLOW = 0.6
const BLEED = 48

type Rgb = [number, number, number]

type Segment = {
  length: number
  x: number
  y: number
  dx: number
  dy: number
  angle: number | null
}

type Shape = { r: number; segments: Segment[]; total: number }

type Point = { x: number; y: number; nx: number; ny: number }

type Settings = { enabled: boolean; light: boolean }

type EngineState = {
  width: number
  height: number
  dpr: number
  phase: number
  velocity: number
  motion: number
  reveal: number
  visible: boolean
}

const WHITE: Rgb = [255, 255, 255]

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const wrap = (value: number, total: number) => ((value % total) + total) % total
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
const rgba = (rgb: Rgb, alpha: number) =>
  `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${clamp(alpha, 0, 1).toFixed(3)})`

let colorContext: CanvasRenderingContext2D | null = null

function toRgb(color: string): Rgb {
  colorContext = colorContext ?? document.createElement('canvas').getContext('2d')
  if (!colorContext) return WHITE
  colorContext.fillStyle = '#000000'
  colorContext.fillStyle = color
  const value = String(colorContext.fillStyle)
  if (value.startsWith('#')) {
    const hex = parseInt(value.slice(1, 7), 16)
    return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
  }
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? WHITE
  return [parts[0] ?? 255, parts[1] ?? 255, parts[2] ?? 255]
}

/**
 * StarBorder's perimeter path: eight segments around a rounded rectangle,
 * starting at the top-left corner and moving clockwise.
 */
function outline(width: number, height: number, radius: number): Shape {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  const arc = (Math.PI * r) / 2
  const across = Math.max(0, width - 2 * r)
  const down = Math.max(0, height - 2 * r)
  const segments: Segment[] = [
    { length: across, x: r, y: 0, dx: 1, dy: 0, angle: null },
    { length: arc, x: width - r, y: r, dx: 0, dy: 0, angle: -Math.PI / 2 },
    { length: down, x: width, y: r, dx: 0, dy: 1, angle: null },
    { length: arc, x: width - r, y: height - r, dx: 0, dy: 0, angle: 0 },
    { length: across, x: width - r, y: height, dx: -1, dy: 0, angle: null },
    { length: arc, x: r, y: height - r, dx: 0, dy: 0, angle: Math.PI / 2 },
    { length: down, x: 0, y: height - r, dx: 0, dy: -1, angle: null },
    { length: arc, x: r, y: r, dx: 0, dy: 0, angle: Math.PI },
  ]
  return {
    r,
    segments,
    total: Math.max(
      1,
      segments.reduce((sum, segment) => sum + segment.length, 0),
    ),
  }
}

function pointAt(shape: Shape, distance: number, point: Point): Point {
  let s = wrap(distance, shape.total)
  for (const segment of shape.segments) {
    if (segment.length > 0 && s <= segment.length) {
      if (segment.angle === null) {
        point.x = segment.x + segment.dx * s
        point.y = segment.y + segment.dy * s
        point.nx = segment.dy
        point.ny = -segment.dx
      } else {
        const angle = segment.angle + s / shape.r
        point.nx = Math.cos(angle)
        point.ny = Math.sin(angle)
        point.x = segment.x + point.nx * shape.r
        point.y = segment.y + point.ny * shape.r
      }
      return point
    }
    s -= segment.length
  }
  return point
}

/**
 * StarBorder's moving light, reduced to one restrained blue trail: no sparkle,
 * hover lap, click pulse, dust, or interactive wrapper. The composer's own
 * neutral border stays visible underneath.
 */
export function ComposerPerimeter({
  active = true,
  className,
}: {
  active?: boolean
  className?: string
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { resolvedTheme } = useTheme()
  const hostRef = useRef<HTMLSpanElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wakeRef = useRef<(() => void) | null>(null)

  const settingsRef = useRef<Settings>({
    enabled: active && !prefersReducedMotion,
    light: resolvedTheme === 'light',
  })

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!host || !canvas || !ctx) return undefined

    const state: EngineState = {
      width: 0,
      height: 0,
      dpr: 1,
      phase: 0,
      velocity: 0,
      motion: 0,
      reveal: 0,
      visible: true,
    }
    const point: Point = { x: 0, y: 0, nx: 0, ny: -1 }
    const colors = { head: toRgb(STAR_COLOR), tail: toRgb(TRAIL_COLOR) }
    let raf = 0
    let last = performance.now()
    let alive = true
    let resizePending = false

    const applyMeasure = () => {
      const previousTotal = state.width >= 2 && state.height >= 2 ? shapeFor().total : 0
      state.width = host.offsetWidth
      state.height = host.offsetHeight
      state.dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.round((state.width + BLEED * 2) * state.dpr))
      canvas.height = Math.max(1, Math.round((state.height + BLEED * 2) * state.dpr))
      // Preserve the light's position along the perimeter when the composer
      // changes width or height, instead of jumping to a new absolute offset.
      if (previousTotal > 0) {
        const nextTotal = shapeFor().total
        state.phase = wrap((state.phase / previousTotal) * nextTotal, nextTotal)
      }
    }

    const shapeFor = () =>
      outline(
        Math.max(1, state.width - THICKNESS),
        Math.max(1, state.height - THICKNESS),
        RADIUS - THICKNESS / 2,
      )

    const stroke = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      width: number,
      style: string,
    ) => {
      ctx.lineWidth = width
      ctx.strokeStyle = style
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    }

    const drawTrail = (
      s: Settings,
      shape: Shape,
      head: number,
      length: number,
      sign: number,
      intensity: number,
    ) => {
      if (length < 0.5 || intensity <= 0) return
      const steps = clamp(Math.ceil(length / 2), 2, 90)
      pointAt(shape, head, point)
      let px = point.x
      let py = point.y
      for (let i = 1; i <= steps; i++) {
        pointAt(shape, head - sign * length * (i / steps), point)
        const u = 1 - (i - 0.5) / steps
        const fade = u * u * intensity
        let tone = mix(colors.tail, colors.head, u)
        if (!s.light) tone = mix(tone, WHITE, u ** 6 * 0.65)
        ctx.lineCap = i === 1 ? 'round' : 'butt'
        stroke(
          px,
          py,
          point.x,
          point.y,
          2 + 6 * GLOW,
          rgba(tone, fade * (s.light ? 0.1 : 0.2) * GLOW),
        )
        stroke(px, py, point.x, point.y, THICKNESS, rgba(tone, fade))
        px = point.x
        py = point.y
      }
    }

    const drawHead = (s: Settings, x: number, y: number, intensity: number) => {
      if (intensity <= 0) return
      const tone = colors.head
      const reach = (12 + 40 * GLOW) * (s.light ? 0.6 : 1)
      const bloom = ctx.createRadialGradient(x, y, 0, x, y, reach)
      const strength = (s.light ? 0.08 : 0.4) * GLOW * intensity
      bloom.addColorStop(0, rgba(tone, strength))
      bloom.addColorStop(0.2, rgba(tone, strength * 0.4))
      bloom.addColorStop(0.5, rgba(tone, strength * 0.1))
      bloom.addColorStop(1, rgba(tone, 0))
      ctx.fillStyle = bloom
      ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2)
    }

    const draw = (s: Settings, shape: Shape) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (state.width < 2 || state.height < 2) return

      const offset = (BLEED + THICKNESS / 2) * state.dpr
      ctx.setTransform(state.dpr, 0, 0, state.dpr, offset, offset)
      ctx.globalCompositeOperation = s.light ? 'source-over' : 'lighter'
      ctx.lineCap = 'butt'

      const speed = Math.abs(state.motion)
      const sign = state.motion >= 0 ? 1 : -1
      const length = Math.min(speed * TRAIL_LENGTH * DURATION_SECONDS, shape.total * 0.6)
      const intensity = state.reveal

      drawTrail(s, shape, state.phase, length, sign, intensity)
      pointAt(shape, state.phase, point)
      drawHead(s, point.x, point.y, intensity)
    }

    const frame = (now: number) => {
      raf = 0
      if (resizePending) {
        resizePending = false
        applyMeasure()
      }
      if (!alive) return

      const s = settingsRef.current
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
      last = now
      const shape = shapeFor()
      const total = shape.total
      const cruise = s.enabled ? total / DURATION_SECONDS : 0
      const revealTarget = s.enabled ? 1 : 0

      state.reveal += (revealTarget - state.reveal) * (1 - Math.exp(-dt / 0.45))
      state.velocity += (cruise - state.velocity) * (1 - Math.exp(-dt / 0.45))
      state.motion = state.velocity
      state.phase = wrap(state.phase + state.velocity * dt, total)

      draw(s, shape)

      const settling = Math.abs(revealTarget - state.reveal) > 0.002
      const moving = Math.abs(state.motion) > 0.05
      const showing = state.reveal > 0.002
      if (
        state.visible &&
        document.visibilityState !== 'hidden' &&
        (settling || (moving && showing))
      ) {
        raf = requestAnimationFrame(frame)
      }
    }

    const wake = () => {
      if (raf || !alive || !state.visible || document.visibilityState === 'hidden') return
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
    wakeRef.current = wake

    const measure = () => {
      resizePending = true
      wake()
    }

    const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    resizeObserver?.observe(host)

    const visibility =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            state.visible = entries.some((entry) => entry.isIntersecting)
            if (state.visible) wake()
          })
        : null
    visibility?.observe(host)

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        cancelAnimationFrame(raf)
        raf = 0
        return
      }
      wake()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    applyMeasure()
    wake()

    return () => {
      alive = false
      wakeRef.current = null
      cancelAnimationFrame(raf)
      resizeObserver?.disconnect()
      visibility?.disconnect()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  useEffect(() => {
    settingsRef.current = {
      enabled: active && !prefersReducedMotion,
      light: resolvedTheme === 'light',
    }
    wakeRef.current?.()
  }, [active, prefersReducedMotion, resolvedTheme])

  return (
    <span
      ref={hostRef}
      aria-hidden="true"
      data-testid="composer-perimeter"
      className={cn('pointer-events-none absolute inset-0 z-10', className)}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute"
        style={{
          top: -BLEED,
          left: -BLEED,
          width: `calc(100% + ${BLEED * 2}px)`,
          height: `calc(100% + ${BLEED * 2}px)`,
        }}
      />
    </span>
  )
}
