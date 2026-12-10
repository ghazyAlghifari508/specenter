import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * Legacy standalone plan-selection URL retained for existing links/bookmarks.
 * Plan selection now lives in the shared PricingModal on billing settings.
 */
export const Route = createFileRoute('/_user/settings_/billing/plans')({
  beforeLoad: () => {
    throw redirect({
      to: '/settings/billing',
      search: { pricing: 'open' },
      replace: true,
    })
  },
})
