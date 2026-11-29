import { Switch as BaseSwitch } from '@base-ui/react/switch'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface SwitchProps extends Omit<
  ComponentProps<typeof BaseSwitch.Root>,
  'children' | 'className'
> {
  label?: ReactNode
  className?: string
}

export function Switch({ label, className, ...props }: SwitchProps) {
  const control = (
    <BaseSwitch.Root
      className={cn(
        'inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-border-strong bg-surface-secondary p-0.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-checked:border-accent data-checked:bg-accent data-disabled:cursor-not-allowed data-disabled:opacity-50',
        !label && className,
      )}
      {...props}
    >
      <BaseSwitch.Thumb className="size-3.5 rounded-full bg-surface transition-transform duration-150 data-checked:translate-x-4" />
    </BaseSwitch.Root>
  )

  if (!label) {
    return control
  }

  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2.5 select-none', className)}>
      {control}
      <span className="text-[14px] leading-[20px] text-foreground">{label}</span>
    </label>
  )
}
