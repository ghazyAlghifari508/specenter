import { type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import type { CSSProperties, ReactNode } from 'react'
import { DESIGN_NAV_ITEMS } from './design-expense-tracker-data'
import { EASE_OUT } from './primitives'

export const DESIGN_SCREEN_WIDTH = 340
export const DESIGN_SCREEN_HEIGHT = 420

/** Monochromatic palette using theme CSS variables — matches Task Canvas illustration style. */
export const DESIGN_PALETTE = {
  canvas: 'var(--canvas-background)',
  grid: 'var(--canvas-grid)',
  surface: 'var(--surface)',
  surfaceMuted: 'var(--surface-subtle)',
  surfaceElevated: 'var(--surface-elevated)',
  foreground: 'var(--foreground)',
  foregroundSecondary: 'var(--foreground-secondary)',
  foregroundMuted: 'var(--foreground-muted)',
  border: 'var(--border)',
  borderSubtle: 'var(--border-subtle)',
  borderStrong: 'var(--border-strong)',
  accent: 'var(--accent)',
  accentSubtle: 'var(--accent-subtle)',
  income: 'var(--success)',
  ink: 'var(--foreground)',
  inkSoft: 'var(--foreground-secondary)',
  muted: 'var(--foreground-muted)',
  screenBorder: 'var(--border-strong)',
  screenSurface: 'var(--surface)',
  line: 'var(--border-subtle)',
  lineStrong: 'var(--border)',
  /** Chart fill: muted accent */
  chartFill: 'var(--accent)',
  chartFillMuted: 'var(--accent-subtle)',
  /** Sidebar background — same muted surface as canvas node backgrounds */
  sidebarSurface: 'var(--canvas-surface)',
  /** Navigation icon hover/selected */
  navSelected: 'var(--accent)',
  navIcon: 'var(--foreground-muted)',
  /** Category glyph colors */
  categoryHousing: 'var(--accent)',
  categoryGroceries: 'var(--foreground-secondary)',
  categoryDining: 'var(--foreground-muted)',
  categoryTransport: 'var(--border-strong)',
  categorySubscriptions: 'var(--foreground-muted)',
  categoryOther: 'var(--border)',
  categoryIncome: 'var(--success)',
} as const

export const DESIGN_DISPLAY_FONT = '"Inter", "SF Pro Text", "Segoe UI", system-ui, sans-serif'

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
        background: DESIGN_PALETTE.sidebarSurface,
        borderColor: DESIGN_PALETTE.borderSubtle,
      }}
    >
      <div className="flex flex-col items-center gap-3">
        <span
          className="flex size-[28px] items-center justify-center rounded-[8px] border text-[11px] font-bold tracking-tight"
          style={{
            background: DESIGN_PALETTE.surfaceElevated,
            borderColor: DESIGN_PALETTE.border,
            color: DESIGN_PALETTE.foreground,
            borderWidth: 1,
          }}
        >
          E
        </span>

        <nav className="flex flex-col items-center gap-1.5" aria-label={`${active} navigation`}>
          {DESIGN_NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const selected = item.label === active
            return (
              <span
                key={item.label}
                title={item.label}
                className="flex size-[28px] items-center justify-center rounded-[7px] transition-colors duration-200"
                style={{
                  background: selected ? DESIGN_PALETTE.accentSubtle : 'transparent',
                  color: selected ? DESIGN_PALETTE.accent : DESIGN_PALETTE.navIcon,
                }}
              >
                <Icon size={14} strokeWidth={1.8} aria-hidden="true" />
              </span>
            )
          })}
        </nav>
      </div>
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
      className="relative flex shrink-0 overflow-hidden rounded-[10px]"
      style={{
        width: DESIGN_SCREEN_WIDTH,
        height: DESIGN_SCREEN_HEIGHT,
        background: DESIGN_PALETTE.surface,
        color: DESIGN_PALETTE.foreground,
        border: `1px solid ${DESIGN_PALETTE.screenBorder}`,
        boxShadow: '0 8px 24px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)',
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
          className="text-[11px] leading-none font-semibold tracking-[-0.01em]"
          style={{ color: DESIGN_PALETTE.foreground }}
        >
          {chapter}
        </span>
      </span>
      <span className="text-[7.5px] leading-none" style={{ color: DESIGN_PALETTE.foregroundMuted }}>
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
      className="flex shrink-0 items-center justify-center rounded-[6px] border"
      style={{
        width: size,
        height: size,
        background: `${color}14`,
        color,
        borderColor: `${color}28`,
        borderWidth: 1,
      }}
    >
      <Icon size={size * 0.5} strokeWidth={1.9} aria-hidden="true" />
    </span>
  )
}

export function ScreenSectionLabel({ children }: { readonly children: ReactNode }) {
  return (
    <span
      className="text-[7px] leading-none font-medium tracking-[0.08em] uppercase"
      style={{ color: DESIGN_PALETTE.foregroundMuted }}
    >
      {children}
    </span>
  )
}
