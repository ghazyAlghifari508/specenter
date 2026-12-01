import { getBezierPath, Position } from '@xyflow/react'
import { motion } from 'motion/react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'

/** Strong ease-out for entrances; the paired in-out for on-screen movement. */
export const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]
export const EASE_IN_OUT: [number, number, number, number] = [0.77, 0, 0.175, 1]

/** Every miniature uses the same stage height so the 2x2 grid rows align. */
export const ARTIFACT_STAGE_HEIGHT = 'h-[300px] sm:h-[340px] lg:h-[400px]'

export interface CanvasWorld {
  readonly width: number
  readonly height: number
}

export interface ArtifactCamera {
  readonly scale: number
  readonly x: number
  readonly y: number
}

export function cameraAt(frames: readonly ArtifactCamera[], scene: number): ArtifactCamera {
  return frames[scene] ?? frames[0] ?? { scale: 1, x: 0, y: 0 }
}

function useFitScale(world: CanvasWorld, padding: number) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [scale, setScale] = useState(1)

  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver !== 'function') {
      return
    }

    const update = () => {
      const rect = node.getBoundingClientRect()
      const fit = Math.min(
        rect.width / (world.width + padding),
        rect.height / (world.height + padding),
      )
      if (!Number.isFinite(fit) || fit <= 0) {
        return
      }
      setScale(Math.min(Math.max(fit, 0.4), 1.12))
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [world.width, world.height, padding])

  return { ref, scale }
}

/**
 * Fixed-size canvas world scaled into the card, with a Motion camera on top.
 * The world is `aria-hidden`; the stage itself carries the alt description so
 * the miniature is reported as one image rather than a wall of fake UI text.
 */
export function ArtifactStage({
  label,
  world,
  camera,
  cameraOrigin = '50% 0%',
  fadedOut = false,
  className,
  children,
}: {
  label: string
  world: CanvasWorld
  camera: ArtifactCamera
  cameraOrigin?: string
  /** Fades the whole canvas for the clean reset between loops. */
  fadedOut?: boolean
  className?: string
  children: ReactNode
}) {
  const { ref, scale } = useFitScale(world, 24)

  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className={cn('relative h-full w-full overflow-hidden', className)}
    >
      <div
        aria-hidden="true"
        className="absolute top-1/2 left-1/2"
        style={{
          width: world.width,
          height: world.height,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        <motion.div
          className="relative h-full w-full"
          style={{ transformOrigin: cameraOrigin }}
          initial={false}
          animate={{
            scale: camera.scale,
            x: camera.x,
            y: camera.y,
            opacity: fadedOut ? 0 : 1,
          }}
          transition={{
            scale: { duration: 0.9, ease: EASE_IN_OUT },
            x: { duration: 0.9, ease: EASE_IN_OUT },
            y: { duration: 0.9, ease: EASE_IN_OUT },
            opacity: { duration: fadedOut ? 0.3 : 0, ease: EASE_OUT },
          }}
        >
          {children}
        </motion.div>
      </div>
    </div>
  )
}

/** Frame that separates a miniature preview from the card text. */
export function ArtifactPreviewFrame({
  surface,
  className,
  children,
}: {
  surface: 'canvas' | 'panel'
  className?: string
  children: ReactNode
}) {
  return (
    <div
      data-artifact-preview=""
      className={cn(
        'rounded-[10px] border border-border-subtle p-1.5',
        surface === 'canvas' ? 'bg-[var(--canvas-background)]' : 'bg-surface',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Reveals an absolutely positioned block in world units. */
export function RevealBlock({
  visible,
  delay = 0,
  rise = 6,
  duration = 0.42,
  className,
  style,
  children,
}: {
  visible: boolean
  delay?: number
  rise?: number
  duration?: number
  className?: string
  style?: CSSProperties
  children: ReactNode
}) {
  return (
    <motion.div
      className={cn('absolute', className)}
      style={style}
      initial={false}
      animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : rise, scale: visible ? 1 : 0.98 }}
      transition={{
        duration: visible ? duration : 0,
        delay: visible ? delay : 0,
        ease: EASE_OUT,
      }}
    >
      {children}
    </motion.div>
  )
}

/** Reveals one row inside an already formed container. */
export function RevealRow({
  visible,
  delay = 0,
  className,
  style,
  children,
}: {
  visible: boolean
  delay?: number
  className?: string
  style?: CSSProperties
  children: ReactNode
}) {
  return (
    <motion.div
      className={className}
      style={style}
      initial={false}
      animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : 3 }}
      transition={{ duration: visible ? 0.28 : 0, delay: visible ? delay : 0, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  )
}

function CanvasHandle({ position }: { position: 'top' | 'bottom' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute left-1/2 h-[5px] w-[5px] -translate-x-1/2 rounded-full border border-canvas-edge bg-canvas-node',
        position === 'top' ? '-top-[2.5px]' : '-bottom-[2.5px]',
      )}
    />
  )
}

export function ProductRootNode({
  title,
  meta,
  icon: Icon,
  selected = false,
}: {
  title: string
  meta: string
  icon: LucideIcon
  selected?: boolean
}) {
  return (
    <div
      className={cn(
        'relative flex h-full w-full items-center gap-2 rounded-[10px] border bg-canvas-node px-2.5 transition-[border-color,box-shadow,background-color] duration-200',
        selected
          ? 'border-accent bg-accent-soft/20 shadow-[0_0_0_2px_rgba(0,184,237,0.18)]'
          : 'border-canvas-node-border',
      )}
    >
      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-accent-soft text-accent">
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] leading-[16px] font-medium text-foreground">{title}</p>
        <p className="truncate text-[10px] leading-[13px] text-foreground-secondary">{meta}</p>
      </div>
      <CanvasHandle position="bottom" />
    </div>
  )
}

