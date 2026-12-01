import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'
import {
  ARTIFACT_STAGE_HEIGHT,
  ArtifactPreviewFrame,
  ArtifactStage,
  ClickPulse,
  EASE_OUT,
  RevealBlock,
  RevealRow,
  SimCursor,
  cameraAt,
  type ArtifactCamera,
} from './primitives'
import { useArtifactPlayback, useArtifactSequence, type SequenceStep } from './sequence'
import { useInView } from '@/features/landing/lib/use-in-view'

const SCENE = {
  blank: 0,
  shell: 1,
  given: 2,
  when: 3,
  outcome: 4,
  valid: 5,
  out: 6,
} as const

const STEPS: readonly SequenceStep[] = [
  { scene: SCENE.blank, hold: 220, barrier: true },
  { scene: SCENE.shell, hold: 1300 },
  { scene: SCENE.given, hold: 1800 },
  { scene: SCENE.when, hold: 1900 },
  { scene: SCENE.outcome, hold: 2600 },
  { scene: SCENE.valid, hold: 3400 },
  { scene: SCENE.out, hold: 360, barrier: true },
]

const CAMERA: readonly ArtifactCamera[] = [
  { scale: 1.04, x: 0, y: -4 },
  { scale: 1.04, x: 0, y: -4 },
  { scale: 1.06, x: 0, y: -6 },
  { scale: 1.06, x: 0, y: -6 },
  { scale: 1.1, x: 0, y: -10 },
  { scale: 1.06, x: 0, y: -6 },
  { scale: 1.06, x: 0, y: -6 },
]

const AC_WORLD = { width: 472, height: 300 } as const

const FORM_BOX = { x: 4, y: 34, width: 206, height: 232 } as const
const CRITERIA_BOX = { x: 250, y: 34, width: 218, height: 232 } as const

const AMOUNT_FIELD_RIGHT = FORM_BOX.x + FORM_BOX.width - 12
const AMOUNT_FIELD_CENTER_Y = 102
const CONNECTOR_PATH = `M${AMOUNT_FIELD_RIGHT} ${AMOUNT_FIELD_CENTER_Y} C 222 ${AMOUNT_FIELD_CENTER_Y}, 222 185, 247 185`
const CONNECTOR_ARROW = 'M242 180 L248 185 L241 190'

const GIVEN_INVALID = 'The amount field is empty.'
const WHEN_INVALID = 'The user selects Save.'
const THEN_INVALID = 'Display a validation message and prevent submission.'

const GIVEN_VALID = 'A valid amount and category are provided.'
const WHEN_VALID = 'The user selects Save.'
const THEN_VALID = 'The expense is recorded and the monthly total is updated.'

const LABEL =
  'Illustration: a New expense form and its expected acceptance criteria. With an empty amount, selecting Save shows "Amount is required" and prevents submission. With a valid amount, the expense is recorded and the monthly total is updated.'

const SAVE_BUTTON_POINT = { x: 107, y: 205 }
const SAVE_BUTTON_CURSOR = { x: 136, y: 208 }
const AMOUNT_POINT = { x: 150, y: 102 }

function CriteriaRow({
  label,
  body,
  visible,
  delay,
}: {
  label: string
  body: string
  visible: boolean
  delay: number
}) {
  return (
    <RevealRow
      visible={visible}
      delay={delay}
      className="flex flex-1 flex-col justify-center px-3 py-2"
    >
      <p className="font-mono text-[8.5px] leading-[10px] tracking-[0.08em] text-foreground-muted">
        {label}
      </p>
      <p className="mt-1 text-[10px] leading-[14px] text-foreground-secondary">{body}</p>
    </RevealRow>
  )
}

function FieldLabel({ children }: { children: string }) {
  return <p className="text-[9px] leading-[12px] text-foreground-muted">{children}</p>
}

