import { AlertCircle, Check, WifiOff } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

export type PersistenceStatus = 'idle' | 'saving' | 'saved' | 'error' | 'offline'

export interface ProjectHeaderProps {
  projectLabel: string
  mode: 'composer' | 'discovery' | 'tech-stack' | 'generation' | 'handoff'
  persistenceStatus?: PersistenceStatus
  onExit?: () => void
  onSaveAndExit?: () => void
  isSavingExit?: boolean
  className?: string
}

export function ProjectHeader({
  projectLabel,
  mode,
  persistenceStatus = 'idle',
  onExit,
  onSaveAndExit,
  isSavingExit = false,
  className,
}: ProjectHeaderProps) {
  const showSaveAndExit = mode === 'discovery' || mode === 'tech-stack'
  const showPersistenceStatus =
    (showSaveAndExit || mode === 'generation') && persistenceStatus !== 'idle'

  return (
    <header
      className={cn(
        'flex h-[52px] shrink-0 items-center justify-between border-b border-border bg-background px-4 sm:px-5',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2 text-[14px] font-medium">
        <BrandMark size={24} />
        <span className="text-foreground">Specenter</span>
        <span aria-hidden="true" className="text-foreground-muted">
          /
        </span>
        <span className="truncate text-foreground-secondary">{projectLabel}</span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {showPersistenceStatus ? (
          <span
            role={
              persistenceStatus === 'error' || persistenceStatus === 'offline'
                ? 'status'
                : undefined
            }
            className={cn(
              'inline-flex items-center gap-1.5 text-[12px] font-medium',
              persistenceStatus === 'saved' && 'text-foreground-muted',
              persistenceStatus === 'saving' && 'text-foreground-secondary',
              persistenceStatus === 'error' && 'text-red-600 dark:text-red-400',
              persistenceStatus === 'offline' && 'text-amber-600 dark:text-amber-400',
            )}
          >
            {persistenceStatus === 'saved' ? (
              <>
                <Check className="size-3.5" aria-hidden="true" />
                <span>Saved.</span>
              </>
            ) : persistenceStatus === 'saving' ? (
              <span>Saving...</span>
            ) : persistenceStatus === 'error' ? (
              <>
                <AlertCircle className="size-3.5" aria-hidden="true" />
                <span>Couldn&apos;t save</span>
              </>
            ) : (
              <>
                <WifiOff className="size-3.5" aria-hidden="true" />
                <span>Offline</span>
              </>
            )}
          </span>
        ) : null}

        {showSaveAndExit ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 text-[13px]"
            onClick={onSaveAndExit}
            disabled={isSavingExit}
          >
            {isSavingExit ? 'Saving...' : 'Save & exit'}
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 text-[13px]"
            onClick={onExit}
          >
            Exit
          </Button>
        )}
      </div>
    </header>
  )
}
