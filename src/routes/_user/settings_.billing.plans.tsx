import { createFileRoute } from '@tanstack/react-router'
import { PlanSelectionPage } from '@/features/billing/components/plan-selection-page'

export const Route = createFileRoute('/_user/settings_/billing/plans')({
  head: () => ({
    meta: [{ title: 'Choose your plan — Specenter' }],
  }),
  component: PlanSelectionPage,
})
