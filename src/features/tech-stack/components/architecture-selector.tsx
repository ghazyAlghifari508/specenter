import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { ArchitectureMode } from '@/schemas/tech-stack'
import { getArchitectureOptionsForPlatform } from '../domain/architecture'
import type { ProjectPlatform } from '@/schemas/project'

export interface ArchitectureSelectorProps {
  platform: ProjectPlatform
  value: ArchitectureMode
  disabled?: boolean
  notice?: string | null
  onDismissNotice?: () => void
  onChange: (mode: ArchitectureMode) => void
}

/**
 * Compact architecture selection control rendered near the top of the
 * Technology Stack stage. Preserves vertical space while keeping Web,
 * Mobile, and legacy Backend-only modes explicit and mutually clear.
 */
export function ArchitectureSelector({
  platform,
  value,
  disabled = false,
  notice = null,
  onDismissNotice,
  onChange,
}: ArchitectureSelectorProps) {
  const options = getArchitectureOptionsForPlatform(platform, value)
  const activeOption = options.find((opt) => opt.mode === value) ?? options[0]
  const isReadOnlySingleOption = options.length <= 1

  return (
    <section aria-label="Application architecture" className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[12px] font-medium text-foreground-muted">Architecture</span>
        <div
          role="radiogroup"
          aria-label="Application architecture"
          className="inline-flex flex-wrap items-center gap-1 rounded-[9px] border border-border bg-surface-subtle p-1 dark:bg-[#19191B]"
        >
          {options.map((option) => {
            const isSelected = option.mode === value
            return (
              <button
                key={option.mode}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabled || isReadOnlySingleOption}
                onClick={() => {
                  if (!isSelected) onChange(option.mode)
                }}
                className={cn(
                  'rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default',
                  isSelected
                    ? 'bg-surface text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#2A2A2D] dark:text-foreground'
                    : 'text-foreground-secondary hover:text-foreground disabled:opacity-50',
                )}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      {activeOption ? (
        <p className="text-[12px] text-foreground-muted">{activeOption.description}</p>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-[8px] border border-border bg-surface-subtle px-3 py-2 text-[12px] text-foreground-secondary dark:bg-[#1C1C1C]"
        >
          <span>{notice}</span>
          {onDismissNotice ? (
            <button
              type="button"
              aria-label="Dismiss architecture change notice"
              onClick={onDismissNotice}
              className="rounded p-0.5 text-foreground-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
