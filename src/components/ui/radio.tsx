import { Radio as BaseRadio } from '@base-ui/react/radio'
import { RadioGroup as BaseRadioGroup } from '@base-ui/react/radio-group'
import type { ComponentProps, ReactNode } from 'react'
import { cn, resolveClassName } from '@/lib/cn'

export type RadioGroupProps = ComponentProps<typeof BaseRadioGroup>

export function RadioGroup({ className, ...props }: RadioGroupProps) {
  return (
    <BaseRadioGroup className={resolveClassName('flex flex-col gap-2', className)} {...props} />
  )
}

export interface RadioItemProps extends Omit<
  ComponentProps<typeof BaseRadio.Root>,
  'children' | 'className'
> {
  label: ReactNode
  description?: string
  className?: string
}

export function RadioItem({ label, description, className, ...props }: RadioItemProps) {
  return (
    <label className={cn('inline-flex cursor-pointer items-start gap-2.5 select-none', className)}>
      <BaseRadio.Root
        className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-border-strong bg-surface transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-checked:border-accent data-disabled:cursor-not-allowed data-disabled:opacity-50"
        {...props}
      >
        <BaseRadio.Indicator className="size-2 rounded-full bg-accent" />
      </BaseRadio.Root>
      <span className="flex flex-col">
        <span className="text-[14px] leading-[20px] text-foreground">{label}</span>
        {description ? (
          <span className="text-[12px] leading-[18px] text-foreground-secondary">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  )
}
