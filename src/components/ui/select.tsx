import { Select as BaseSelect } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useFieldControl } from './field'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps {
  options: readonly SelectOption[]
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  id?: string
  name?: string
  'aria-label'?: string
  className?: string
}

export function Select({
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = 'Select an option',
  disabled,
  invalid,
  id,
  name,
  'aria-label': ariaLabel,
  className,
}: SelectProps) {
  const field = useFieldControl()
  const isInvalid = invalid ?? field?.invalid ?? false
  const resolvedId = id ?? field?.controlId
  const describedBy = isInvalid ? field?.errorId : field?.descriptionId

  const labelMap = new Map(options.map((opt) => [opt.value, opt.label]))

  return (
    <BaseSelect.Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={(nextValue) => onValueChange?.(nextValue ?? null)}
      disabled={disabled}
      name={name}
    >
      <BaseSelect.Trigger
        id={resolvedId}
        aria-label={ariaLabel}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy}
        className={cn(
          'flex h-[42px] w-full items-center justify-between gap-2 rounded-[8px] border bg-input-bg px-3 text-left text-[14px] leading-[21px] text-foreground transition-colors duration-150 select-none focus-visible:outline-none data-disabled:cursor-not-allowed data-disabled:opacity-50',
          isInvalid
            ? 'border-danger focus-visible:border-danger data-popup-open:border-danger'
            : 'border-border-input focus-visible:border-accent data-popup-open:border-accent',
          className,
        )}
      >
        <BaseSelect.Value className="truncate data-placeholder:text-foreground-muted">
          {(selected: string | null) =>
            selected ? (labelMap.get(selected) ?? selected) : placeholder
          }
        </BaseSelect.Value>
        <BaseSelect.Icon className="shrink-0 text-foreground-secondary">
          <ChevronDown className="size-4" aria-hidden="true" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner
          className="z-50 outline-none"
          sideOffset={6}
          alignItemWithTrigger={false}
        >
          <BaseSelect.Popup className="max-h-[var(--available-height)] min-w-[var(--anchor-width)] overflow-y-auto rounded-[8px] border border-border bg-surface-elevated py-1 text-foreground shadow-[var(--shadow-composer)] outline-none">
            {options.map((option) => (
              <BaseSelect.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="flex cursor-default items-center justify-between gap-2 px-3 py-2 text-[13px] leading-[20px] outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-surface-hover data-selected:bg-accent-subtle data-selected:font-medium data-selected:text-accent-text"
              >
                <BaseSelect.ItemText>{option.label}</BaseSelect.ItemText>
                <BaseSelect.ItemIndicator className="shrink-0 text-accent-text">
                  <Check className="size-3.5" aria-hidden="true" />
                </BaseSelect.ItemIndicator>
              </BaseSelect.Item>
            ))}
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  )
}
