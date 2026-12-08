import { ArrowLeft } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

/**
 * Approved "Unfinished Document" artwork for full-page generation errors.
 *
 * The palette is scoped to `.generation-error-art` in `src/styles/app.css` so no
 * global theme token changes and the artwork stays theme-aware. The gradient id
 * is unique per mounted instance so several error views can coexist.
 */
export function GenerationErrorArt({ className }: { className?: string }) {
  const gradientId = `generation-error-paper-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 280 190"
      fill="none"
      aria-hidden="true"
      className={cn('generation-error-art w-[235px] max-w-full', className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor="var(--error-art-paper-top)" />
          <stop offset="100%" stopColor="var(--error-art-paper-bottom)" />
        </linearGradient>
      </defs>

      {/* Subtle grounding shadow */}
      <ellipse cx="139" cy="171" rx="65" ry="5" fill="var(--error-art-ground)" opacity="0.65" />

      <g transform="translate(83 14) rotate(-7 57 78)">
        {/* Unfinished document */}
        <path
          d="M9 0 H88 L116 28 V128 L102 139 L89 128 L76 141 L63 128 L50 140 L36 128 L23 141 L0 129 V9 Q0 0 9 0Z"
          fill={`url(#${gradientId})`}
          stroke="var(--error-art-outline)"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />

        {/* Folded paper corner */}
        <path
          d="M88 0 V21 Q88 28 95 28 H116"
          fill="var(--error-art-fold)"
          stroke="var(--error-art-outline)"
          strokeWidth="1.3"
        />

        {/* Document accent */}
        <rect x="17" y="22" width="38" height="6" rx="2" fill="#00b8dd" />

        {/* Document heading */}
        <path
          d="M18 43H94"
          stroke="var(--error-art-heading)"
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Document body */}
        <path
          d="M18 57H94 M18 69H83 M18 81H94"
          stroke="var(--error-art-line)"
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        {/* Interrupted generation line */}
        <path d="M18 97H48" stroke="#00b8dd" strokeWidth="3" strokeLinecap="round" />

        {/* Unfinished continuation */}
        <path
          d="M56 97H94"
          stroke="var(--error-art-dashed)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="3 6"
        />

        {/* Detached unfinished paper fragment */}
        <path
          d="M75 149 L88 136 L101 147 L115 136 V154 Q115 162 107 162 H76Z"
          fill="var(--error-art-fragment)"
          stroke="var(--error-art-outline)"
          strokeWidth="1.2"
          transform="translate(13 4) rotate(9 90 150)"
        />
      </g>
    </svg>
  )
}

export interface GenerationErrorViewProps {
  title: string
  description: string
  backLabel: string
  onBack?: () => void
  onRetry?: () => void
  /** Optional extra recovery action between the back and retry actions. */
  secondaryAction?: ReactNode
  className?: string
}

/**
 * Shared full-page generation error presentation: the Unfinished Document
 * artwork, concise copy and the two recovery actions, placed directly on the
 * existing page background with no surrounding card, border or shadow.
 */
export function GenerationErrorView({
  title,
  description,
  backLabel,
  onBack,
  onRetry,
  secondaryAction,
  className,
}: GenerationErrorViewProps) {
  return (
    <section
      role="alert"
      className={cn('flex w-full max-w-[460px] flex-col items-center text-center', className)}
    >
      <GenerationErrorArt />

      <h1 className="mt-[20px] text-[24px] font-medium leading-[30px] text-foreground">{title}</h1>
      <p className="mt-[10px] max-w-[400px] text-[14px] leading-[22px] text-foreground-secondary">
        {description}
      </p>

      <div className="mt-[24px] flex flex-wrap items-center justify-center gap-[16px]">
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{backLabel}</span>
        </Button>
        {secondaryAction}
        <Button
          type="button"
          variant="primary"
          onClick={onRetry}
          className="h-[40px] px-5 text-[14px]"
        >
          Try again
        </Button>
      </div>
    </section>
  )
}
