import type { ReactNode } from 'react'
import type { PlanId } from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

/**
 * Modular Geometry plan icons — one visual family derived from the Specenter
 * brand mark: neutral `currentColor` geometry with a single Specenter cyan
 * (`--accent`) element. Shared 80×80 viewBox so every plan keeps the same
 * optical scale. Theme-aware; no gradients, shadows, or animation.
 */

const ICON_VIEWBOX = '0 0 80 80'
const CYAN = 'var(--accent)'

interface PlanIconFrameProps {
  className?: string
  children: ReactNode
}

function PlanIconFrame({ className, children }: PlanIconFrameProps) {
  return (
    <svg
      viewBox={ICON_VIEWBOX}
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn('size-10 shrink-0 text-foreground', className)}
    >
      {children}
    </svg>
  )
}

/** Free — one outlined square. */
function FreePlanIcon({ className }: { className?: string }) {
  return (
    <PlanIconFrame className={className}>
      <rect x="26" y="26" width="28" height="28" rx="3" stroke="currentColor" strokeWidth="5" />
    </PlanIconFrame>
  )
}

/**
 * Starter — two overlapping squares. The neutral square keeps an open corner
 * notch so the cyan square reads as a separate shape through negative space.
 */
function StarterPlanIcon({ className }: { className?: string }) {
  return (
    <PlanIconFrame className={className}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M18 15H41A3 3 0 0 1 44 18V41A3 3 0 0 1 41 44H18A3 3 0 0 1 15 41V18A3 3 0 0 1 18 15ZM35 32H41A3 3 0 0 1 44 35V41A3 3 0 0 1 41 44H35A3 3 0 0 1 32 41V35A3 3 0 0 1 35 32Z"
      />
      <rect x="36" y="36" width="29" height="29" rx="3" fill={CYAN} />
    </PlanIconFrame>
  )
}

/** Pro — two opposing corner shapes around a cyan square. */
function ProPlanIcon({ className }: { className?: string }) {
  return (
    <PlanIconFrame className={className}>
      <path fill="currentColor" d="M12 12H43V24H24V43H12Z M68 68H37V56H56V37H68Z" />
      <rect x="29" y="29" width="22" height="22" rx="3" fill={CYAN} />
    </PlanIconFrame>
  )
}

/** Max — four corner shapes around a cyan square. */
function MaxPlanIcon({ className }: { className?: string }) {
  return (
    <PlanIconFrame className={className}>
      <path
        fill="currentColor"
        d="M10 10H34V20H20V34H10Z M70 10H46V20H60V34H70Z M10 70H34V60H20V46H10Z M70 70H46V60H60V46H70Z"
      />
      <rect x="28" y="28" width="24" height="24" rx="3" fill={CYAN} />
    </PlanIconFrame>
  )
}

export interface PlanIconProps {
  planId: PlanId
  className?: string
}

export function PlanIcon({ planId, className }: PlanIconProps) {
  if (planId === 'free') {
    return <FreePlanIcon className={className} />
  }
  if (planId === 'starter') {
    return <StarterPlanIcon className={className} />
  }
  if (planId === 'pro') {
    return <ProPlanIcon className={className} />
  }
  return <MaxPlanIcon className={className} />
}
