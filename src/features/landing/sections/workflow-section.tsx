import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

interface PlanningStep {
  number: string
  title: string
  description: string
}

const PLANNING_STEPS: readonly PlanningStep[] = [
  {
    number: '01',
    title: 'Describe your idea',
    description: 'Explain what you want to build in your own words.',
  },
  {
    number: '02',
    title: 'Clarify the requirements',
    description: 'Answer discovery questions about users, scope, and priorities.',
  },
  {
    number: '03',
    title: 'Choose your stack',
    description: 'Review suggested technologies or select your own.',
  },
  {
    number: '04',
    title: 'Organize features',
    description: 'Shape your application modules and feature hierarchy.',
  },
  {
    number: '05',
    title: 'Generate specifications and tasks',
    description: 'Create the PRD, acceptance criteria, and implementation task plan.',
  },
  {
    number: '06',
    title: 'Hand off the plan',
    description: 'Use the completed planning artifacts with your preferred coding agent.',
  },
] as const

function StepPreview({ index }: { index: number }) {
  switch (index) {
    case 0:
      return (
        <div className="rounded-[10px] border border-border bg-surface p-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            New project
          </p>
          <div className="mt-3 rounded-[8px] border border-border px-3 py-2.5 text-[13px] leading-[1.5] text-foreground">
            An expense tracker for students who split rent and groceries.
          </div>
          <div className="mt-3 flex items-center justify-end gap-2">
            <span className="rounded-[6px] bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-foreground">
              Start planning
            </span>
          </div>
        </div>
      )
    case 1:
      return (
        <div className="rounded-[10px] border border-border bg-surface p-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            Discovery · 2 of 5
          </p>
          <p className="mt-3 text-[13px] font-medium text-foreground">Who uses the app?</p>
          <div className="mt-2.5 space-y-1.5">
            {['Students sharing a flat', 'Individual budgeters', 'Small households'].map(
              (option, optionIndex) => (
                <div
                  key={option}
                  className={cn(
                    'rounded-[7px] border px-2.5 py-1.5 text-[12px]',
                    optionIndex === 0
                      ? 'border-[var(--accent)] bg-accent-subtle/50 text-foreground'
                      : 'border-border text-foreground-secondary',
                  )}
                >
                  {option}
                </div>
              ),
            )}
          </div>
        </div>
      )
    case 2:
      return (
        <div className="rounded-[10px] border border-border bg-surface p-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            Tech stack
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              ['Frontend', 'React'],
              ['Framework', 'TanStack Start'],
              ['Database', 'PostgreSQL'],
              ['ORM', 'Drizzle'],
            ].map(([category, value]) => (
              <div key={category} className="rounded-[7px] border border-border px-2.5 py-2">
                <p className="text-[10px] text-foreground-muted">{category}</p>
                <p className="mt-0.5 text-[12px] font-medium text-foreground">{value}</p>
              </div>
            ))}
          </div>
        </div>
      )
    case 3:
      return (
        <div className="rounded-[10px] border border-border bg-[var(--canvas-background)] p-4">
          <div className="rounded-[7px] border border-border bg-surface px-3 py-1.5 text-center text-[12px] font-medium text-foreground">
            Expense tracker
          </div>
          <svg viewBox="0 0 200 18" className="my-1 h-4 w-full" fill="none" aria-hidden="true">
            <path d="M100 0V8M42 8H158M42 8V16M100 8V16M158 8V16" stroke="var(--canvas-edge)" />
          </svg>
          <div className="grid grid-cols-3 gap-2">
            {['Expenses', 'Budgets', 'Reports'].map((module, moduleIndex) => (
              <div
                key={module}
                className={cn(
                  'rounded-[7px] border bg-surface px-2 py-1.5 text-center text-[11px]',
                  moduleIndex === 0
                    ? 'border-[var(--accent)] text-foreground'
                    : 'border-border text-foreground-secondary',
                )}
              >
                {module}
              </div>
            ))}
          </div>
          <p className="mt-2.5 text-[10px] text-foreground-muted">1 module · 3 features</p>
        </div>
      )
    case 4:
      return (
        <div className="rounded-[10px] border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[11px] text-foreground-muted">prd.md</p>
            <span className="font-mono text-[10px] text-foreground-muted">v2</span>
          </div>
          <p className="mt-2 text-[13px] font-medium text-foreground">1. Overview</p>
          <p className="mt-1 text-[11px] leading-[1.55] text-foreground-secondary">
            A shared expense tracker for students, with recurring rent and category budgets.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {['acceptance-criteria.md', 'tasks/'].map((file) => (
              <span
                key={file}
                className="rounded-[5px] border border-border px-2 py-0.5 font-mono text-[10px] text-foreground-secondary"
              >
                {file}
              </span>
            ))}
          </div>
        </div>
      )
    default:
      return (
        <div className="rounded-[10px] border border-border bg-surface p-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            Export
          </p>
          <div className="mt-3 space-y-1.5 font-mono text-[11px] text-foreground-secondary">
            {[
              'prd.md',
              'acceptance-criteria.md',
              'tasks/01-schema.md',
              'tasks/02-recurring.md',
            ].map((file) => (
              <p key={file} className="flex items-center gap-2">
                <Check className="size-3 text-foreground-muted" aria-hidden="true" />
                {file}
              </p>
            ))}
          </div>
        </div>
      )
  }
}

