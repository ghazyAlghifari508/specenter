import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type BadgeVariant = 'accent' | 'neutral' | 'success' | 'danger' | 'outlined'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  children: ReactNode
}

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  accent: 'bg-accent text-accent-foreground',
  neutral: 'bg-surface-secondary text-foreground-secondary',
  success: 'bg-surface-subtle text-foreground border border-border',
  danger: 'bg-surface-subtle text-danger-text border border-border',
  outlined: 'bg-transparent text-foreground-secondary border border-border',
}

export function Badge({ variant = 'neutral', className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[4px] px-2 py-[2px] text-[12px] font-medium leading-[18px] whitespace-nowrap',
        BADGE_VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}
