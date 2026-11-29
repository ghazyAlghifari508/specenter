import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title: string
  description?: string
  illustration?: ReactNode
  action?: ReactNode
}

export function EmptyState({
  title,
  description,
  illustration,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[12px] border border-border bg-surface px-6 py-10 text-center',
        className,
      )}
      {...props}
    >
      {illustration ? <div className="mb-5">{illustration}</div> : null}
      <h3 className="text-[16px] font-medium leading-[24px] text-foreground">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-md text-[14px] leading-[21px] text-foreground-secondary">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}
