import { createFileRoute } from '@tanstack/react-router'
import { OnboardingPage } from '@/features/onboarding/onboarding-page'
import { parseOnboardingStepParam, type OnboardingStep } from '@/schemas/auth-onboarding'

export interface OnboardingRouteSearch {
  step?: OnboardingStep
  redirect?: string
}

export const Route = createFileRoute('/onboarding')({
  validateSearch: (search: Record<string, unknown>): OnboardingRouteSearch => {
    const parsedStep = parseOnboardingStepParam(search.step)
    const parsedRedirect =
      typeof search.redirect === 'string' && search.redirect.length > 0
        ? search.redirect
        : undefined
    return {
      ...(parsedStep !== undefined ? { step: parsedStep } : {}),
      ...(parsedRedirect !== undefined ? { redirect: parsedRedirect } : {}),
    }
  },
  head: () => ({
    meta: [
      { title: 'Onboarding — Specenter' },
      {
        name: 'description',
        content: 'Personalize your Specenter architecture planning workspace.',
      },
    ],
  }),
  component: OnboardingRoute,
})

function OnboardingRoute() {
  const { step, redirect } = Route.useSearch()
  return <OnboardingPage stepParam={step} redirectParam={redirect} />
}
