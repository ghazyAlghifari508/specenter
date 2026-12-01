import { motion } from 'motion/react'
import { cn } from '@/lib/cn'
import {
  ARTIFACT_STAGE_HEIGHT,
  ArtifactPreviewFrame,
  ArtifactStage,
  EASE_OUT,
  RevealBlock,
  RevealWords,
  cameraAt,
  type ArtifactCamera,
} from './primitives'
import { useArtifactPlayback, useArtifactSequence, type SequenceStep } from './sequence'
import { useInView } from '@/features/landing/lib/use-in-view'

const SCENE = {
  blank: 0,
  document: 1,
  scope: 2,
  subsection: 3,
  focus: 4,
  out: 5,
} as const

const STEPS: readonly SequenceStep[] = [
  { scene: SCENE.blank, hold: 220, barrier: true },
  { scene: SCENE.document, hold: 1200 },
  { scene: SCENE.scope, hold: 2000 },
  { scene: SCENE.subsection, hold: 2200 },
  { scene: SCENE.focus, hold: 3800 },
  { scene: SCENE.out, hold: 360, barrier: true },
]

const CAMERA: readonly ArtifactCamera[] = [
  { scale: 1.06, x: 0, y: -6 },
  { scale: 1.06, x: 0, y: -6 },
  { scale: 1.06, x: 0, y: -4 },
  { scale: 1.08, x: 0, y: -14 },
  { scale: 1.12, x: 0, y: -24 },
  { scale: 1.12, x: 0, y: -24 },
]

const PRD_WORLD = { width: 472, height: 300 } as const

const SCOPE_REQUIREMENT = 'Users can record expenses, set budgets, and view spending reports.'
const SUBSECTION_REQUIREMENT =
  'Support weekly and monthly recurrence for saved expenses. Record each occurrence automatically.'

const CONTENTS = [
  { id: 'overview', label: 'Overview', indented: false },
  { id: 'scope', label: 'Product scope', indented: false },
  { id: 'user-flows', label: 'User flows', indented: false },
  { id: 'data-model', label: 'Data model', indented: false },
] as const

const LABEL =
  'Illustration: a Product requirements document for Expense Tracker. The Product scope section is written out requirement by requirement, then a Recurring expenses subsection is added and its entry appears in the document contents.'

function ContentsItem({
  label,
  indented,
  active,
}: {
  label: string
  indented: boolean
  active: boolean
}) {
  return (
    <span
      className={cn(
        'flex h-[18px] items-center rounded-[5px] pr-1.5 text-[10px] leading-[18px] transition-colors duration-200',
        indented ? 'pl-3.5' : 'pl-1.5',
        active
          ? 'border-l-2 border-accent bg-surface-selected font-medium text-foreground'
          : 'text-foreground-secondary',
      )}
    >
      <span className="truncate">{label}</span>
    </span>
  )
}

export function PrdIllustration() {
  const { paused, reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible
  const scene = useArtifactSequence({
    steps: STEPS,
    finalScene: SCENE.focus,
    active,
    paused,
    reducedMotion,
    startDelayMs: 900,
    startIndex: STEPS.length - 1,
  })

  const animate = active && !paused && !reducedMotion
  const documentShown = scene >= SCENE.document
  const scopeShown = scene >= SCENE.scope
  const subsectionShown = scene >= SCENE.subsection
  const activeContentsItem = subsectionShown ? 'recurring' : 'scope'

  return (
    <div ref={ref} data-artifact-paused={!active || paused ? 'true' : undefined}>
      <ArtifactPreviewFrame surface="panel">
        <div className={ARTIFACT_STAGE_HEIGHT}>
          <ArtifactStage
            label={LABEL}
            world={PRD_WORLD}
            camera={cameraAt(CAMERA, scene)}
            fadedOut={scene === SCENE.out}
          >
            <RevealBlock
              visible={documentShown}
              rise={6}
              duration={0.45}
              className="overflow-hidden rounded-[9px] border border-border-subtle bg-background"
              style={{ left: 0, top: 0, width: PRD_WORLD.width, height: PRD_WORLD.height }}
            >
              <div className="flex h-full w-full flex-col">
                <header className="flex h-[26px] shrink-0 items-center justify-between border-b border-border-subtle px-2.5">
                  <span className="text-[11px] font-medium text-foreground">
                    Product requirements
                  </span>
                  <span className="font-mono text-[10px] text-foreground-muted">prd.md</span>
                </header>

                <div className="flex min-h-0 flex-1">
                  <aside className="w-[140px] shrink-0 border-r border-border-subtle p-2">
                    <p className="text-[8.5px] font-medium tracking-[0.08em] text-foreground-muted uppercase">
                      Contents
                    </p>
                    <ul className="mt-1.5 space-y-0.5">
                      {CONTENTS.map((item) => (
                        <li key={item.id}>
                          <ContentsItem
                            label={item.label}
                            indented={item.indented}
                            active={activeContentsItem === item.id}
                          />
                        </li>
                      ))}
                      {subsectionShown ? (
                        <motion.li
                          initial={{ opacity: 0, y: 3 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.3, delay: 0.5, ease: EASE_OUT }}
                        >
                          <ContentsItem
                            label="Recurring expenses"
                            indented
                            active={activeContentsItem === 'recurring'}
                          />
                        </motion.li>
                      ) : null}
                    </ul>
                  </aside>

                  <div className="min-w-0 flex-1 px-3 py-2.5">
                    <p className="text-[12.5px] leading-[16px] font-medium text-foreground">
                      Expense Tracker
                    </p>

                    <div className="mt-2">
                      <h3 className="text-[11.5px] leading-[15px] font-medium text-foreground">
                        2. Product scope
                      </h3>
                      <RevealWords
                        text={SCOPE_REQUIREMENT}
                        visible={scopeShown}
                        caret={scopeShown && !subsectionShown}
                        caretBlink={animate}
                        className="mt-1 text-[10.5px] leading-[15px] text-foreground-secondary"
                      />
                    </div>

                    {subsectionShown ? (
                      <div className="mt-2.5">
                        <motion.h3
                          initial={{ opacity: 0, y: 3 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.32, ease: EASE_OUT }}
                          className="text-[11.5px] leading-[15px] font-medium text-foreground"
                        >
                          2.1 Recurring expenses
                        </motion.h3>
                        <RevealWords
                          text={SUBSECTION_REQUIREMENT}
                          visible={subsectionShown}
                          delay={0.4}
                          caret
                          caretBlink={animate}
                          className="mt-1 text-[10.5px] leading-[15px] text-foreground-secondary"
                        />
                      </div>
                    ) : null}

                    <motion.div
                      layout
                      transition={{ duration: 0.34, ease: EASE_OUT }}
                      className="mt-2.5 space-y-1"
                    >
                      {['3. User flows', '4. Data model'].map((line) => (
                        <p
                          key={line}
                          className="text-[10.5px] leading-[14px] text-foreground-muted"
                        >
                          {line}
                        </p>
                      ))}
                    </motion.div>
                  </div>
                </div>
              </div>
            </RevealBlock>
          </ArtifactStage>
        </div>
      </ArtifactPreviewFrame>
    </div>
  )
}
