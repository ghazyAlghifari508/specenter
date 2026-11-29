import { BarChart3, Layers, Lock, Users } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { IllustrationVariant } from '@/schemas/discovery'

export function IllustratedChoiceVisual({
  variant,
  selected,
  className,
}: {
  variant: IllustrationVariant
  selected?: boolean
  className?: string
}) {
  if (variant === 'private-records' || variant === 'shared-family' || variant === 'both-records') {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-[8px] border transition-colors',
          selected
            ? 'border-accent/50 bg-accent-subtle text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
            : 'border-border bg-surface-subtle text-foreground-secondary dark:bg-[#242424]',
          className,
        )}
      >
        {variant === 'private-records' ? (
          <Lock className="size-4" />
        ) : variant === 'shared-family' ? (
          <Users className="size-4" />
        ) : (
          <Layers className="size-4" />
        )}
      </span>
    )
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        'hidden h-14 w-full items-center justify-center rounded-[8px] border px-3 sm:flex',
        selected
          ? 'border-accent/40 bg-accent-subtle/50 dark:bg-[#0D2C36]/40'
          : 'border-border/80 bg-surface-subtle/70 dark:bg-[#222222]',
        className,
      )}
    >
      {variant === 'expense-tracking' ? (
        <div className="flex w-full max-w-[140px] flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-12 rounded-full bg-foreground/70" />
            <span className="h-1.5 w-6 rounded-full bg-accent" />
          </div>
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-16 rounded-full bg-foreground-muted/50" />
            <span className="h-1.5 w-5 rounded-full bg-foreground-muted/50" />
          </div>
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-10 rounded-full bg-foreground-muted/40" />
            <span className="h-1.5 w-7 rounded-full bg-foreground-muted/40" />
          </div>
        </div>
      ) : null}

      {variant === 'budget-management' ? (
        <div className="flex w-full max-w-[140px] flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-border">
              <div className="h-full w-2/3 rounded-full bg-accent" />
            </div>
            <span className="size-2 rounded-full bg-accent" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-border">
              <div className="h-full w-1/2 rounded-full bg-foreground/60" />
            </div>
            <span className="size-2 rounded-full bg-foreground-muted" />
          </div>
        </div>
      ) : null}

      {variant === 'expense-and-budget' ? (
        <div className="flex w-full max-w-[148px] items-center justify-between gap-2.5">
          <div className="flex flex-1 flex-col gap-1.5">
            <span className="h-1.5 w-full rounded-full bg-foreground/65" />
            <span className="h-1.5 w-4/5 rounded-full bg-foreground-muted/50" />
          </div>
          <div className="flex h-7 w-12 items-end gap-1 rounded-[4px] border border-border bg-surface px-1.5 py-1 dark:bg-[#1C1C1C]">
            <span className="h-2.5 w-1.5 rounded-[1px] bg-foreground-muted/50" />
            <span className="h-4 w-1.5 rounded-[1px] bg-accent" />
            <span className="h-3 w-1.5 rounded-[1px] bg-foreground/60" />
          </div>
        </div>
      ) : null}

      {variant === 'finance-dashboard' ? (
        <div className="flex w-full max-w-[148px] items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <span className="h-2 w-10 rounded-[2px] bg-accent/80" />
            <span className="h-1.5 w-14 rounded-full bg-foreground-muted/50" />
          </div>
          <BarChart3 className="size-5 text-accent" />
        </div>
      ) : null}
    </div>
  )
}
