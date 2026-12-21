import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useBillingQuery } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'
import { useSessionStore } from '@/stores/session'
import { UsageLimitDialog } from './usage-limit-dialog'
import { PricingModal } from './pricing-modal'

/**
 * Shared contextual recovery action for AI workflows that already reported an
 * insufficient-usage outcome. It never retries the AI operation automatically.
 */
export function UsageLimitAction({
  label = 'View usage options',
  className,
  billingService = serverBillingService,
}: {
  label?: string
  className?: string
  billingService?: BillingService
}) {
  const user = useSessionStore((state) => state.user)
  const query = useBillingQuery(user?.id, billingService)
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const [open, setOpen] = useState(false)
  const [pricingOpen, setPricingOpen] = useState(false)

  if (!query.data) {
    return (
      <Button
        variant="secondary"
        size="sm"
        className={className}
        onClick={() => {
          void navigate({ to: '/settings/billing' })
        }}
      >
        View billing
      </Button>
    )
  }

  return (
    <>
      <Button variant="primary" size="sm" className={className} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open ? (
        <UsageLimitDialog
          billing={query.data}
          onClose={() => setOpen(false)}
          onAddUsage={() => {
            setOpen(false)
            void navigate({
              to: '/settings/billing',
              search: { returnTo: pathname },
            })
          }}
          onViewPlans={() => {
            setOpen(false)
            setPricingOpen(true)
          }}
          onRenew={() => {
            setOpen(false)
            void navigate({
              to: '/settings/billing',
              search: { returnTo: pathname },
            })
          }}
          onRetryUsage={() => {
            void query.refetch()
          }}
        />
      ) : null}
      <PricingModal open={pricingOpen} onOpenChange={setPricingOpen} />
    </>
  )
}
