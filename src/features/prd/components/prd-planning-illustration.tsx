import { cn } from '@/lib/cn'

/**
 * Approved PRD banner artwork: two overlapping planning documents (a supporting
 * sheet tilted counterclockwise behind a primary specification sheet tilted
 * clockwise) with an inline requirements hierarchy. Every color is a neutral
 * `prd-banner-art` token, so the composition is monochrome line art that follows
 * the light and dark themes. Decorative by design: no focus targets and no
 * accessible content.
 */
export function PrdPlanningIllustration({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="500 0 240 140"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="xMaxYMid meet"
      className={cn('prd-banner-art', className)}
    >
      {/* Back document */}
      <g transform="translate(532 15) rotate(-13 60 70)">
        <rect
          width="108"
          height="148"
          rx="7"
          fill="var(--prd-art-paper-back)"
          stroke="var(--prd-art-back-outline)"
        />

        <path
          d="M15 20H85M15 31H65M15 42H85M15 53H72M15 70H85M15 81H72M15 92H80"
          stroke="var(--prd-art-back-line)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>

      {/* Front document */}
      <g transform="translate(594 -5) rotate(8 61 78)">
        <rect
          width="122"
          height="166"
          rx="8"
          fill="var(--prd-art-paper)"
          stroke="var(--prd-art-outline)"
        />

        <rect x="15" y="18" width="39" height="8" rx="2" fill="var(--prd-art-ink)" />

        <path
          d="M15 36H102M15 46H76"
          stroke="var(--prd-art-line)"
          strokeWidth="3"
          strokeLinecap="round"
        />

        <path
          d="M60 80V91H33V103M60 91H88V103"
          stroke="var(--prd-art-connector)"
          strokeWidth="1.5"
        />

        <rect
          x="38"
          y="60"
          width="44"
          height="20"
          rx="4"
          fill="var(--prd-art-accent-surface)"
          stroke="var(--prd-art-accent-outline)"
        />

        <rect
          x="14"
          y="103"
          width="38"
          height="19"
          rx="3"
          fill="var(--prd-art-node)"
          stroke="var(--prd-art-node-outline)"
        />

        <rect
          x="69"
          y="103"
          width="38"
          height="19"
          rx="3"
          fill="var(--prd-art-node)"
          stroke="var(--prd-art-node-outline)"
        />

        <path
          d="M48 70H72M22 112H43M77 112H98M15 137H103M15 147H83"
          stroke="var(--prd-art-detail)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}
