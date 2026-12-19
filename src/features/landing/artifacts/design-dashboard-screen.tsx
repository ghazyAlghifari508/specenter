import { ArrowUpRight } from 'lucide-react'
import { motion } from 'motion/react'
import { RECENT_ACTIVITY, SPENDING_MONTHS } from './design-expense-tracker-data'
import {
  CategoryGlyph,
  DESIGN_DISPLAY_FONT,
  DESIGN_PALETTE,
  DesignScreenFrame,
  ScreenReveal,
  ScreenSectionLabel,
  ScreenTopBar,
} from './design-screen-shell'
import { EASE_OUT } from './primitives'

const MAX_SPENDING = Math.max(...SPENDING_MONTHS.map((month) => month.amount))
const CURRENT_MONTH = SPENDING_MONTHS[SPENDING_MONTHS.length - 1]

const METRICS = [
  { label: 'Total balance', value: '$18,420', delta: '+4.2%' },
  { label: 'Income', value: '$6,240', delta: '+$2,400' },
  { label: 'Spending', value: '$2,685', delta: '-6.1%' },
] as const

const ACTIVITY = RECENT_ACTIVITY.slice(0, 3)

export interface ExpenseTrackerDashboardScreenProps {
  readonly navVisible?: boolean
  readonly introVisible?: boolean
  readonly dataVisible?: boolean
}

/**
 * Screen 1 of the Design preview: a complete Expense Tracker overview with
 * editorial hierarchy, summary figures, a monthly spending chart, and recent
 * account activity. Purely presentational—no controls or editor affordances.
 */
