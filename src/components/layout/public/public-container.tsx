import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface PublicContainerProps {
  children: ReactNode
  className?: string
  innerClassName?: string
}

/**
 * Shared public page margin & centered content-width wrapper:
 * - Mobile: 20px horizontal margin (`px-5`) -> 350px on 390px viewport
 * - Tablet: 40px horizontal margin (`px-10`) -> 688px on 768px viewport
 * - Desktop: 64px horizontal margin (`px-16`) -> max 1216px centered
 */
export function PublicContainer({ children, className, innerClassName }: PublicContainerProps) {
  return (
    <div className={cn('w-full px-5 md:px-10 lg:px-16', className)}>
      <div className={cn('mx-auto w-full max-w-[1216px]', innerClassName)}>{children}</div>
    </div>
  )
}
