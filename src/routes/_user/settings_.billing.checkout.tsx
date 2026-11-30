import { createFileRoute } from '@tanstack/react-router'
import { CheckoutPage } from '@/features/billing/components/checkout-page'

export const Route = createFileRoute('/_user/settings_/billing/checkout')({
  head: () => ({ meta: [{ title: 'Checkout — Specenter' }] }),
  component: CheckoutPage,
})
