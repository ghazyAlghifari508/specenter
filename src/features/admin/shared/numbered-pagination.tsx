import { useEffect } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  ADMIN_DEFAULT_PAGE_SIZE,
  ADMIN_PAGE_SIZE_OPTIONS,
  buildAdminPageWindow,
  describeAdminPageRange,
  reconcileAdminPage,
} from '@/features/admin/domain/admin-paging'
import { cn } from '@/lib/cn'

export {
  ADMIN_DEFAULT_PAGE_SIZE,
  ADMIN_PAGE_SIZE_OPTIONS,
  buildAdminPageWindow,
  describeAdminPageRange,
  reconcileAdminPage,
}

export interface AdminNumberedPaginationProps {
  page: number
  pageSize: number
  totalItems: number
  pageSizeOptions?: readonly number[]
  onPageChange: (page: number) => void
  onPageSizeChange?: (pageSize: number) => void
  disabled?: boolean
  className?: string
}

export function AdminNumberedPagination({
  page,
  pageSize,
  totalItems,
  pageSizeOptions = ADMIN_PAGE_SIZE_OPTIONS,
  onPageChange,
  onPageSizeChange,
  disabled = false,
  className,
}: AdminNumberedPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(Math.max(0, totalItems) / Math.max(1, pageSize)))
  const safePage = reconcileAdminPage(page, totalItems, pageSize)
  const range = describeAdminPageRange(safePage, pageSize, totalItems)

  useEffect(() => {
    if (page !== safePage) {
      onPageChange(safePage)
    }
  }, [onPageChange, page, safePage])

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-[18px] py-3 text-[12px] leading-[16px] text-foreground-secondary',
        className,
      )}
    >
      <span>{range.text}</span>

      <div className="flex flex-wrap items-center gap-3">
        {onPageSizeChange ? (
          <label className="flex items-center gap-1.5">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              disabled={disabled}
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

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            disabled={disabled || safePage <= 1}
            aria-label="Previous page"
            className="inline-flex h-7 items-center rounded-[6px] border border-border bg-surface px-2 text-foreground transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          </button>

          {buildAdminPageWindow(safePage, totalPages).map((entry, index) =>
            entry === 'gap' ? (
              <span key={`gap-${index}`} className="px-1" aria-hidden="true">
                —
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => onPageChange(entry)}
                disabled={disabled}
                aria-current={entry === safePage ? 'page' : undefined}
                aria-label={`Page ${entry}`}
                className={cn(
                  'inline-flex size-7 items-center justify-center rounded-[6px] text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                  entry === safePage
                    ? 'bg-foreground text-foreground-inverse'
                    : 'border border-border bg-surface text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
                )}
              >
                {entry}
              </button>
            ),
          )}

          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            disabled={disabled || safePage >= totalPages}
            aria-label="Next page"
            className="inline-flex h-7 items-center rounded-[6px] border border-border bg-surface px-2 text-foreground transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  )
}
