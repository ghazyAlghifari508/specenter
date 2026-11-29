import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type { ComponentProps } from 'react'
import { resolveClassName } from '@/lib/cn'

export const TooltipProvider = BaseTooltip.Provider
export const Tooltip = BaseTooltip.Root
export const TooltipTrigger = BaseTooltip.Trigger

export interface TooltipContentProps extends ComponentProps<typeof BaseTooltip.Popup> {
  sideOffset?: number
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
}

export function TooltipContent({
  sideOffset = 6,
  side = 'top',
  align = 'center',
  className,
  children,
  ...props
}: TooltipContentProps) {
  return (
    <BaseTooltip.Portal>
      <BaseTooltip.Positioner
        sideOffset={sideOffset}
        side={side}
        align={align}
        className="z-50 outline-none"
      >
        <BaseTooltip.Popup
          className={resolveClassName(
            'max-w-[260px] origin-[var(--transform-origin)] rounded-[6px] bg-foreground px-2.5 py-1 text-[12px] leading-[16px] text-foreground-inverse outline-none transition-[transform,opacity] duration-100 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0',
            className,
          )}
          {...props}
        >
          {children}
        </BaseTooltip.Popup>
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  )
}
