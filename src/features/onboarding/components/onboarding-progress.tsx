import type { OnboardingStep } from '@/schemas/auth-onboarding'
import { cn } from '@/lib/cn'
import { ONBOARDING_STEPS } from '../onboarding-options'

interface OnboardingProgressProps {
  currentStep: OnboardingStep
}

export function OnboardingProgress({ currentStep }: OnboardingProgressProps) {
  return (
    <nav aria-label="Onboarding progress" className="grid grid-cols-3 gap-2 md:gap-3">
      {ONBOARDING_STEPS.map((item) => {
        const isCurrent = item.step === currentStep
        const isCompleted = item.step < currentStep
        const isReached = isCurrent || isCompleted

        return (
          <div
            key={item.step}
            aria-current={isCurrent ? 'step' : undefined}
            className="flex flex-col gap-1.5"
          >
            <div
              className={cn(
                'h-1 w-full rounded-full transition-colors',
                isReached ? 'bg-accent' : 'bg-surface-secondary dark:bg-surface-elevated',
              )}
            />
            <span
              className={cn(
                'text-[12px] leading-[1.35]',
                isCurrent
                  ? 'font-medium text-foreground'
                  : isCompleted
                    ? 'font-normal text-accent-text dark:text-[#67D8F7]'
                    : 'font-normal text-foreground-muted',
              )}
            >
              <span className="hidden sm:inline">{item.label}</span>
              <span className="sm:hidden">{item.shortLabel}</span>
            </span>
          </div>
        )
      })}
    </nav>
  )
}
