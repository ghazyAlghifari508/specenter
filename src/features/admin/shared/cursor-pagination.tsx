import { cn } from '@/lib/cn'
import { ADMIN_PAGE_SIZE_OPTIONS } from './numbered-pagination'

export interface AdminCursorPaginationProps {
  recordCount: number
  pageSize: number
  pageSizeOptions?: readonly number[]
  hasPrevious: boolean
  hasNext: boolean
  isLoading?: boolean
  onPrevious: () => void
  onNext: () => void
  onPageSizeChange?: (pageSize: number) => void
  statusLabel?: string
  className?: string
}

/**
 * Controlled cursor pagination. It never invents a total record count, page
 * count, or last page; the owning mock service supplies opaque cursors through
 * `hasPrevious`/`hasNext` and its navigation callbacks.
 */
export function AdminCursorPagination({
  recordCount,
  pageSize,
  pageSizeOptions = ADMIN_PAGE_SIZE_OPTIONS,
  hasPrevious,
  hasNext,
  isLoading = false,
  onPrevious,
  onNext,
  onPageSizeChange,
  statusLabel,
  className,
}: AdminCursorPaginationProps) {
  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-[18px] py-3 text-[12px] leading-[16px] text-foreground-secondary',
        className,
      )}
    >
      <span>{statusLabel ?? `Showing ${recordCount} records`}</span>

      <div className="flex flex-wrap items-center gap-3">
        {onPageSizeChange ? (
          <label className="flex items-center gap-1.5">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              disabled={isLoading}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              className="h-7 rounded-[6px] border border-border bg-surface px-1.5 text-[12px] text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrevious}
            disabled={isLoading || !hasPrevious}
            className="inline-flex h-8 items-center rounded-[6px] border border-border bg-surface px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={isLoading || !hasNext}
            className="inline-flex h-8 items-center rounded-[6px] border border-border bg-surface px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            Next
          </button>
        </div>
      </div>
    </nav>
  )
}
