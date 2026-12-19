import { useEffect, useRef, useState } from 'react'
import { ExpenseTrackerDashboardScreen } from '@/features/landing/artifacts/design-dashboard-screen'
import { ExpenseTrackerInsightsScreen } from '@/features/landing/artifacts/design-insights-screen'
import { DESIGN_PALETTE } from '@/features/landing/artifacts/design-screen-shell'
import { ExpenseTrackerTransactionsScreen } from '@/features/landing/artifacts/design-transactions-screen'

const WIDE_WORLD_WIDTH = 1100
const WORLD_HEIGHT = 452
const SCREEN_TOP = 16
const DASHBOARD_X = 16
const TRANSACTIONS_X = 380
const INSIGHTS_X = 744
/** Below the `sm` breakpoint the preview keeps the Dashboard readable and crops the rest. */
const NARROW_VIEW_WIDTH = 372
const NARROW_BREAKPOINT = 640

/**
 * Static release preview for Design. It reuses the landing preview's screen
 * designs without its playback timeline: the changelog gets a quiet, complete
 * three-screen composition that scales to the release column.
 */
export function DesignReleasePreview() {
  const frameRef = useRef<HTMLDivElement | null>(null)
  const [frameWidth, setFrameWidth] = useState(0)

  useEffect(() => {
    const node = frameRef.current
    if (!node) {
      return
    }
    const update = () => {
      const width = node.getBoundingClientRect().width
      setFrameWidth(width > 0 ? width : 0)
    }
    update()
    if (typeof ResizeObserver !== 'function') {
      return
    }
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const isNarrow = frameWidth > 0 && frameWidth < NARROW_BREAKPOINT
  const scale = frameWidth > 0 ? frameWidth / (isNarrow ? NARROW_VIEW_WIDTH : WIDE_WORLD_WIDTH) : 1

  return (
    <figure
      aria-label="Preview: Expense Tracker interface designs for Dashboard, Transactions, and Insights"
      className="my-5 overflow-hidden rounded-[12px] border border-border bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-2.5 dark:bg-[#202020]">
        <span className="text-[12px] font-medium text-foreground-secondary">
          Design — Expense Tracker
        </span>
        <span className="text-[12px] text-foreground-muted">
          Dashboard · Transactions · Insights
        </span>
      </div>

      <div
        ref={frameRef}
        className="relative aspect-[372/452] w-full overflow-hidden lg:aspect-[1100/452]"
        style={{
          background: DESIGN_PALETTE.canvas,
          ...(frameWidth > 0 ? { aspectRatio: isNarrow ? '372 / 452' : '1100 / 452' } : {}),
        }}
      >
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 origin-top-left"
          style={{
            width: WIDE_WORLD_WIDTH,
            height: WORLD_HEIGHT,
            transform: `scale(${scale})`,
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 46%, rgba(116, 145, 122, 0.12), transparent 56%)',
            }}
          />
          <div className="absolute" style={{ left: DASHBOARD_X, top: SCREEN_TOP }}>
            <ExpenseTrackerDashboardScreen />
          </div>
          <div className="absolute" style={{ left: TRANSACTIONS_X, top: SCREEN_TOP }}>
            <ExpenseTrackerTransactionsScreen />
          </div>
          <div className="absolute" style={{ left: INSIGHTS_X, top: SCREEN_TOP }}>
            <ExpenseTrackerInsightsScreen />
          </div>
        </div>
      </div>

      <figcaption className="sr-only">
        Expense Tracker design preview showing the Dashboard, Transactions, and Insights screens
        assembled as one interface system.
      </figcaption>
    </figure>
  )
}
