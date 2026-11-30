import { ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'

export interface AdminBulkAction {
  id: string
  label: string
  onSelect: () => void
  disabled?: boolean
}

export interface AdminBulkSelectionBarProps {
  selectedCount: number
  actions?: readonly AdminBulkAction[]
  onClear: () => void
  className?: string
}

/**
 * Current-page bulk selection summary. F21 supplies no destructive actions;
 * future phases own administrative actions and confirmation policy. Selecting
 * rows never implies platform-wide selection.
 */
export function AdminBulkSelectionBar({
  selectedCount,
  actions = [],
  onClear,
  className,
}: AdminBulkSelectionBarProps) {
  const hasActions = actions.length > 0

  return (
    <div
      role="region"
      aria-label="Bulk selection"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface-subtle px-[18px] py-3 text-[13px] leading-[18px] text-foreground',
        className,
      )}
    >
      <span>
        {selectedCount} selected <span className="text-foreground-muted">(current page)</span>
      </span>

      <div className="flex items-center gap-3">
        {hasActions ? (
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent">
              Bulk actions
              <ChevronDown className="size-3.5 text-foreground-muted" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[200px]">
              {actions.map((action) => (
                <DropdownMenuItem
                  key={action.id}
                  disabled={action.disabled}
                  onClick={action.onSelect}
                >
                  {action.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="No bulk actions are available in this phase"
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border bg-surface px-2.5 text-[12px] font-medium text-foreground opacity-50"
          >
            Bulk actions
            <ChevronDown className="size-3.5 text-foreground-muted" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={onClear}
          className="inline-flex h-8 items-center rounded-[6px] px-2 text-[12px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          Clear
        </button>
      </div>
    </div>
  )
}
