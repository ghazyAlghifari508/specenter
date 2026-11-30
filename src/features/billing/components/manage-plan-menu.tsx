import { ChevronDown } from 'lucide-react'
import { getButtonClassName } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function ManagePlanMenu({
  onChangePlan,
  onCancelSubscription,
}: {
  onChangePlan: () => void
  onCancelSubscription: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={getButtonClassName({
          variant: 'secondary',
          size: 'sm',
          className: '!h-[35px] shrink-0 gap-1.5 px-3.5 text-[13px]',
        })}
      >
        <span>Manage plan</span>
        <ChevronDown className="size-3.5 text-foreground-secondary" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="bottom" sideOffset={6} className="w-[210px] p-1.5">
        <DropdownMenuItem className="h-[33px] px-2.5 text-[13px]" onClick={onChangePlan}>
          Change plan
        </DropdownMenuItem>
        <DropdownMenuItem
          destructive
          className="h-[33px] px-2.5 text-[13px]"
          onClick={onCancelSubscription}
        >
          Cancel subscription
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