export function AcceptanceIllustration() {
  const { paused, reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible
  const scene = useArtifactSequence({
    steps: STEPS,
    finalScene: SCENE.valid,
    active,
    paused,
    reducedMotion,
    startDelayMs: 1800,
    startIndex: STEPS.length - 1,
  })

  const animate = active && !paused && !reducedMotion
  const shown = scene >= SCENE.shell
  const amountFocused = scene >= SCENE.given && scene < SCENE.valid
  const error = scene === SCENE.outcome
  const valid = scene >= SCENE.valid
  const saving = scene === SCENE.when
  const cursor = valid
    ? AMOUNT_POINT
    : scene === SCENE.when || scene === SCENE.outcome
      ? SAVE_BUTTON_CURSOR
      : { x: AMOUNT_POINT.x, y: AMOUNT_POINT.y - 24 }

  return (
    <div ref={ref} data-artifact-paused={!active || paused ? 'true' : undefined}>
      <ArtifactPreviewFrame surface="panel">
        <div className={ARTIFACT_STAGE_HEIGHT}>
          <ArtifactStage
            label={LABEL}
            world={AC_WORLD}
            camera={cameraAt(CAMERA, scene)}
            fadedOut={scene === SCENE.out}
          >
            <RevealBlock
              visible={shown}
              rise={6}
              duration={0.45}
              className="rounded-[9px] border border-border-subtle bg-background"
              style={{
                left: FORM_BOX.x,
                top: FORM_BOX.y,
                width: FORM_BOX.width,
                height: FORM_BOX.height,
              }}
            >
              <div className="flex h-full flex-col p-3">
                <p className="text-[11.5px] leading-[15px] font-medium text-foreground">
                  New expense
                </p>

                <div className="mt-3">
                  <FieldLabel>Amount</FieldLabel>
                  <div
                    className={cn(
                      'mt-1 flex h-[26px] items-center gap-1 rounded-[6px] border bg-input-bg px-2 transition-[border-color,box-shadow] duration-200',
                      error
                        ? 'border-danger shadow-[0_0_0_2px_rgba(217,45,32,0.14)]'
                        : amountFocused
                          ? 'border-accent shadow-[0_0_0_2px_rgba(0,184,237,0.16)]'
                          : 'border-border-input',
                    )}
                  >
                    <span className="text-[10.5px] text-foreground-muted">$</span>
                    {valid ? (
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.24, ease: EASE_OUT }}
                        className="text-[10.5px] text-foreground"
                      >
                        25.00
                      </motion.span>
                    ) : null}
                    {amountFocused ? (
                      <span
                        className={cn(
                          'ml-px inline-block h-[11px] w-[1.5px] bg-accent',
                          animate && 'animate-caret-blink',
                        )}
                      />
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      'mt-1 h-[14px] text-[9px] leading-[14px] transition-opacity duration-200',
                      error ? 'text-danger-text opacity-100' : 'text-danger-text opacity-0',
                    )}
                  >
                    Amount is required
                  </p>
                </div>

                <div className="mt-1">
                  <FieldLabel>Category</FieldLabel>
                  <div className="mt-1 flex h-[26px] items-center justify-between rounded-[6px] border border-border-input bg-input-bg px-2">
                    <span className="text-[10.5px] text-foreground">Food &amp; drinks</span>
                    <ChevronDown className="size-3 text-foreground-muted" aria-hidden="true" />
                  </div>
                </div>

                <div
                  className={cn(
                    'mt-3 flex h-[28px] items-center justify-center rounded-[6px] bg-accent text-[10px] font-medium text-accent-foreground transition-transform duration-150',
                    saving && 'scale-[0.985]',
                  )}
                >
                  Save expense
                </div>

                <div
                  className={cn(
                    'mt-1 flex h-[28px] items-center gap-1.5 rounded-[6px] px-2 transition-opacity duration-300',
                    valid ? 'bg-success-subtle opacity-100' : 'bg-transparent opacity-0',
                  )}
                >
                  <Check className="size-2.5 shrink-0 text-success" aria-hidden="true" />
                  <span className="text-[8px] leading-[9.5px] text-success-text">
                    Expense recorded and monthly total updated
                  </span>
                </div>
              </div>
            </RevealBlock>

            <RevealBlock
              visible={shown}
              rise={6}
              duration={0.45}
              delay={0.1}
              className="rounded-[9px] border border-border-subtle bg-background"
              style={{
                left: CRITERIA_BOX.x,
                top: CRITERIA_BOX.y,
                width: CRITERIA_BOX.width,
                height: CRITERIA_BOX.height,
              }}
            >
              <div className="flex h-full flex-col">
                <header className="flex items-center justify-between border-b border-border-subtle px-3 py-2">
                  <span className="text-[11.5px] leading-[14px] font-medium text-foreground">
                    Acceptance criteria
                  </span>
                  <span className="font-mono text-[8px] text-foreground-muted">Create expense</span>
                </header>

                <div className="flex min-h-0 flex-1 flex-col">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div
                      key={valid ? 'valid' : 'invalid'}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.3, ease: EASE_OUT }}
                      className="flex flex-1 flex-col divide-y divide-border-subtle"
                    >
                      {valid ? (
                        <>
                          <CriteriaRow label="GIVEN" body={GIVEN_VALID} visible delay={0.05} />
                          <CriteriaRow label="WHEN" body={WHEN_VALID} visible delay={0.1} />
                          <CriteriaRow label="THEN" body={THEN_VALID} visible delay={0.15} />
                        </>
                      ) : (
                        <>
                          <CriteriaRow
                            label="GIVEN"
                            body={GIVEN_INVALID}
                            visible={scene >= SCENE.given}
                            delay={0.12}
                          />
                          <CriteriaRow
                            label="WHEN"
                            body={WHEN_INVALID}
                            visible={scene >= SCENE.when}
                            delay={0.35}
                          />
                          <CriteriaRow
                            label="THEN"
                            body={THEN_INVALID}
                            visible={scene >= SCENE.outcome}
                            delay={0.55}
                          />
                        </>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </RevealBlock>

            <svg
              width={AC_WORLD.width}
              height={AC_WORLD.height}
              viewBox={`0 0 ${AC_WORLD.width} ${AC_WORLD.height}`}
              fill="none"
              className="pointer-events-none absolute inset-0"
            >
              <motion.path
                d={CONNECTOR_PATH}
                stroke="var(--accent)"
                strokeWidth={1.25}
                strokeLinecap="round"
                initial={false}
                animate={{ pathLength: error ? 1 : 0, opacity: error ? 1 : 0 }}
                transition={{ duration: error ? 0.5 : 0, ease: EASE_OUT }}
              />
              <motion.path
                d={CONNECTOR_ARROW}
                stroke="var(--accent)"
                strokeWidth={1.25}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={false}
                animate={{ opacity: error ? 1 : 0 }}
                transition={{ duration: error ? 0.2 : 0, delay: error ? 0.4 : 0 }}
              />
            </svg>

            <SimCursor
              visible={scene >= SCENE.given && scene < SCENE.out}
              x={cursor.x}
              y={cursor.y}
            />
            <ClickPulse
              x={SAVE_BUTTON_POINT.x}
              y={SAVE_BUTTON_POINT.y}
              active={scene === SCENE.when}
              delay={0.6}
            />
          </ArtifactStage>
        </div>
      </ArtifactPreviewFrame>
    </div>
  )
}
