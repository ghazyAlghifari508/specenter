import { createFileRoute } from '@tanstack/react-router'
import { PricingPage } from '@/features/pricing/pricing-page'

export const Route = createFileRoute('/_public/pricing')({
  head: () => ({
    meta: [
      { title: 'Plans & Pricing — Specenter' },
      {
        name: 'description',
        content:
          'Compare Free, Pro, and Max plans, monthly AI usage allowances, and optional extra AI usage for Specenter.',
      },
    ],
  }),
  component: PricingPage,
})