export function FeatureNodeChrome({
  label,
  icon: Icon,
  meta,
  selected = false,
  showBottomHandle = true,
}: {
  label: string
  icon: LucideIcon
  meta: string
  selected?: boolean
  showBottomHandle?: boolean
}) {
  return (
    <div
      className={cn(
        'relative flex h-full w-full items-center gap-2 rounded-[9px] border bg-canvas-node px-2 transition-[border-color,box-shadow,background-color] duration-200',
        selected
          ? 'border-accent bg-accent-soft/20 shadow-[0_0_0_2px_rgba(0,184,237,0.18)]'
          : 'border-canvas-node-border',
      )}
    >
      <CanvasHandle position="top" />
      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-surface-muted text-foreground-secondary">
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] leading-[15px] font-medium text-foreground">{label}</p>
        <p className="truncate text-[9.5px] leading-[12px] text-foreground-muted">{meta}</p>
      </div>
      {showBottomHandle ? <CanvasHandle position="bottom" /> : null}
    </div>
  )
}

export function ContainerChrome({
  title,
  count,
  tone,
  showBottomHandle = false,
  selected = false,
  children,
}: {
  title: string
  count: number
  tone: 'subfeature' | 'task'
  showBottomHandle?: boolean
  selected?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'relative flex h-full w-full flex-col rounded-[9px] border px-1 pt-1.5 pb-1.5 transition-[border-color,box-shadow,background-color] duration-200',
        selected
          ? 'border-accent bg-accent-soft/20 shadow-[0_0_0_2px_rgba(0,184,237,0.18)]'
          : tone === 'task'
            ? 'border-border-strong bg-canvas-node shadow-[0_1px_2px_rgba(23,23,23,0.05)]'
            : 'border-canvas-node-border bg-canvas-surface/70',
      )}
    >
      <CanvasHandle position="top" />
      <div className="flex h-[13px] shrink-0 items-center justify-between px-1 pb-1 leading-[13px]">
        <span className="text-[8.5px] font-medium tracking-[0.08em] text-foreground-muted uppercase">
          {title}
        </span>
        <span className="font-mono text-[8.5px] leading-[13px] text-foreground-muted">{count}</span>
      </div>
      <div
        className={cn(
          'mt-1 flex min-h-0 flex-1 flex-col',
          tone === 'task' ? 'gap-[2px]' : 'gap-[3px]',
        )}
      >
        {children}
      </div>
      {showBottomHandle ? <CanvasHandle position="bottom" /> : null}
    </div>
  )
}

export function SubfeatureRowChrome({
  label,
  code,
  selected = false,
}: {
  label: string
  code?: string
  selected?: boolean
}) {
  return (
    <div
      className={cn(
        'flex h-full w-full items-center gap-1 rounded-[6px] border px-1 transition-[border-color,box-shadow,background-color] duration-200',
        selected
          ? 'border-accent bg-accent-soft/40 shadow-[0_0_0_2px_rgba(0,184,237,0.14)]'
          : 'border-border-subtle bg-canvas-node',
      )}
    >
      <span className="min-w-0 flex-1 truncate text-[11px] leading-[13px] text-foreground">
        {label}
      </span>
      {code ? (
        <span className="shrink-0 font-mono text-[8.5px] text-foreground-muted">{code}</span>
      ) : null}
    </div>
  )
}

