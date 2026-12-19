import { Leaf, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import type { CSSProperties, ReactNode } from 'react'
import { DESIGN_NAV_ITEMS } from './design-expense-tracker-data'
import { EASE_OUT } from './primitives'

export const DESIGN_SCREEN_WIDTH = 340
export const DESIGN_SCREEN_HEIGHT = 420

export const DESIGN_PALETTE = {
  canvas: '#151a17',
  paper: '#f7f2e8',
  paperRaised: '#fcf9f2',
  paperMuted: '#efe9dc',
  ink: '#1c2a23',
  inkSoft: '#46564d',
  muted: '#7d877f',
  line: '#e3ddcf',
  lineStrong: '#d4cdbd',
  forest: '#234a3b',
  forestDeep: '#18372b',
  sage: '#74917a',
  sageSoft: '#dce6da',
  sageWash: '#e9efe6',
  sand: '#b78d5d',
  sandSoft: '#f1e7d6',
  clay: '#ad684d',
  income: '#2f7254',
  white: '#ffffff',
  screenBorder: '#3c4a42',
} as const

export const DESIGN_DISPLAY_FONT =
  '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif'

interface ScreenRevealProps {
  readonly visible: boolean
  readonly delay?: number
  readonly rise?: number
  readonly duration?: number
  readonly exitDuration?: number
  readonly className?: string
  readonly style?: CSSProperties
  readonly children: ReactNode
}

/** Reveals one assembled piece of a screen without remounting its layout. */
export function ScreenReveal({
  visible,
  delay = 0,
  rise = 5,
  duration = 0.44,
  exitDuration = 0.24,
  className,
  style,
  children,
}: ScreenRevealProps) {
  return (
    <motion.div
      className={className}
      style={style}
      initial={false}
      animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : rise }}
      transition={
        visible
          ? { duration, delay, ease: EASE_OUT }
          : { duration: exitDuration, delay: 0, ease: EASE_OUT }
      }
    >
      {children}
    </motion.div>
  )
}

export function ScreenSidebar({ active }: { readonly active: string }) {
  return (
    <aside
      className="flex h-full w-[56px] shrink-0 flex-col items-center justify-between border-r py-3"
      style={{
        background: DESIGN_PALETTE.paperMuted,
        borderColor: DESIGN_PALETTE.line,
      }}
    >
      <div className="flex flex-col items-center gap-3">
        <span
          className="flex size-[28px] items-center justify-center rounded-[9px]"
          style={{ background: DESIGN_PALETTE.forest, color: DESIGN_PALETTE.paper }}
        >
          <Leaf size={15} strokeWidth={1.9} aria-hidden="true" />
        </span>

        <nav className="flex flex-col items-center gap-1.5" aria-label={`${active} navigation`}>
          {DESIGN_NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const selected = item.label === active
            return (
              <span
                key={item.label}
                title={item.label}
                className="flex size-[28px] items-center justify-center rounded-[8px]"
                style={{
                  background: selected ? DESIGN_PALETTE.forest : 'transparent',
                  color: selected ? DESIGN_PALETTE.paper : DESIGN_PALETTE.muted,
                }}
              >
                <Icon size={14} strokeWidth={1.8} aria-hidden="true" />
              </span>
            )
          })}
        </nav>
      </div>

      <span
        className="flex size-[27px] items-center justify-center rounded-full text-[9px] font-semibold"
        style={{
          background: DESIGN_PALETTE.sandSoft,
          color: DESIGN_PALETTE.forestDeep,
          border: `1px solid ${DESIGN_PALETTE.lineStrong}`,
        }}
      >
        ML
      </span>
    </aside>
  )
}

/** Shared chrome: same surface, navigation feel, and typography across screens. */
export function DesignScreenFrame({
  screen,
  activeNav,
  children,
}: {
  readonly screen: 'dashboard' | 'transactions' | 'insights'
  readonly activeNav: string
  readonly children: ReactNode
}) {
  return (
    <section
      data-design-screen={screen}
      className="relative flex shrink-0 overflow-hidden rounded-[16px]"
      style={{
        width: DESIGN_SCREEN_WIDTH,
        height: DESIGN_SCREEN_HEIGHT,
        background: DESIGN_PALETTE.paper,
        color: DESIGN_PALETTE.ink,
        border: `1px solid ${DESIGN_PALETTE.screenBorder}`,
        boxShadow: '0 20px 44px rgba(0, 0, 0, 0.36), 0 1px 0 rgba(255, 255, 255, 0.35) inset',
      }}
    >
      <ScreenSidebar active={activeNav} />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </section>
  )
}

export function ScreenTopBar({
  chapter,
  right,
}: {
  readonly chapter: string
  readonly right: string
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex items-baseline gap-1">
        <span
          className="text-[12.5px] leading-none font-semibold tracking-[-0.02em]"
          style={{ color: DESIGN_PALETTE.forest, fontFamily: DESIGN_DISPLAY_FONT }}
        >
          Sage
        </span>
        <span
          className="text-[7.5px] leading-none font-medium tracking-[0.12em] uppercase"
          style={{ color: DESIGN_PALETTE.muted }}
        >
          {chapter}
        </span>
      </span>
      <span className="text-[8px] leading-none" style={{ color: DESIGN_PALETTE.muted }}>
        {right}
      </span>
    </div>
  )
}

export function CategoryGlyph({
  icon: Icon,
  color,
  size = 24,
}: {
  readonly icon: LucideIcon
  readonly color: string
  readonly size?: number
}) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[7px]"
      style={{
        width: size,
        height: size,
        background: `${color}1c`,
        color,
      }}
    >
      <Icon size={size * 0.5} strokeWidth={1.9} aria-hidden="true" />
    </span>
  )
}

export function ScreenSectionLabel({ children }: { readonly children: ReactNode }) {
  return (
    <span
      className="text-[7.5px] leading-none font-semibold tracking-[0.11em] uppercase"
      style={{ color: DESIGN_PALETTE.muted }}
    >
      {children}
    </span>
  )
}
