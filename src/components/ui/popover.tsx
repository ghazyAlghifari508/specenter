import { Popover as BasePopover } from '@base-ui/react/popover'
import type { ComponentProps } from 'react'
import { resolveClassName } from '@/lib/cn'

export const Popover = BasePopover.Root
export const PopoverTrigger = BasePopover.Trigger
export const PopoverClose = BasePopover.Close

export interface PopoverContentProps extends ComponentProps<typeof BasePopover.Popup> {
  sideOffset?: number
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'bottom' | 'left' | 'right'
}

export function PopoverContent({
  sideOffset = 8,
  align = 'center',
  side = 'bottom',
  className,
  children,
  ...props
}: PopoverContentProps) {
  return (
    <BasePopover.Portal>
      <BasePopover.Positioner
        sideOffset={sideOffset}
        align={align}
        side={side}
        className="z-50 outline-none"
      >
        <BasePopover.Popup
          className={resolveClassName(
            'max-w-[calc(100vw-2rem)] origin-[var(--transform-origin)] rounded-[8px] border border-border bg-surface-elevated p-3 text-[13px] leading-[19px] text-foreground shadow-[var(--shadow-composer)] outline-none transition-[transform,opacity] duration-100 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0',
            className,
          )}
          {...props}
        >
          {children}
        </BasePopover.Popup>
      </BasePopover.Positioner>
    </BasePopover.Portal>
  )
}
