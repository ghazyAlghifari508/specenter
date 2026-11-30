import { useNavigate } from '@tanstack/react-router'
import { AlertCircle, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  sanitizeInternalRedirect,
  type CodingTool,
  type OnboardingStep,
} from '@/schemas/auth-onboarding'
import { resolvePendingIdeaDestination } from '@/lib/pending-idea'
import { mockOnboardingService, type OnboardingService } from '@/services/mock/onboarding'
import { useMockSessionHydration, useMockSessionStore } from '@/stores/mock-session'
import { OnboardingLayout } from './components/onboarding-layout'
import { OnboardingProgress } from './components/onboarding-progress'
import { getOnboardingStepMeta } from './onboarding-options'
import { AboutYouStep } from './steps/about-you'
import { CodingWorkflowStep } from './steps/coding-workflow'
import { ProjectPreferencesStep } from './steps/project-preferences'

interface OnboardingPageProps {
  stepParam?: OnboardingStep
  redirectParam?: string
  onboardingService?: OnboardingService
  outcomeOverride?: 'success' | 'save-failed'
}

function toggleListValue<T extends string>(items: readonly T[], value: T): T[] {
  return items.includes(value) ? items.filter((item) => item !== value) : [...items, value]
}

export function OnboardingPage({
  stepParam,
  redirectParam,
  onboardingService = mockOnboardingService,
  outcomeOverride,
}: OnboardingPageProps) {
  useMockSessionHydration()
  const navigate = useNavigate()

  const status = useMockSessionStore((state) => state.status)
  const user = useMockSessionStore((state) => state.user)
  const onboardingStatus = useMockSessionStore((state) => state.onboardingStatus)
  const storeStep = useMockSessionStore((state) => state.currentStep)
  const draftPreferences = useMockSessionStore((state) => state.draftPreferences)
  const setStep = useMockSessionStore((state) => state.setStep)
  const updateDraft = useMockSessionStore((state) => state.updateDraft)
  const completeOnboarding = useMockSessionStore((state) => state.completeOnboarding)
  const skipOnboarding = useMockSessionStore((state) => state.skipOnboarding)

  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const safeRedirect = sanitizeInternalRedirect(redirectParam)
  const destination = resolvePendingIdeaDestination(safeRedirect) ?? '/app'

  useEffect(() => {
    if (status === 'initializing') {
      return
    }
    if (status === 'unauthenticated') {
      void navigate({
        to: '/login',
        search: safeRedirect ? { redirect: safeRedirect } : {},
        replace: true,
      })
      return
    }
    if (onboardingStatus === 'completed' || onboardingStatus === 'skipped') {
      void navigate({
        to: destination as never,
        replace: true,
      })
    }
  }, [destination, navigate, onboardingStatus, safeRedirect, status])

  if (status === 'initializing') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground-secondary">
        <div className="flex items-center gap-2.5 text-[14px]">
          <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
          <span>Restoring session...</span>
        </div>
      </div>
    )
  }

  if (
    status !== 'authenticated' ||
    !user ||
    onboardingStatus === 'completed' ||
    onboardingStatus === 'skipped'
  ) {
    return null
  }

  const currentStep = stepParam ?? storeStep
  const stepMeta = getOnboardingStepMeta(currentStep)

  function scrollTopCleanly() {
    if (typeof window !== 'undefined') {
      try {
        window.scrollTo({ top: 0, behavior: 'auto' })
      } catch {
        // Ignore unimplemented scrollTo in test environments.
      }
    }
  }

  function goToStep(nextStep: OnboardingStep) {
    if (isSaving) {
      return
    }
    setSaveError(null)
    setStep(nextStep)
    scrollTopCleanly()
    void navigate({
      to: '/onboarding',
      search: {
        step: nextStep,
        ...(safeRedirect ? { redirect: safeRedirect } : {}),
      },
      replace: false,
    })
  }

  function handleSkipOnboarding() {
    if (isSaving) {
      return
    }
    skipOnboarding()
    void navigate({
      to: destination as never,
      replace: true,
    })
  }

  function handleStepSkip() {
    if (currentStep < 3) {
      goToStep((currentStep + 1) as OnboardingStep)
      return
    }
    handleSkipOnboarding()
  }

  function handleToggleCodingTool(tool: CodingTool) {
    updateDraft((current) => {
      if (tool === 'none-yet') {
        const nextTools: CodingTool[] = current.codingTools.includes('none-yet') ? [] : ['none-yet']
        return { ...current, codingTools: nextTools }
      }
      const withoutNone = current.codingTools.filter((item) => item !== 'none-yet')
      return {
        ...current,
        codingTools: toggleListValue(withoutNone, tool),
      }
    })
  }

  async function handleFinishOnboarding() {
    if (isSaving || !user) {
      return
    }

    const latestPreferences = useMockSessionStore.getState().draftPreferences

    setIsSaving(true)
    setSaveError(null)

    const result = await onboardingService.savePreferences({
      userId: user.id,
      preferences: latestPreferences,
      outcomeOverride,
    })

    if (!mountedRef.current) {
      return
    }

    setIsSaving(false)

    if (!result.ok) {
      setSaveError(result.message)
      return
    }

    completeOnboarding(result.savedPreferences)
    void navigate({
      to: destination as never,
      replace: true,
    })
  }

  return (
    <OnboardingLayout isBusy={isSaving} onSkipOnboarding={handleSkipOnboarding}>
      <div className="flex flex-col gap-7">
        <OnboardingProgress currentStep={currentStep} />

        <div className="space-y-1.5">
          <h1 className="text-[26px] leading-[1.2] font-normal tracking-[-0.025em] text-foreground md:text-[30px]">
            {stepMeta.title}
          </h1>
          <p className="text-[14px] leading-[1.45] text-foreground-secondary">
            {stepMeta.subtitle}
          </p>
        </div>

        {currentStep === 1 ? (
          <AboutYouStep
            preferences={draftPreferences}
            disabled={isSaving}
            onSelectRole={(role) => updateDraft((current) => ({ ...current, role }))}
            onSelectExperience={(experienceLevel) =>
              updateDraft((current) => ({ ...current, experienceLevel }))
            }
          />
        ) : currentStep === 2 ? (
          <CodingWorkflowStep
            preferences={draftPreferences}
            disabled={isSaving}
            onToggleTool={handleToggleCodingTool}
            onSelectHabit={(planningHabit) =>
              updateDraft((current) => ({ ...current, planningHabit }))
            }
          />
        ) : (
          <ProjectPreferencesStep
            preferences={draftPreferences}
            disabled={isSaving}
            onToggleSoftwareType={(softwareType) =>
              updateDraft((current) => ({
                ...current,
                softwareTypes: toggleListValue(current.softwareTypes, softwareType),
              }))
            }
            onToggleGoal={(goal) =>
              updateDraft((current) => ({
                ...current,
                planningGoals: toggleListValue(current.planningGoals, goal),
              }))
            }
          />
        )}

        <div className="flex flex-col gap-3">
          {saveError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[10px] border border-danger/30 bg-danger-subtle/60 px-3.5 py-2.5 text-[13px] leading-[1.45] text-danger-text dark:border-danger/40 dark:bg-danger/15"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{saveError}</span>
            </div>
          ) : null}

          <div className="flex items-center justify-between border-t border-border pt-5">
            {currentStep > 1 ? (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => goToStep((currentStep - 1) as OnboardingStep)}
                className="inline-flex h-9 items-center rounded-[6px] px-2.5 text-[14px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                &larr; Back
              </button>
            ) : (
              <span aria-hidden="true" />
            )}

            <div className="flex items-center gap-2 md:gap-3">
              <button
                type="button"
                disabled={isSaving}
                onClick={handleStepSkip}
                className="inline-flex h-[38px] items-center justify-center rounded-[8px] px-3.5 text-[14px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Skip
              </button>

              {currentStep < 3 ? (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => goToStep((currentStep + 1) as OnboardingStep)}
                  className="inline-flex h-10 items-center justify-center rounded-[8px] bg-accent px-[18px] text-[14px] font-medium text-[#062B36] transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-65 dark:text-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  Continue &rarr;
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSaving}
                  aria-busy={isSaving || undefined}
                  onClick={() => void handleFinishOnboarding()}
                  className={
                    isSaving
                      ? 'inline-flex h-10 items-center justify-center gap-2 rounded-[8px] bg-accent-subtle px-[18px] text-[14px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                      : 'inline-flex h-10 items-center justify-center gap-2 rounded-[8px] bg-accent px-[18px] text-[14px] font-medium text-[#062B36] transition-colors hover:bg-accent-hover dark:text-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background'
                  }
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-[15px] w-[15px] animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Get started &rarr;</span>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </OnboardingLayout>
  )
}
