import { Menu as BaseMenu } from '@base-ui/react/menu'
import type { ComponentProps } from 'react'
import { resolveClassName } from '@/lib/cn'

export const DropdownMenu = BaseMenu.Root
export const DropdownMenuTrigger = BaseMenu.Trigger
export const DropdownMenuGroup = BaseMenu.Group
export const DropdownMenuRadioGroup = BaseMenu.RadioGroup
export const DropdownMenuRadioItem = BaseMenu.RadioItem
export const DropdownMenuCheckboxItem = BaseMenu.CheckboxItem
export const DropdownMenuSubmenuRoot = BaseMenu.SubmenuRoot
export const DropdownMenuSubmenuTrigger = BaseMenu.SubmenuTrigger

export interface DropdownMenuContentProps extends ComponentProps<typeof BaseMenu.Popup> {
  sideOffset?: number
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'bottom' | 'left' | 'right'
}

export function DropdownMenuContent({
  sideOffset = 6,
  align = 'start',
  side = 'bottom',
  className,
  children,
  ...props
}: DropdownMenuContentProps) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner
        sideOffset={sideOffset}
        align={align}
        side={side}
        className="z-50 outline-none"
      >
        <BaseMenu.Popup
          className={resolveClassName(
            'min-w-[172px] origin-[var(--transform-origin)] rounded-[8px] border border-border bg-surface-elevated p-1.5 text-foreground shadow-[var(--shadow-composer)] outline-none transition-[transform,opacity] duration-100 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0',
            className,
          )}
          {...props}
        >
          {children}
        </BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  )
}

export interface DropdownMenuItemProps extends ComponentProps<typeof BaseMenu.Item> {
  destructive?: boolean
}

export function DropdownMenuItem({
  destructive = false,
  className,
  ...props
}: DropdownMenuItemProps) {
  return (
    <BaseMenu.Item
      className={resolveClassName(
        `flex h-8 cursor-default items-center gap-2 rounded-[6px] px-2 text-[13px] leading-[18px] outline-none select-none data-highlighted:bg-surface-hover data-disabled:pointer-events-none data-disabled:opacity-50 ${destructive ? 'text-danger-text' : 'text-foreground'}`,
        className,
      )}
      {...props}
    />
  )
}

export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof BaseMenu.Separator>) {
  return (
    <BaseMenu.Separator
      className={resolveClassName('my-1 h-px bg-border-subtle', className)}
      {...props}
    />
  )
}

export function DropdownMenuLabel({
  className,
  ...props
}: ComponentProps<typeof BaseMenu.GroupLabel>) {
  return (
    <BaseMenu.GroupLabel
      className={resolveClassName(
        'px-2 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-foreground-muted',
        className,
      )}
      {...props}
    />
  )
}
