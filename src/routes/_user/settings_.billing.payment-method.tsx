import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_user/settings_/billing/payment-method')({
  beforeLoad: () => {
    throw redirect({ to: '/settings/billing', replace: true })
  },
})
