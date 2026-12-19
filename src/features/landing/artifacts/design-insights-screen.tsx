import { motion } from 'motion/react'
import {
  CATEGORY_BREAKDOWN,
  CATEGORY_HOUSING,
  type TransactionCategory,
} from './design-expense-tracker-data'
import {
  DESIGN_DISPLAY_FONT,
  DESIGN_PALETTE,
  DesignScreenFrame,
  ScreenReveal,
  ScreenSectionLabel,
  ScreenTopBar,
} from './design-screen-shell'
import { EASE_OUT } from './primitives'

interface DonutSegment {
  readonly category: TransactionCategory
  readonly dash: number
  readonly offset: number
}

const DONUT_SIZE = 84
const DONUT_RADIUS = 31
const DONUT_STROKE = 11

const DONUT_SEGMENTS: readonly DonutSegment[] = (() => {
  let offset = 0
  return CATEGORY_BREAKDOWN.map((category) => {
    const dash = Math.max(category.share - 1, 1)
    const segment = { category, dash, offset }
    offset += category.share
    return segment
  })
})()

export interface ExpenseTrackerInsightsScreenProps {
  readonly navVisible?: boolean
  readonly contentVisible?: boolean
}

/**
 * Screen 3 of the Design preview: the analytics page of the same Expense
 * Tracker product. A spending distribution donut and category breakdown use a
 * distinct composition from the dashboard and transactions screens.
 */
