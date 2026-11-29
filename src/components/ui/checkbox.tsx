import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import { Check } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface CheckboxProps extends Omit<
  ComponentProps<typeof BaseCheckbox.Root>,
  'children' | 'className'
> {
  label?: ReactNode
  description?: string
  className?: string
}

export function Checkbox({ label, description, className, ...props }: CheckboxProps) {
  const control = (
    <BaseCheckbox.Root
      className={cn(
        'inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-border-strong bg-surface text-accent-foreground transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-checked:border-accent data-checked:bg-accent data-disabled:cursor-not-allowed data-disabled:opacity-50',
        !label && className,
      )}
      {...props}
    >
      <BaseCheckbox.Indicator className="flex items-center justify-center text-accent-foreground">
        <Check className="size-3 stroke-[2.5]" aria-hidden="true" />
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  )

  if (!label) {
    return control
  }

  return (
    <label className={cn('inline-flex cursor-pointer items-start gap-2.5 select-none', className)}>
      <span className="mt-0.5 flex">{control}</span>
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
