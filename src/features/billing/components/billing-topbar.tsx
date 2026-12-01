import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { getButtonClassName } from '@/components/ui/button'
import { SpecenterLogo } from '@/components/brand'

export function BillingTopbar({
  backTo = '/settings/billing',
  backLabel = 'Back to billing',
}: {
  backTo?: '/settings/billing' | '/settings/billing/plans' | '/app'
  backLabel?: string
}) {
  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-border bg-surface px-4 md:px-6">
      <SpecenterLogo kind="lockup" size={88} />
      <Link
        to={backTo}
        aria-label={backLabel}
        className={getButtonClassName({
          variant: 'secondary',
          size: 'sm',
          className: '!h-[35px] gap-1.5 px-3.5 text-[13px]',
        })}
      >
        <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline">{backLabel}</span>
        <span className="md:hidden">Back</span>
      </Link>
    </header>
  )
}