export function ExpenseTrackerInsightsScreen({
  navVisible = true,
  contentVisible = true,
}: ExpenseTrackerInsightsScreenProps) {
  return (
    <DesignScreenFrame screen="insights" activeNav="Insights">
      <div className="flex h-full flex-col px-[14px] py-[12px]">
        <ScreenReveal visible={navVisible} rise={3} duration={0.38}>
          <ScreenTopBar chapter="Expense Tracker" right="August 2026" />
        </ScreenReveal>

        <ScreenReveal visible={contentVisible} delay={0.06} rise={5} className="mt-[14px]">
          <h4
            className="text-[23px] leading-[1.05] font-medium tracking-[-0.025em]"
            style={{ color: DESIGN_PALETTE.foreground, fontFamily: DESIGN_DISPLAY_FONT }}
          >
            Insights
          </h4>
          <p
            className="mt-[4px] text-[8.5px] leading-[1.35]"
            style={{ color: DESIGN_PALETTE.foregroundSecondary }}
          >
            Where your money went this August.
          </p>
        </ScreenReveal>

        <ScreenReveal visible={contentVisible} delay={0.14} rise={5} className="mt-[11px]">
          <div
            className="rounded-[10px] border px-[11px] py-[10px]"
            style={{
              borderColor: DESIGN_PALETTE.line,
              background: DESIGN_PALETTE.surfaceElevated,
            }}
          >
            <div className="flex items-baseline justify-between">
              <p
                className="text-[9.5px] leading-none font-semibold tracking-[-0.01em]"
                style={{ color: DESIGN_PALETTE.foreground }}
              >
                Spending distribution
              </p>
              <ScreenSectionLabel>August</ScreenSectionLabel>
            </div>

            <div className="mt-[9px] flex items-center gap-[14px]">
              <div className="relative size-[84px] shrink-0">
                <svg
                  width={DONUT_SIZE}
                  height={DONUT_SIZE}
                  viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}
                  className="-rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx={DONUT_SIZE / 2}
                    cy={DONUT_SIZE / 2}
                    r={DONUT_RADIUS}
                    fill="none"
                    stroke={DESIGN_PALETTE.line}
                    strokeWidth={DONUT_STROKE}
                  />
                  {DONUT_SEGMENTS.map((segment, index) => (
                    <motion.circle
                      key={segment.category.id}
                      cx={DONUT_SIZE / 2}
                      cy={DONUT_SIZE / 2}
                      r={DONUT_RADIUS}
                      fill="none"
                      stroke={segment.category.color}
                      strokeWidth={DONUT_STROKE}
                      pathLength={100}
                      strokeDasharray={`${segment.dash} ${100 - segment.dash}`}
                      strokeDashoffset={-(segment.offset + 0.5)}
                      initial={false}
                      animate={{ opacity: contentVisible ? 1 : 0 }}
                      transition={{
                        duration: 0.35,
                        delay: contentVisible ? 0.12 + index * 0.05 : 0,
                        ease: EASE_OUT,
                      }}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    className="text-[12.5px] leading-none font-semibold tracking-[-0.02em] tabular-nums"
                    style={{ color: DESIGN_PALETTE.foreground }}
                  >
                    $2,685
                  </span>
                  <span
                    className="mt-[3px] text-[6.4px] leading-none font-medium tracking-[0.07em] uppercase"
                    style={{ color: DESIGN_PALETTE.foregroundMuted }}
                  >
                    total spent
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className="text-[6.8px] leading-none font-semibold tracking-[0.1em] uppercase"
                  style={{ color: DESIGN_PALETTE.foregroundMuted }}
                >
                  Top category
                </p>
                <p
                  className="mt-[5px] text-[16px] leading-none font-medium tracking-[-0.02em]"
                  style={{ color: DESIGN_PALETTE.foreground, fontFamily: DESIGN_DISPLAY_FONT }}
                >
                  {CATEGORY_HOUSING.label}
                </p>
                <p
                  className="mt-[5px] text-[8px] leading-[1.35] tabular-nums"
                  style={{ color: DESIGN_PALETTE.foregroundSecondary }}
                >
                  {CATEGORY_HOUSING.amount} · {CATEGORY_HOUSING.share}% of spending
                </p>
                <div className="my-[8px] h-px w-full" style={{ background: DESIGN_PALETTE.line }} />
                <p
                  className="text-[7.6px] leading-[1.4]"
                  style={{ color: DESIGN_PALETTE.foregroundSecondary }}
                >
                  Essentials account for <span className="font-semibold">68%</span> of monthly
                  spending.
                </p>
              </div>
            </div>
          </div>
        </ScreenReveal>

        <ScreenReveal visible={contentVisible} delay={0.22} rise={5} className="mt-[10px] min-h-0">
          <div className="flex items-baseline justify-between">
            <p
              className="text-[9.5px] leading-none font-semibold tracking-[-0.01em]"
              style={{ color: DESIGN_PALETTE.foreground }}
            >
              Category breakdown
            </p>
            <ScreenSectionLabel>{CATEGORY_BREAKDOWN.length} categories</ScreenSectionLabel>
          </div>

          <div className="mt-[7px] flex flex-col">
            {CATEGORY_BREAKDOWN.map((category, index) => (
              <motion.div
                key={category.id}
                className="flex items-center gap-[7px] py-[4px]"
                style={{
                  borderTop: index === 0 ? undefined : `1px solid ${DESIGN_PALETTE.line}`,
                }}
                initial={false}
                animate={{ opacity: contentVisible ? 1 : 0 }}
                transition={{
                  duration: 0.3,
                  delay: contentVisible ? 0.28 + index * 0.045 : 0,
                  ease: EASE_OUT,
                }}
              >
                <span
                  className="size-[7px] shrink-0 rounded-[2px]"
                  style={{ background: category.color }}
                  aria-hidden="true"
                />
                <span
                  className="min-w-0 flex-1 truncate text-[8.5px] leading-none font-medium"
                  style={{ color: DESIGN_PALETTE.foreground }}
                >
                  {category.label}
                </span>
                <span
                  className="w-[25px] shrink-0 text-right text-[8px] leading-none font-semibold tabular-nums"
                  style={{ color: DESIGN_PALETTE.foreground }}
                >
                  {category.share}%
                </span>
                <span
                  className="w-[48px] shrink-0 text-right text-[7.6px] leading-none tabular-nums"
                  style={{ color: DESIGN_PALETTE.foregroundSecondary }}
                >
                  {category.amount}
                </span>
              </motion.div>
            ))}
          </div>
        </ScreenReveal>

        <ScreenReveal visible={contentVisible} delay={0.32} rise={4} className="mt-auto pt-[10px]">
          <div
            className="flex items-center justify-between gap-2 border-t pt-[9px]"
            style={{ borderColor: DESIGN_PALETTE.line }}
          >
            <p
              className="text-[8px] leading-[1.35]"
              style={{ color: DESIGN_PALETTE.foregroundSecondary }}
            >
              Dining is down 8% from July.
            </p>
            <span
              className="shrink-0 text-[7px] leading-none font-medium tracking-[0.08em] uppercase"
              style={{ color: DESIGN_PALETTE.foregroundMuted }}
            >
              Monthly note
            </span>
          </div>
        </ScreenReveal>
      </div>
    </DesignScreenFrame>
  )
}
