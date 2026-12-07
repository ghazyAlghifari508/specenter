import { cn } from '@/lib/cn'

/**
 * Editorial planning illustration for the PRD header banner: a specification
 * document with a requirements diagram, a layered supporting document, and a
 * compact review checklist. Theme-aware through the shared surface tokens and
 * decorative by design (no focus targets, no accessible content).
 */
export function PrdPlanningIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 120"
      preserveAspectRatio="xMaxYMid meet"
      role="presentation"
      aria-hidden="true"
      focusable="false"
      className={cn('h-full w-full', className)}
    >
      {/* Secondary document layer */}
      <g>
        <rect
          x="196"
          y="0"
          width="140"
          height="92"
          rx="10"
          className="fill-surface stroke-border"
          strokeWidth="1"
        />
        <rect x="234" y="20" width="64" height="5" rx="2.5" className="fill-border" />
        <rect x="234" y="32" width="44" height="4" rx="2" className="fill-border-subtle" />
        <rect x="234" y="43" width="70" height="4" rx="2" className="fill-border-subtle" />
      </g>

      {/* Primary specification document */}
      <g>
        <rect
          x="16"
          y="6"
          width="210"
          height="108"
          rx="12"
          className="fill-surface-elevated stroke-border-strong"
          strokeWidth="1"
        />
        <rect x="36" y="22" width="76" height="7" rx="3.5" className="fill-foreground" />
        <rect x="36" y="34" width="48" height="4" rx="2" className="fill-border-strong" />
        <rect x="36" y="46" width="130" height="4" rx="2" className="fill-border" />
        <rect x="36" y="56" width="104" height="4" rx="2" className="fill-border" />
        <rect x="36" y="66" width="150" height="1" className="fill-border-subtle" />

        {/* Compact requirements hierarchy */}
        <path
          d="M72 83 H88"
          className="stroke-accent"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M110 92 V95 H84 V98"
          className="stroke-accent"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <rect x="36" y="74" width="36" height="18" rx="4" className="fill-accent" />
        <rect
          x="88"
          y="74"
          width="44"
          height="18"
          rx="4"
          className="fill-surface-subtle stroke-border-strong"
          strokeWidth="1"
        />
        <rect
          x="60"
          y="98"
          width="48"
          height="14"
          rx="4"
          className="fill-surface-subtle stroke-border-strong"
          strokeWidth="1"
        />
      </g>

      {/* Supporting checklist */}
      <g>
        <rect
          x="196"
          y="60"
          width="104"
          height="56"
          rx="9"
          className="fill-surface-elevated stroke-border-strong"
          strokeWidth="1"
        />
        <path
          d="M210 73 l2.5 2.5 l5 -5.5"
          className="stroke-accent"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <rect x="222" y="71" width="60" height="4" rx="2" className="fill-border" />
        <path
          d="M210 89 l2.5 2.5 l5 -5.5"
          className="stroke-accent"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <rect x="222" y="87" width="48" height="4" rx="2" className="fill-border" />
        <path
          d="M210 105 l2.5 2.5 l5 -5.5"
          className="stroke-accent"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <rect x="222" y="103" width="56" height="4" rx="2" className="fill-border" />
      </g>
    </svg>
  )
}
