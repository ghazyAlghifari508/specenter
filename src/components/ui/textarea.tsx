import type { ComponentPropsWithRef } from 'react'
import { cn } from '@/lib/cn'
import { useFieldControl } from './field'

export interface TextareaProps extends ComponentPropsWithRef<'textarea'> {
  invalid?: boolean
}

export function Textarea({
  id,
  invalid,
  className,
  'aria-describedby': ariaDescribedBy,
  ...props
}: TextareaProps) {
  const field = useFieldControl()
  const isInvalid = invalid ?? field?.invalid ?? false
  const resolvedId = id ?? field?.controlId
  const describedBy =
    [ariaDescribedBy, isInvalid ? field?.errorId : field?.descriptionId]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <textarea
      id={resolvedId}
      aria-invalid={isInvalid || undefined}
      aria-describedby={describedBy}
      className={cn(
        'min-h-[140px] w-full resize-y rounded-[8px] border bg-input-bg p-3 text-[14px] leading-[21px] text-foreground placeholder:text-foreground-muted transition-colors duration-150 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 read-only:bg-surface-subtle',
        isInvalid
          ? 'border-danger focus-visible:border-danger'
          : 'border-border-input focus-visible:border-accent',
        className,
      )}
      {...props}
    />
  )
}
