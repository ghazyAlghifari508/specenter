import { Monitor, Smartphone } from 'lucide-react'
import { useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import type { ProjectPlatform } from '@/schemas/project'

const PLATFORM_OPTIONS: ReadonlyArray<{
  value: ProjectPlatform
  label: string
  icon: typeof Monitor
}> = [
  { value: 'web', label: 'Web', icon: Monitor },
  { value: 'mobile', label: 'Mobile', icon: Smartphone },
]

export interface PlatformSelectorProps {
  value: ProjectPlatform
  onValueChange: (value: ProjectPlatform) => void
  disabled?: boolean
  className?: string
}

/**
 * Compact Web/Mobile segmented control shared by the landing hero composer
 * and `/projects/new`. Native buttons provide activation; arrow keys move the
 * selection following the radiogroup keyboard pattern.
 */
export function PlatformSelector({
  value,
  onValueChange,
  disabled = false,
  className,
}: PlatformSelectorProps) {
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([])

  function selectIndex(index: number, focus: boolean) {
    const option = PLATFORM_OPTIONS[index]
    if (!option || disabled) return
    onValueChange(option.value)
    if (focus) {
      buttonsRef.current[index]?.focus()
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (disabled) return
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % PLATFORM_OPTIONS.length
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + PLATFORM_OPTIONS.length) % PLATFORM_OPTIONS.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = PLATFORM_OPTIONS.length - 1
    }
    if (nextIndex === null) return
    event.preventDefault()
    selectIndex(nextIndex, true)
  }

  return (
    <div
      role="radiogroup"
      aria-label="Project platform"
      className={cn(
        'inline-flex h-[30px] items-center gap-[2px] rounded-[8px] border border-border bg-surface p-[3px]',
        disabled && 'opacity-60',
        className,
      )}
    >
      {PLATFORM_OPTIONS.map((option, index) => {
        const Icon = option.icon
        const selected = option.value === value
        return (
          <button
            key={option.value}
            ref={(node) => {
              buttonsRef.current[index] = node
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.label}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onClick={() => {
              if (!selected) onValueChange(option.value)
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              'inline-flex h-6 items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] leading-4 font-medium whitespace-nowrap transition-colors duration-150 select-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]',
              'disabled:pointer-events-none',
              selected
                ? 'bg-foreground text-foreground-inverse'
                : 'text-foreground-secondary hover:text-foreground',
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            <span>{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
