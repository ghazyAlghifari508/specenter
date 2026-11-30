import { ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  ADMIN_OVERVIEW_PERIOD_LABELS,
  AdminOverviewPeriodSchema,
  type AdminOverviewPeriod,
} from '../domain/admin-schema'

const PERIOD_OPTIONS: readonly AdminOverviewPeriod[] = ['this-month', 'last-month', 'last-3-months']

interface OverviewPeriodSelectorProps {
  period: AdminOverviewPeriod
  onPeriodChange: (period: AdminOverviewPeriod) => void
}

/**
 * Small deterministic reporting-period control. `This month` is the approved
 * default; the additional options are a runtime recommendation, not
 * source-extracted labels.
 */
export function OverviewPeriodSelector({ period, onPeriodChange }: OverviewPeriodSelectorProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Reporting period: ${ADMIN_OVERVIEW_PERIOD_LABELS[period]}`}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] border border-border bg-surface px-2.5 text-[12px] leading-[16px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span>{ADMIN_OVERVIEW_PERIOD_LABELS[period]}</span>
        <ChevronDown className="size-3.5 text-foreground-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[170px]">
        <DropdownMenuRadioGroup
          value={period}
          onValueChange={(value: unknown) => {
            const parsed = AdminOverviewPeriodSchema.safeParse(value)
            if (parsed.success) {
              onPeriodChange(parsed.data)
            }
          }}
        >
          {PERIOD_OPTIONS.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              value={option}
              className="flex h-8 cursor-default items-center rounded-[6px] px-2 text-[13px] leading-[18px] text-foreground outline-none select-none data-checked:bg-surface-hover data-highlighted:bg-surface-hover"
            >
              {ADMIN_OVERVIEW_PERIOD_LABELS[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
