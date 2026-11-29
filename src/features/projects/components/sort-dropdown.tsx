import { Check, ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ProjectSortOption } from '@/schemas/project'
import { SORT_OPTIONS, SORT_OPTION_LABELS } from '../project-library-utils'

interface SortDropdownProps {
  value: ProjectSortOption
  onChange: (value: ProjectSortOption) => void
}

export function SortDropdown({ value, onChange }: SortDropdownProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Sort projects, current order: ${SORT_OPTION_LABELS[value]}`}
        className="inline-flex h-[30px] items-center justify-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-[12.5px] font-medium text-foreground transition-colors hover:bg-surface-hover-solid dark:bg-[#1C1C1C] dark:hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span>{SORT_OPTION_LABELS[value]}</span>
        <ChevronDown className="size-3.5 text-foreground-secondary" aria-hidden="true" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={6} className="w-[184px]">
        {SORT_OPTIONS.map((option) => {
          const isSelected = option.value === value
          return (
            <DropdownMenuItem
              key={option.value}
              aria-checked={isSelected}
              role="menuitemradio"
              onClick={() => onChange(option.value)}
              className={
                isSelected
                  ? 'justify-between bg-background font-medium dark:bg-[#262626]'
                  : 'justify-between'
              }
            >
              <span>{option.label}</span>
              {isSelected ? (
                <Check className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              ) : null}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