/**
 * Planning workflow as an interactive walkthrough: explicit step selection on
 * the left, one persistent product preview on the right. No scroll hijacking;
 * autoplay only advances while the section is on screen and untouched.
 */
export function WorkflowSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: sectionRef, inView } = useInView<HTMLElement>({
    threshold: 0.25,
    triggerOnce: false,
    fallbackInView: false,
  })

  const [activeIndex, setActiveIndex] = useState(0)
  const [userSelected, setUserSelected] = useState(false)

  useEffect(() => {
    if (!inView || prefersReducedMotion || userSelected) {
      return
    }

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return
      }
      setActiveIndex((prev) => (prev + 1) % PLANNING_STEPS.length)
    }, 5200)

    return () => clearInterval(timer)
  }, [inView, prefersReducedMotion, userSelected])

  const activeStep = PLANNING_STEPS[activeIndex] ?? PLANNING_STEPS[0]!

  return (
    <section
      ref={sectionRef}
      id={LANDING_ANCHOR_IDS.howItWorks}
      aria-labelledby="workflow-section-heading"
      className="scroll-mt-20 border-t border-border-subtle bg-background py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-16">
          <div>
            <h2
              id="workflow-section-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
            >
              From an idea to an implementation plan
            </h2>
            <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
              Six steps, each one producing an artifact you can edit before moving on.
            </p>

            <ol className="mt-8 space-y-0.5">
              {PLANNING_STEPS.map((step, index) => {
                const isActive = index === activeIndex
                return (
                  <li key={step.number}>
                    <button
                      type="button"
                      onClick={() => {
                        setUserSelected(true)
                        setActiveIndex(index)
                      }}
                      aria-current={isActive ? 'step' : undefined}
                      className={cn(
                        'group flex w-full cursor-pointer items-start gap-3 rounded-[8px] px-3 py-3 text-left transition-colors duration-150 motion-reduce:transition-none',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                        isActive ? 'bg-surface-subtle' : 'hover:bg-surface-subtle/60',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 font-mono text-[12px] transition-colors duration-150',
                          isActive ? 'text-accent-text' : 'text-foreground-muted',
                        )}
                      >
                        {step.number}
                      </span>
                      <span className="min-w-0">
                        <span
                          className={cn(
                            'block text-[15px] leading-[1.35] transition-colors duration-150',
                            isActive ? 'font-medium text-foreground' : 'text-foreground-secondary',
                          )}
                        >
                          {step.title}
                        </span>
                        {isActive ? (
                          <span className="mt-1 block text-[13px] leading-[1.5] text-foreground-secondary">
                            {step.description}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>

          <div className="lg:sticky lg:top-24 lg:self-start">
            <div
              data-testid="workflow-preview"
              className="min-h-[300px] rounded-[14px] border border-border bg-surface-subtle p-4 sm:min-h-[320px] sm:p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-[12px] font-medium text-foreground-secondary">
                  {activeStep.title}
                </p>
                <p className="font-mono text-[11px] text-foreground-muted">
                  Step {activeStep.number} of 0{PLANNING_STEPS.length}
                </p>
              </div>
              <div
                key={activeStep.number}
                className="mt-4 animate-[discovery-slide-forward_220ms_cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none"
              >
                <StepPreview index={activeIndex} />
              </div>
            </div>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
