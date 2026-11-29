import { Loader2 } from 'lucide-react'
import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  label?: string
  size?: 'sm' | 'md' | 'lg'
}

const SPINNER_SIZES = {
  sm: 'size-3.5',
  md: 'size-4',
  lg: 'size-5',
} as const

export function Spinner({ label = 'Loading', size = 'md', className, ...props }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn('inline-flex items-center justify-center text-foreground-secondary', className)}
      {...props}
    >
      <Loader2 className={cn(SPINNER_SIZES[size], 'motion-safe:animate-spin')} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  )
}

export type SkeletonProps = HTMLAttributes<HTMLDivElement>

export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-[6px] bg-surface-hover motion-safe:animate-pulse', className)}
      {...props}
    />
  )
}
