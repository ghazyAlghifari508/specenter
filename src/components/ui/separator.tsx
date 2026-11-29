import { Separator as BaseSeparator } from '@base-ui/react/separator'
import type { ComponentProps } from 'react'
import { resolveClassName } from '@/lib/cn'

export type SeparatorProps = ComponentProps<typeof BaseSeparator>

export function Separator({ orientation = 'horizontal', className, ...props }: SeparatorProps) {
  return (
    <BaseSeparator
      orientation={orientation}
      className={resolveClassName(
        orientation === 'horizontal'
          ? 'h-px w-full shrink-0 bg-border'
          : 'w-px shrink-0 self-stretch bg-border',
        className,
      )}
      {...props}
    />
  )
}
