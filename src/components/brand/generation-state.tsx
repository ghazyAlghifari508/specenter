import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { LogoLoader } from './LogoLoader'

export interface GenerationStateProps {
  heading: string
  description: string
  progressLabel?: string
  onCancel?: () => void
  cancelLabel?: string
  className?: string
}

export function GenerationState({
  heading,
  description,
  progressLabel,
  onCancel,
  cancelLabel = 'Cancel',
  className,
}: GenerationStateProps) {
  return (
    <section
      aria-live="polite"
      aria-busy="true"
      data-testid="shared-generation-state"
      className={cn('flex w-full flex-col items-center px-5 py-8 text-center', className)}
    >
      <LogoLoader size={56} variant="processing" label={heading} />
      <h1 className="mt-5 text-[22px] font-medium tracking-[-0.02em] text-foreground">{heading}</h1>
      <p className="mt-1.5 max-w-[420px] text-[14px] leading-[1.55] text-foreground-secondary">
        {description}
      </p>

      <div
        role="progressbar"
        aria-label={heading}
        aria-valuetext="In progress"
        className="generation-progress mt-5 h-[2px] w-full max-w-[240px] overflow-hidden rounded-full bg-border"
      >
        <span className="generation-progress-indicator block h-full w-[34%] rounded-full bg-accent" />
      </div>

      {progressLabel ? (
        <p className="mt-3 text-[13px] text-foreground-secondary">{progressLabel}</p>
      ) : null}

      {onCancel ? (
        <Button type="button" variant="secondary" size="sm" className="mt-6" onClick={onCancel}>
          {cancelLabel}
        </Button>
      ) : null}
    </section>
  )
}
