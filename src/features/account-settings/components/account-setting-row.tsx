import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/**
 * One compact horizontal Account settings row: label + supporting copy on the
 * left, control at a shared right-hand boundary. Rows stack below `lg` so the
 * same content stays usable without forcing a cramped two-column layout.
 */
export function AccountSettingRow({
  label,
  description,
  children,
  className,
}: {
  label: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-start lg:gap-10',
        className,
      )}
    >
      <div className="min-w-0">
        <div className="text-[14px] font-medium leading-5 text-foreground">{label}</div>
        {description ? (
          <div className="mt-1 text-[12px] leading-[18px] text-foreground-secondary">
            {description}
          </div>
        ) : null}
      </div>
      <div className="min-w-0 lg:w-full lg:justify-self-end">{children}</div>
    </div>
  )
}
