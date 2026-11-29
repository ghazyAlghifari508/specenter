import { useEffect, useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { LANDING_ANCHOR_IDS } from '@/components/layout/public/public-navigation'
import { WORKFLOW_STEPS } from '@/features/landing/data/landing-content'
import { useInView } from '@/features/landing/lib/use-in-view'
import { usePrefersReducedMotion } from '@/features/landing/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/cn'

function renderStepPreview(index: number) {
  switch (index) {
    case 0:
      return (
        <div className="mt-4 rounded-[8px] border border-[#343434] bg-[#242424] px-3 py-2.5 text-[12px] text-[#D4D4D4]">
          A meal planner for two…
        </div>
      )
    case 1:
      return (
        <div className="mt-4 space-y-1.5 rounded-[8px] border border-[#343434] bg-[#242424] p-3 text-[12px]">
          <p className="text-[#8A8A8A]">Who uses it?</p>
          <p className="inline-flex rounded-[6px] border border-[var(--accent)]/40 bg-[#1D1D1D] px-2.5 py-1 text-white">
            Just the two of us
          </p>
        </div>
      )
    case 2:
      return (
        <div className="mt-4 flex flex-wrap gap-1.5 rounded-[8px] border border-[#343434] bg-[#242424] p-3">
          {['Next.js', 'Postgres', 'Vercel'].map((tag) => (
            <span
              key={tag}
              className="rounded-[6px] border border-[#343434] bg-[#1D1D1D] px-2 py-1 font-mono text-[11px] text-[#D4D4D4]"
            >
              {tag}
            </span>
          ))}
        </div>
      )
    case 3:
      return (
        <div className="mt-4 space-y-2 rounded-[8px] border border-[#343434] bg-[#242424] p-3 text-[12px]">
          <div className="rounded-[6px] border border-[#343434] bg-[#1D1D1D] px-2.5 py-1 font-medium text-white">
            Meal planner
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <span className="rounded-[6px] border border-[var(--accent)]/40 bg-[#1D1D1D] px-2 py-1 text-center text-[11px] text-[#D4D4D4]">
              Plans
            </span>
            <span className="rounded-[6px] border border-[#343434] bg-[#1D1D1D] px-2 py-1 text-center text-[11px] text-[#D4D4D4]">
              List
            </span>
          </div>
        </div>
      )
    default:
      return (
        <div className="mt-4 space-y-1.5 rounded-[8px] border border-[#343434] bg-[#242424] p-3 font-mono text-[11px] text-[#D4D4D4]">
          <p>prd.md</p>
          <p>acceptance-criteria.md</p>
          <p className="text-[var(--accent)]">tasks/</p>
        </div>
      )
  }
}

/**
 * Five-step Planning Workflow section (`#how-it-works`), intentionally dark `#161616` in both Light and Dark modes.
 */
export function WorkflowSection() {
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: sectionRef, inView } = useInView<HTMLElement>({
    threshold: 0.2,
    triggerOnce: false,
    fallbackInView: false,
  })

  const [activeStepIndex, setActiveStepIndex] = useState(0)
  const [userSelected, setUserSelected] = useState(false)

  useEffect(() => {
    if (!inView || prefersReducedMotion || userSelected) {
      return
    }

    const timer = setInterval(() => {
      setActiveStepIndex((prev) => (prev + 1) % WORKFLOW_STEPS.length)
    }, 2800)

    return () => clearInterval(timer)
  }, [inView, prefersReducedMotion, userSelected])

  const activeStep = WORKFLOW_STEPS[activeStepIndex] ?? WORKFLOW_STEPS[0]!
  const connectorWidth = ((activeStepIndex + 1) / WORKFLOW_STEPS.length) * 100

  return (
    <section
      ref={sectionRef}
      id={LANDING_ANCHOR_IDS.howItWorks}
      aria-labelledby="workflow-section-heading"
      className="scroll-mt-20 bg-[#161616] py-16 text-white md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[650px]">
            <h2
              id="workflow-section-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-white md:text-[34px] lg:text-[38px]"
            >
              How a project gets planned
            </h2>
            <p className="mt-3 text-[16px] leading-[1.6] text-[#B9B9B9] md:text-[17px]">
              Five steps, from your first sentence to a folder of documents you can hand to an
              agent.
            </p>
          </div>
          <p className="font-mono text-[12px] text-[#8A8A8A]">
            Step {activeStep.number} of 0{WORKFLOW_STEPS.length}
          </p>
        </div>

        {/* Connector progression bar */}
        <div
          aria-hidden="true"
          className="mt-8 h-[2px] w-full overflow-hidden rounded-full bg-[#292929]"
        >
          <div
            className="h-full bg-[var(--accent)] transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${connectorWidth}%` }}
          />
        </div>

        <ol className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {WORKFLOW_STEPS.map((step, index) => {
            const isActive = index === activeStepIndex
            return (
              <li key={step.number} className="flex">
                <button
                  type="button"
                  onClick={() => {
                    setUserSelected(true)
                    setActiveStepIndex(index)
                  }}
                  aria-current={isActive ? 'step' : undefined}
                  className={cn(
                    'flex w-full cursor-pointer flex-col justify-between rounded-[12px] border p-5 text-left transition-colors duration-150 motion-reduce:transition-none',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                    isActive
                      ? 'border-[var(--accent)] bg-[#1D1D1D]'
                      : 'border-[#292929] bg-[#1B1B1B] hover:border-[#343434] hover:bg-[#1D1D1D]',
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'font-mono text-[12px] font-medium',
                          isActive ? 'text-[var(--accent)]' : 'text-[#8A8A8A]',
                        )}
                      >
                        {step.number}
                      </span>
                      {isActive ? (
                        <span
                          className="size-1.5 rounded-full bg-[var(--accent)]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                    <h3 className="mt-3 text-[16px] font-medium leading-[1.35] text-white">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-[1.5] text-[#B9B9B9]">
                      {step.description}
                    </p>
                  </div>

                  {renderStepPreview(index)}
                </button>
              </li>
            )
          })}
        </ol>
      </PublicContainer>
    </section>
  )
}