export function ExpenseTrackerDashboardScreen({
  navVisible = true,
  introVisible = true,
  dataVisible = true,
}: ExpenseTrackerDashboardScreenProps) {
  return (
    <DesignScreenFrame screen="dashboard" activeNav="Overview">
      <div className="flex h-full flex-col px-[14px] py-[12px]">
        <ScreenReveal visible={navVisible} rise={3} duration={0.38}>
          <ScreenTopBar chapter="Expense Tracker" right="August 2026" />
        </ScreenReveal>

        <ScreenReveal visible={introVisible} delay={0.06} rise={6} className="mt-[14px]">
          <p
            className="text-[7.5px] leading-none font-semibold tracking-[0.13em] uppercase"
            style={{ color: DESIGN_PALETTE.foregroundMuted }}
          >
            Monthly overview
          </p>
          <h4
            className="mt-[5px] text-[23px] leading-[1.05] font-medium tracking-[-0.025em]"
            style={{ color: DESIGN_PALETTE.foreground, fontFamily: DESIGN_DISPLAY_FONT }}
          >
            Good morning, Maya
          </h4>
          <p
            className="mt-[4px] text-[8.5px] leading-[1.35]"
            style={{ color: DESIGN_PALETTE.foregroundSecondary }}
          >
            Your finances at a glance this August.
          </p>
        </ScreenReveal>

        <ScreenReveal visible={dataVisible} delay={0.04} rise={5} className="mt-[11px]">
          <div
            className="grid grid-cols-3 overflow-hidden rounded-[10px] border"
            style={{
              borderColor: DESIGN_PALETTE.line,
              background: DESIGN_PALETTE.surfaceElevated,
            }}
          >
            {METRICS.map((metric, index) => (
              <div
                key={metric.label}
                className="min-w-0 px-[9px] py-[8px]"
                style={{
                  borderLeft: index === 0 ? undefined : `1px solid ${DESIGN_PALETTE.line}`,
                }}
              >
                <p
                  className="truncate text-[6.8px] leading-none font-medium tracking-[0.04em] uppercase"
                  style={{ color: DESIGN_PALETTE.foregroundMuted }}
                >
                  {metric.label}
                </p>
                <p
                  className="mt-[6px] text-[12.5px] leading-none font-semibold tracking-[-0.02em] tabular-nums"
                  style={{ color: DESIGN_PALETTE.foreground }}
                >
                  {metric.value}
                </p>
                <p
                  className="mt-[5px] flex items-center gap-[2px] text-[7px] leading-none font-medium tabular-nums"
                  style={{
                    color: metric.delta.startsWith('-')
                      ? DESIGN_PALETTE.foregroundSecondary
                      : DESIGN_PALETTE.income,
                  }}
                >
                  {metric.delta.startsWith('-') ? null : (
                    <ArrowUpRight size={8} strokeWidth={2} aria-hidden="true" />
                  )}
                  {metric.delta} vs Jul
                </p>
              </div>
            ))}
          </div>
        </ScreenReveal>

        <ScreenReveal visible={dataVisible} delay={0.06} rise={6} className="mt-[10px]">
          <div
            className="rounded-[10px] border px-[11px] py-[10px]"
            style={{
              borderColor: DESIGN_PALETTE.line,
              background: DESIGN_PALETTE.surfaceElevated,
            }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <p
                className="text-[9.5px] leading-none font-semibold tracking-[-0.01em]"
                style={{ color: DESIGN_PALETTE.foreground }}
              >
                Spending overview
              </p>
              <p
                className="text-[7.5px] leading-none tabular-nums"
                style={{ color: DESIGN_PALETTE.foregroundMuted }}
              >
                {CURRENT_MONTH ? `${CURRENT_MONTH.label} · $2,685` : '$2,685'}
              </p>
            </div>

            <div className="mt-[9px] flex h-[58px] items-end gap-[7px]">
              {SPENDING_MONTHS.map((month, index) => {
                const isCurrent = index === SPENDING_MONTHS.length - 1
                const height = Math.max(18, Math.round((month.amount / MAX_SPENDING) * 100))
                return (
                  <div
                    key={month.label}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-[5px]"
                  >
                    <div className="relative flex h-[42px] w-full items-end justify-center">
                      <div
                        className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                        aria-hidden="true"
                      >
                        <span
                          className="block border-t"
                          style={{ borderColor: DESIGN_PALETTE.line, opacity: 0.7 }}
                        />
                        <span
                          className="block border-t"
                          style={{ borderColor: DESIGN_PALETTE.line, opacity: 0.55 }}
                        />
                        <span
                          className="block border-t"
                          style={{ borderColor: DESIGN_PALETTE.line, opacity: 0.4 }}
                        />
                      </div>
                      <motion.span
                        className="relative block w-[11px] rounded-t-[3px]"
                        style={{
                          height: `${height}%`,
                          background: isCurrent
                            ? DESIGN_PALETTE.chartFill
                            : DESIGN_PALETTE.chartFillMuted,
                          transformOrigin: 'bottom',
                        }}
                        initial={false}
                        animate={{ scaleY: dataVisible ? 1 : 0 }}
                        transition={{
                          duration: 0.55,
                          delay: dataVisible ? 0.1 + index * 0.045 : 0,
                          ease: EASE_OUT,
                        }}
                      />
                    </div>
                    <span
                      className="text-[6.5px] leading-none font-medium"
                      style={{
                        color: isCurrent
                          ? DESIGN_PALETTE.foreground
                          : DESIGN_PALETTE.foregroundMuted,
                      }}
                    >
                      {month.label}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </ScreenReveal>

        <ScreenReveal visible={dataVisible} delay={0.17} rise={6} className="mt-[10px] min-h-0">
          <div className="flex items-baseline justify-between">
            <p
              className="text-[9.5px] leading-none font-semibold tracking-[-0.01em]"
              style={{ color: DESIGN_PALETTE.foreground }}
            >
              Recent activity
            </p>
            <ScreenSectionLabel>August</ScreenSectionLabel>
          </div>

          <div className="mt-[8px] flex flex-col">
            {ACTIVITY.map((item, index) => (
              <motion.div
                key={item.id}
                className="flex items-center gap-[8px] py-[5px]"
                style={{
                  borderTop: index === 0 ? undefined : `1px solid ${DESIGN_PALETTE.line}`,
                }}
                initial={false}
                animate={{ opacity: dataVisible ? 1 : 0 }}
                transition={{
                  duration: 0.3,
                  delay: dataVisible ? 0.22 + index * 0.06 : 0,
                  ease: EASE_OUT,
                }}
              >
                <CategoryGlyph icon={item.category.icon} color={item.category.color} size={23} />
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-[8.6px] leading-[11px] font-semibold"
                    style={{ color: DESIGN_PALETTE.foreground }}
                  >
                    {item.merchant}
                  </p>
                  <p
                    className="mt-[1px] truncate text-[7.2px] leading-[10px]"
                    style={{ color: DESIGN_PALETTE.foregroundSecondary }}
                  >
                    {item.meta}
                  </p>
                </div>
                <span
                  className="shrink-0 text-[8.4px] leading-none font-semibold tabular-nums"
                  style={{
                    color: item.positive ? DESIGN_PALETTE.income : DESIGN_PALETTE.foreground,
                  }}
                >
                  {item.amount}
                </span>
              </motion.div>
            ))}
          </div>
        </ScreenReveal>
      </div>
    </DesignScreenFrame>
  )
}
