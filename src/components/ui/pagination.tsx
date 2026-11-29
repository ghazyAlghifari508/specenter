import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface NumberedPaginationProps {
  page: number
  totalPages: number
  totalItems?: number
  pageSize?: number
  onPageChange: (page: number) => void
  className?: string
}

export function NumberedPagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  className,
}: NumberedPaginationProps) {
  const safeTotal = Math.max(1, totalPages)
  const pages = Array.from({ length: safeTotal }, (_, i) => i + 1)

  const rangeText =
    totalItems !== undefined && pageSize !== undefined
      ? (() => {
          if (totalItems === 0) return 'Showing 0 of 0'
          const start = (page - 1) * pageSize + 1
          const end = Math.min(page * pageSize, totalItems)
          return `Showing ${start}–${end} of ${totalItems.toLocaleString()}`
        })()
      : `Page ${page} of ${safeTotal}`

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-[18px] py-3 text-[12px] leading-[16px] text-foreground-secondary',
        className,
      )}
    >
      <span>{rangeText}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          aria-label="Previous page"
          className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-border bg-surface px-2 text-[12px] text-foreground transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50"
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" />
          <span>Previous</span>
        </button>
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            aria-current={p === page ? 'page' : undefined}
            className={cn(
              'inline-flex size-7 items-center justify-center rounded-[6px] text-[12px] font-medium transition-colors',
              p === page
                ? 'bg-foreground text-foreground-inverse'
                : 'border border-border bg-surface text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPageChange(Math.min(safeTotal, page + 1))}
          disabled={page >= safeTotal}
          aria-label="Next page"
          className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-border bg-surface px-2 text-[12px] text-foreground transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50"
        >
          <span>Next</span>
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  )
}

export interface CursorPaginationProps {
  hasPrevious: boolean
  hasNext: boolean
  onPrevious: () => void
  onNext: () => void
  statusLabel?: string
  className?: string
}

export function CursorPagination({
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  statusLabel,
  className,
}: CursorPaginationProps) {
  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex items-center justify-between gap-3 border-t border-border bg-surface px-[18px] py-3 text-[12px] leading-[16px] text-foreground-secondary',
        className,
      )}
    >
      <span>{statusLabel ?? ''}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPrevious}
          disabled={!hasPrevious}
          className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-border bg-surface px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50"
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" />
          <span>Previous</span>
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!hasNext}
          className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-border bg-surface px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50"
        >
          <span>Next</span>
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  )
}
