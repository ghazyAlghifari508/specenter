import type { ReactNode } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/loading'
import { cn } from '@/lib/cn'

export interface AdminTableColumn<T> {
  id: string
  header: string
  align?: 'left' | 'right'
  cell: (row: T) => ReactNode
  className?: string
}

export interface AdminTableSelection {
  selectedIds: ReadonlySet<string>
  onToggleRow: (id: string) => void
  onToggleAll: () => void
  allVisibleSelected: boolean
  someVisibleSelected: boolean
  disabled?: boolean
}

export interface AdminDataTableProps<T> {
  columns: readonly AdminTableColumn<T>[]
  rows: readonly T[]
  getRowId: (row: T) => string
  caption?: string
  status?: 'ready' | 'loading' | 'error'
  emptyState?: { title: string; description?: string; action?: ReactNode }
  errorState?: { title: string; description?: string; action?: ReactNode }
  selection?: AdminTableSelection
  actionColumn?: { header: string; cell: (row: T) => ReactNode; align?: 'left' | 'right' }
  className?: string
}

/**
 * Compact administrative table primitive shared by F21-F24. Filtering,
 * pagination, and mutation ownership stay with the consuming feature; this
 * component never establishes an entity store.
 */
export function AdminDataTable<T>({
  columns,
  rows,
  getRowId,
  caption,
  status = 'ready',
  emptyState,
  errorState,
  selection,
  actionColumn,
  className,
}: AdminDataTableProps<T>) {
  const columnCount = columns.length + (selection ? 1 : 0) + (actionColumn ? 1 : 0)

  return (
    <div
      className={cn('overflow-x-auto rounded-[12px] border border-border bg-surface', className)}
    >
      <table className="w-full min-w-[720px] border-collapse text-left">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr className="border-b border-border bg-surface-subtle">
            {selection ? (
              <th scope="col" className="w-10 px-3 py-2.5">
                <Checkbox
                  aria-label="Select all rows on this page"
                  checked={selection.allVisibleSelected}
                  indeterminate={selection.someVisibleSelected}
                  disabled={selection.disabled || rows.length === 0}
                  onCheckedChange={selection.onToggleAll}
                />
              </th>
            ) : null}
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={cn(
                  'px-3 py-2.5 text-[12px] leading-[16px] font-medium text-foreground-muted',
                  column.align === 'right' ? 'text-right' : 'text-left',
                )}
              >
                {column.header}
              </th>
            ))}
            {actionColumn ? (
              <th
                scope="col"
                className={cn(
                  'px-3 py-2.5 text-[12px] leading-[16px] font-medium text-foreground-muted',
                  actionColumn.align === 'right' ? 'text-right' : 'text-left',
                )}
              >
                {actionColumn.header}
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {status === 'loading' ? (
            Array.from({ length: 3 }, (_, rowIndex) => (
              <tr key={`skeleton-${rowIndex}`} className="border-b border-border last:border-b-0">
                {Array.from({ length: columnCount }, (_, cellIndex) => (
                  <td key={`skeleton-cell-${cellIndex}`} className="px-3 py-3">
                    <Skeleton className="h-3.5 w-full max-w-[140px]" />
                  </td>
                ))}
              </tr>
            ))
          ) : status === 'error' ? (
            <tr>
              <td colSpan={columnCount} className="px-4 py-8 text-center">
                <p className="text-[14px] leading-[21px] font-medium text-foreground">
                  {errorState?.title ?? "Couldn't load records."}
                </p>
                {errorState?.description ? (
                  <p className="mt-1 text-[12px] leading-[18px] text-foreground-secondary">
                    {errorState.description}
                  </p>
                ) : null}
                {errorState?.action ? <div className="mt-3">{errorState.action}</div> : null}
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columnCount} className="px-4 py-8 text-center">
                <p className="text-[14px] leading-[21px] font-medium text-foreground">
                  {emptyState?.title ?? 'No records.'}
                </p>
                {emptyState?.description ? (
                  <p className="mt-1 text-[12px] leading-[18px] text-foreground-secondary">
                    {emptyState.description}
                  </p>
                ) : null}
                {emptyState?.action ? <div className="mt-3">{emptyState.action}</div> : null}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const rowId = getRowId(row)
              return (
                <tr key={rowId} className="border-b border-border last:border-b-0">
                  {selection ? (
                    <td className="px-3 py-2.5">
                      <Checkbox
                        aria-label={`Select record ${rowId}`}
                        checked={selection.selectedIds.has(rowId)}
                        disabled={selection.disabled}
                        onCheckedChange={() => selection.onToggleRow(rowId)}
                      />
                    </td>
                  ) : null}
                  {columns.map((column) => (
                    <td
                      key={column.id}
                      className={cn(
                        'px-3 py-2.5 text-[13px] leading-[18px] text-foreground',
                        column.align === 'right' ? 'text-right' : 'text-left',
                        column.className,
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                  {actionColumn ? (
                    <td
                      className={cn(
                        'px-3 py-2.5 text-[13px] leading-[18px] text-foreground',
                        actionColumn.align === 'right' ? 'text-right' : 'text-left',
                      )}
                    >
                      {actionColumn.cell(row)}
                    </td>
                  ) : null}
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
