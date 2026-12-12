import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { ProjectEmptyArtwork } from './project-empty-artwork'

export type EmptyStateSize = 'full' | 'compact' | 'inline'

export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title: string
  description?: ReactNode
  illustration?: ReactNode
  action?: ReactNode
  size?: EmptyStateSize
  align?: 'center' | 'start'
}

/**
 * The one shared presentation for ordinary empty collections. The default
 * illustration is the approved Specenter folder artwork (shared, never
 * duplicated per page); only the contextual copy and optional action vary.
 *
 * Sizes: `full` for pages and substantial workspace areas, `compact` (the
 * same folder at a smaller size) for panels and embedded sections, and
 * `inline` (text only, no illustration) for dropdowns, Kanban columns,
 * table cells, and other constrained spaces. Loading, generation, locked,
 * and error states keep their own presentations and do not use this.
 */
export function EmptyState({
  title,
  description,
  illustration,
  action,
  size = 'full',
  align = 'center',
  className,
  ...props
}: EmptyStateProps) {
  const resolvedIllustration =
    illustration !== undefined ? (
      illustration
    ) : size === 'inline' ? null : size === 'compact' ? (
      <div className="w-full max-w-[128px]">
        <ProjectEmptyArtwork />
      </div>
    ) : (
      <ProjectEmptyArtwork />
    )

  return (
    <div
      className={cn(
        'flex flex-col justify-center',
        align === 'start' ? 'items-start text-left' : 'items-center text-center',
        size === 'full' && 'gap-3.5',
        size === 'compact' && 'gap-2.5',
        size === 'inline' && 'gap-1',
        className,
      )}
      {...props}
    >
      {resolvedIllustration}
      <h3
        className={cn(
          'font-medium text-foreground',
          size === 'full' && 'text-[18px] tracking-[-0.01em]',
          size === 'compact' && 'text-[15px] leading-[21px]',
          size === 'inline' && 'text-[13px] leading-[18px]',
        )}
      >
        {title}
      </h3>
      {description ? (
        <p
          className={cn(
            'text-foreground-secondary',
            size === 'full' && 'max-w-md text-[14px] leading-[21px]',
            size === 'compact' && 'max-w-sm text-[13px] leading-[19px]',
            size === 'inline' && 'text-[12px] leading-[17px]',
          )}
        >
          {description}
        </p>
      ) : null}
      {action ? <div className={cn(size === 'inline' && 'mt-2')}>{action}</div> : null}
    </div>
  )
}
