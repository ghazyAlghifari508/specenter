import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type SurfaceTone = 'default' | 'subtle' | 'elevated'
export type SurfaceRadius = 'md' | 'lg'

export interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  tone?: SurfaceTone
  radius?: SurfaceRadius
  interactive?: boolean
  children: ReactNode
}

const SURFACE_TONES: Record<SurfaceTone, string> = {
  default: 'bg-surface',
  subtle: 'bg-surface-subtle',
  elevated: 'bg-surface-elevated',
}

export function Surface({
  tone = 'default',
  radius = 'lg',
  interactive = false,
  className,
  children,
  ...props
}: SurfaceProps) {
  return (
    <div
      className={cn(
        'border border-border text-foreground',
        SURFACE_TONES[tone],
        radius === 'lg' ? 'rounded-[12px]' : 'rounded-[8px]',
        interactive && 'transition-colors duration-150 hover:border-border-strong',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
