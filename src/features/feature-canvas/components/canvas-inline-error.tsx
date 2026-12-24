import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface CanvasInlineErrorProps {
  message: string
  actionLabel?: string
  onAction?: () => void
  actionBusy?: boolean
  className?: string
  /** Recovery actions that navigate (for example Review Scope) hide the retry icon. */
  showActionIcon?: boolean
}

/**
 * Compact canvas-native error: one horizontal surface with a concise message
 * and its contextual recovery action. Keeps the workspace shell, tabs, grid,
 * and available controls visible.
 */
export function CanvasInlineError({
  message,
  actionLabel = 'Retry',
  onAction,
  actionBusy = false,
  className,
  showActionIcon = true,
}: CanvasInlineErrorProps) {
  return (
    <div
      role="alert"
      data-testid="canvas-inline-error"
      className={
        className ??
        'pointer-events-auto flex max-w-[calc(100%-32px)] items-center gap-3 rounded-[10px] border border-border bg-surface/95 px-3.5 py-2.5 shadow-[var(--shadow-composer)] backdrop-blur-sm'
      }
    >
      <p className="min-w-0 text-[13px] leading-[18px] text-foreground">{message}</p>
      {onAction ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={actionBusy}
          onClick={onAction}
          className="h-7 shrink-0 gap-1.5 px-2.5 text-[12px]"
        >
          {showActionIcon ? <RefreshCw className="size-3.5" aria-hidden="true" /> : null}
          <span>{actionBusy ? 'Working...' : actionLabel}</span>
        </Button>
      ) : null}
    </div>
  )
}
