import { cn } from '@/lib/cn'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  disabled?: boolean
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[]
  value: T
  onValueChange: (value: T) => void
  ariaLabel: string
  size?: 'md' | 'sm'
  className?: string
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  ariaLabel,
  size = 'md',
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center gap-[2px] rounded-[8px] border border-border bg-surface p-[3px]',
        size === 'md' ? 'h-10' : 'h-[30px]',
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={option.disabled}
            onClick={() => {
              if (!option.disabled && !selected) {
                onValueChange(option.value)
              }
            }}
            className={cn(
              'inline-flex items-center justify-center rounded-[6px] font-medium whitespace-nowrap transition-colors duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50',
              size === 'md'
                ? 'px-4 py-[6px] text-[13px] leading-[20px]'
                : 'px-3 py-1 text-[12px] leading-[16px]',
              selected
                ? 'bg-foreground text-foreground-inverse'
                : 'text-foreground-secondary hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
