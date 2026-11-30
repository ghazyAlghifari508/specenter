import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type UsageMeterTone = 'accent' | 'warning' | 'danger'

const TONE_FILL: Record<UsageMeterTone, string> = {
  accent: 'bg-accent',
  warning: 'bg-warning',
  danger: 'bg-danger',
}

const TONE_TEXT: Record<UsageMeterTone, string> = {
  accent: 'text-foreground-secondary',
  warning: 'text-warning',
  danger: 'text-danger-text',
}

export interface UsageMeterProps {
  label: string
  used: number
  granted: number
  percent: number | null
  rightLabel: string
  footLeft: string
  footRight?: ReactNode
  tone?: UsageMeterTone
}

/**
 * The meter always represents consumed allowance. Remaining values appear only
 * in the supporting copy, never as the bar's width.
 */
export function UsageMeter({
  label,
  used,
  granted,
  percent,
  rightLabel,
  footLeft,
  footRight,
  tone = 'accent',
}: UsageMeterProps) {
  const hasMeter = granted > 0 && percent !== null
  const safePercent = hasMeter ? Math.min(100, Math.max(0, percent)) : 0
  const accessibleValue = hasMeter
    ? { 'aria-valuemin': 0, 'aria-valuemax': granted, 'aria-valuenow': used }
    : { 'aria-valuetext': 'No allowance granted' }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] font-medium leading-[18px] text-foreground">{label}</p>
        <p className="text-[14px] font-semibold leading-[18px] text-foreground tabular-nums">
          {rightLabel}
        </p>
      </div>

      <div
        role="progressbar"
        aria-label={`${label} consumed`}
        className="h-2 w-full overflow-hidden rounded-full bg-border-subtle"
        {...accessibleValue}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-200 motion-reduce:transition-none',
            TONE_FILL[tone],
          )}
          style={{ width: `${safePercent}%` }}
        />
      </div>

      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <p className={cn('text-[12px] leading-4', TONE_TEXT[tone])}>{footLeft}</p>
        {footRight ? (
          <div className="text-[12px] leading-4 text-foreground-muted">{footRight}</div>
        ) : null}
      </div>
    </div>
  )
}
