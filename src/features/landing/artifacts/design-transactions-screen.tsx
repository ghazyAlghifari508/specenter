import { motion } from 'motion/react'
import { TRANSACTION_ENTRIES } from './design-expense-tracker-data'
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

const SUMMARY = [
  { label: 'Income', value: '+$6,240', tone: DESIGN_PALETTE.income },
  { label: 'Spending', value: '-$2,685', tone: DESIGN_PALETTE.foreground },
  { label: 'Net saved', value: '+$3,555', tone: DESIGN_PALETTE.income },
] as const

export interface ExpenseTrackerTransactionsScreenProps {
  readonly navVisible?: boolean
  readonly contentVisible?: boolean
}

/**
 * Screen 2 of the Design preview: the transaction ledger of the same Expense
 * Tracker product. Rows distinguish income from expense and carry category,
 * date, and amount without introducing interactive controls.
 */
export function ExpenseTrackerTransactionsScreen({
  navVisible = true,
  contentVisible = true,
}: ExpenseTrackerTransactionsScreenProps) {
  return (
    <DesignScreenFrame screen="transactions" activeNav="Transactions">
      <div className="flex h-full flex-col px-[14px] py-[12px]">
        <ScreenReveal visible={navVisible} rise={3} duration={0.38}>
          <ScreenTopBar chapter="Expense Tracker" right="August 2026" />
        </ScreenReveal>

        <ScreenReveal visible={contentVisible} delay={0.06} rise={5} className="mt-[14px]">
          <h4
            className="text-[23px] leading-[1.05] font-medium tracking-[-0.025em]"
            style={{ color: DESIGN_PALETTE.foreground, fontFamily: DESIGN_DISPLAY_FONT }}
          >
            Transactions
          </h4>
          <p
            className="mt-[4px] text-[8.5px] leading-[1.35]"
            style={{ color: DESIGN_PALETTE.foregroundSecondary }}
          >
            68 transactions in August · updated today
          </p>
        </ScreenReveal>

        <ScreenReveal visible={contentVisible} delay={0.14} rise={5} className="mt-[11px]">
          <div
            className="grid grid-cols-3 overflow-hidden rounded-[10px] border"
            style={{
              borderColor: DESIGN_PALETTE.line,
              background: DESIGN_PALETTE.surfaceElevated,
            }}
          >
            {SUMMARY.map((item, index) => (
              <div
                key={item.label}
                className="min-w-0 px-[9px] py-[8px]"
                style={{
                  borderLeft: index === 0 ? undefined : `1px solid ${DESIGN_PALETTE.line}`,
                }}
              >
                <p
                  className="truncate text-[6.8px] leading-none font-medium tracking-[0.04em] uppercase"
                  style={{ color: DESIGN_PALETTE.foregroundMuted }}
                >
                  {item.label}
                </p>
                <p
                  className="mt-[6px] text-[12px] leading-none font-semibold tracking-[-0.02em] tabular-nums"
                  style={{ color: item.tone }}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </ScreenReveal>

        <ScreenReveal visible={contentVisible} delay={0.22} rise={5} className="mt-[12px] min-h-0">
          <div className="flex items-baseline justify-between">
            <p
              className="text-[9.5px] leading-none font-semibold tracking-[-0.01em]"
              style={{ color: DESIGN_PALETTE.foreground }}
            >
              Page 1 of 8
            </p>
            <ScreenSectionLabel>68 transactions</ScreenSectionLabel>
          </div>

          <div
            className="mt-[7px] overflow-hidden rounded-[10px] border"
            style={{
              borderColor: DESIGN_PALETTE.line,
              background: DESIGN_PALETTE.surfaceElevated,
            }}
          >
            {TRANSACTION_ENTRIES.map((entry, index) => (
              <motion.div
                key={entry.id}
                className="flex items-center gap-[8px] px-[9px] py-[7px]"
                style={{
                  borderTop: index === 0 ? undefined : `1px solid ${DESIGN_PALETTE.line}`,
                }}
                initial={false}
                animate={{ opacity: contentVisible ? 1 : 0 }}
                transition={{
                  duration: 0.3,
                  delay: contentVisible ? 0.26 + index * 0.045 : 0,
                  ease: EASE_OUT,
                }}
              >
                <CategoryGlyph icon={entry.category.icon} color={entry.category.color} size={24} />
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-[8.8px] leading-[11px] font-semibold"
                    style={{ color: DESIGN_PALETTE.foreground }}
                  >
                    {entry.merchant}
                  </p>
                  <p
                    className="mt-[2px] truncate text-[7.2px] leading-[10px]"
                    style={{ color: DESIGN_PALETTE.foregroundSecondary }}
                  >
                    {entry.category.label} · {entry.meta}
                  </p>
                </div>
                <span
                  className="shrink-0 text-[8.6px] leading-none font-semibold tabular-nums"
                  style={{
                    color: entry.positive ? DESIGN_PALETTE.income : DESIGN_PALETTE.foreground,
                  }}
                >
                  {entry.amount}
                </span>
              </motion.div>
            ))}
          </div>
        </ScreenReveal>
      </div>
    </DesignScreenFrame>
  )
}