export function TaskRowChrome({
  code,
  label,
  selected = false,
}: {
  code: string
  label: string
  selected?: boolean
}) {
  return (
    <div
      className={cn(
        'flex h-full w-full items-center gap-1 rounded-[5px] border px-1 transition-[border-color,box-shadow,background-color] duration-200',
        selected
          ? 'border-accent bg-accent-soft/40 shadow-[0_0_0_2px_rgba(0,184,237,0.14)]'
          : 'border-border-subtle bg-canvas-node',
      )}
    >
      <span className="shrink-0 font-mono text-[8.5px] text-foreground-muted">{code}</span>
      <span className="min-w-0 flex-1 truncate text-[10.5px] leading-[12px] text-foreground">
        {label}
      </span>
    </div>
  )
}

/** Vertical cable with progressive draw and an optional travelling light. */
export function CanvasCable({
  from,
  to,
  drawn,
  delay = 0,
  duration = 1.05,
  curvature = 0.4,
  showBeam = false,
  beamDelay = 0,
}: {
  from: { x: number; y: number }
  to: { x: number; y: number }
  drawn: boolean
  delay?: number
  duration?: number
  curvature?: number
  showBeam?: boolean
  beamDelay?: number
}) {
  const [path] = getBezierPath({
    sourceX: from.x,
    sourceY: from.y,
    sourcePosition: Position.Bottom,
    targetX: to.x,
    targetY: to.y,
    targetPosition: Position.Top,
    curvature,
  })

  return (
    <>
      <motion.path
        d={path}
        fill="none"
        stroke="var(--canvas-edge)"
        strokeWidth={1.5}
        strokeLinecap="round"
        initial={false}
        animate={{ pathLength: drawn ? 1 : 0 }}
        transition={{ duration: drawn ? duration : 0, delay: drawn ? delay : 0, ease: EASE_OUT }}
      />
      {showBeam ? (
        <path
          d={path}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2}
          strokeLinecap="round"
          pathLength={1}
          className="artifact-beam"
          style={{ animationDelay: `${beamDelay}s` }}
        />
      ) : null}
    </>
  )
}

/** Word-level progressive reveal for document copy. */
export function RevealWords({
  text,
  visible,
  delay = 0,
  caret = false,
  caretBlink = false,
  className,
}: {
  text: string
  visible: boolean
  delay?: number
  caret?: boolean
  /** Blink is ambient motion: off when paused, offscreen, or reduced motion. */
  caretBlink?: boolean
  className?: string
}) {
  const words = text.split(' ')
  return (
    <p className={className}>
      {words.map((word, index) => (
        <motion.span
          key={`${word}-${index}`}
          className="inline-block"
          initial={false}
          animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : 2 }}
          transition={{
            duration: visible ? 0.26 : 0,
            delay: visible ? delay + index * 0.035 : 0,
            ease: EASE_OUT,
          }}
        >
          {index < words.length - 1 ? `${word}\u00A0` : word}
        </motion.span>
      ))}
      {caret ? (
        <span
          className={cn(
            'ml-0.5 inline-block h-[11px] w-[1.5px] translate-y-[2px] bg-accent',
            caretBlink && 'animate-caret-blink',
          )}
        />
      ) : null}
    </p>
  )
}

/** Decorative pointer; nothing it does is interactive. */
export function SimCursor({
  x,
  y,
  visible,
  duration = 0.85,
}: {
  x: number
  y: number
  visible: boolean
  duration?: number
}) {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-30"
      initial={false}
      animate={{ x, y, opacity: visible ? 1 : 0 }}
      transition={{
        x: { duration, ease: EASE_IN_OUT },
        y: { duration, ease: EASE_IN_OUT },
        opacity: { duration: 0.3, ease: EASE_OUT },
      }}
    >
      <svg width="14" height="17" viewBox="0 0 14 17" fill="none">
        <path
          d="M1.4 1.4L11.9 8.6L7 9.7L4.9 15L1.4 1.4Z"
          fill="var(--foreground)"
          stroke="var(--surface)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    </motion.div>
  )
}

const PULSE_SCALE = [0.5, 1.9]
const PULSE_OPACITY = [0.5, 0]

/** One restrained click ring at a simulated interaction point. */
export function ClickPulse({
  x,
  y,
  active,
  delay = 0,
}: {
  x: number
  y: number
  active: boolean
  delay?: number
}) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute z-20"
      style={{ left: x - 8, top: y - 8 }}
    >
      <motion.span
        className="block size-4 rounded-full border border-accent"
        initial={false}
        animate={
          active ? { scale: PULSE_SCALE, opacity: PULSE_OPACITY } : { scale: 0.5, opacity: 0 }
        }
        transition={active ? { duration: 0.65, delay, ease: EASE_OUT } : { duration: 0 }}
      />
    </span>
  )
}
