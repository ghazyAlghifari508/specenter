import { AnimatePresence, motion } from 'motion/react'
import { cn } from '@/lib/cn'
import {
  FEATURE_COLUMN_WIDTH,
  FEATURE_ROW_Y,
  ROOT_BOX,
  SUBFEATURE_ROW_HEIGHT,
  SUBFEATURE_Y,
  TASK_CANVAS_WORLD,
  TASK_ROW_HEIGHT,
  TASK_ROW_Y,
  featureCenterX,
  featureColumnX,
  subfeatureContainerBottom,
  subfeatureContainerHeight,
  taskContainerHeight,
  taskRowCenterY,
} from './canvas-layout'
import {
  SHOWCASE_FEATURES,
  SHOWCASE_FOCUSED_TASK,
  SHOWCASE_PRODUCT,
  subfeatureForTask,
  tasksForFeature,
} from './hierarchy'
import {
  ARTIFACT_STAGE_HEIGHT,
  ArtifactPreviewFrame,
  ArtifactStage,
  CanvasCable,
  ClickPulse,
  ContainerChrome,
  EASE_OUT,
  FeatureNodeChrome,
  ProductRootNode,
  RevealBlock,
  RevealRow,
  SimCursor,
  SubfeatureRowChrome,
  TaskRowChrome,
  cameraAt,
  type ArtifactCamera,
} from './primitives'
import { useArtifactPlayback, useArtifactSequence, type SequenceStep } from './sequence'
import { useInView } from '@/features/landing/lib/use-in-view'

const SCENE = {
  hierarchy: 0,
  reveal: 1,
  extend: 2,
  populate: 3,
  inspect: 4,
  complete: 5,
  out: 6,
} as const

const STEPS: readonly SequenceStep[] = [
  { scene: SCENE.hierarchy, hold: 1800 },
  { scene: SCENE.reveal, hold: 1500 },
  { scene: SCENE.extend, hold: 2100 },
  { scene: SCENE.populate, hold: 2500 },
  { scene: SCENE.inspect, hold: 2200 },
  { scene: SCENE.complete, hold: 2400 },
  { scene: SCENE.out, hold: 360, barrier: true },
]

const CAMERA: readonly ArtifactCamera[] = [
  { scale: 1.16, x: 0, y: 0 },
  { scale: 1.02, x: 0, y: -2 },
  { scale: 1, x: 0, y: 0 },
  { scale: 1, x: 0, y: 0 },
  { scale: 1, x: 0, y: 2 },
  { scale: 0.98, x: 0, y: 4 },
  { scale: 0.98, x: 0, y: 4 },
]

const CABLE_DELAY = 0.2
const CABLE_STAGGER = 0.14
const TASKS_FOCUSED_ROW = 2
const FOCUSED_POINT = { x: featureCenterX(0), y: taskRowCenterY(TASKS_FOCUSED_ROW) }

const LABEL =
  'Illustration: the Expense Tracker feature canvas extends downward into implementation task containers. Each subfeature group connects to its own task list, and selecting Build expense form shows that it belongs to Expenses and Create expense.'

export function TaskCanvasIllustration() {
  const { paused, reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible
  const scene = useArtifactSequence({
    steps: STEPS,
    finalScene: SCENE.complete,
    active,
    paused,
    reducedMotion,
    startDelayMs: 2700,
    startIndex: STEPS.length - 1,
  })

  const extended = scene >= SCENE.extend
  const populated = scene >= SCENE.populate
  const inspecting = scene === SCENE.inspect
  const showBeams = (scene === SCENE.extend || scene === SCENE.populate) && !reducedMotion
  const cursor = inspecting
    ? { x: FOCUSED_POINT.x + 40, y: FOCUSED_POINT.y + 9 }
    : { x: featureCenterX(0), y: subfeatureContainerBottom(3) + 6 }

  return (
    <div ref={ref} data-artifact-paused={!active || paused ? 'true' : undefined}>
      <ArtifactPreviewFrame surface="canvas">
        <div className={cn('relative', ARTIFACT_STAGE_HEIGHT)}>
          <ArtifactStage
            label={LABEL}
            world={TASK_CANVAS_WORLD}
            camera={cameraAt(CAMERA, scene)}
            fadedOut={scene === SCENE.out}
          >
            <svg
              width={TASK_CANVAS_WORLD.width}
              height={TASK_CANVAS_WORLD.height}
              viewBox={`0 0 ${TASK_CANVAS_WORLD.width} ${TASK_CANVAS_WORLD.height}`}
              fill="none"
              className="absolute inset-0"
            >
              {SHOWCASE_FEATURES.map((feature, index) => (
                <CanvasCable
                  key={`${feature.id}-task-cable`}
                  from={{ x: featureCenterX(index), y: subfeatureContainerBottom(3) }}
                  to={{ x: featureCenterX(index), y: TASK_ROW_Y }}
                  drawn={extended}
                  delay={CABLE_DELAY + index * CABLE_STAGGER}
                  duration={0.7}
                  showBeam={showBeams}
                  beamDelay={index * 0.32}
                />
              ))}
            </svg>

            <div
              className="absolute"
              style={{
                left: ROOT_BOX.x,
                top: ROOT_BOX.y,
                width: ROOT_BOX.width,
                height: ROOT_BOX.height,
              }}
            >
              <ProductRootNode
                title={SHOWCASE_PRODUCT.name}
                meta={SHOWCASE_PRODUCT.meta}
                icon={SHOWCASE_PRODUCT.icon}
              />
            </div>

            {SHOWCASE_FEATURES.map((feature, index) => (
              <div
                key={feature.id}
                className="absolute"
                style={{
                  left: featureColumnX(index),
                  top: FEATURE_ROW_Y,
                  width: FEATURE_COLUMN_WIDTH,
                  height: 44,
                }}
              >
                <FeatureNodeChrome
                  label={feature.label}
                  icon={feature.icon}
                  meta={`${feature.subfeatures.length} subfeatures`}
                />
              </div>
            ))}

            {SHOWCASE_FEATURES.map((feature, index) => (
              <div
                key={`${feature.id}-subfeatures`}
                className="absolute"
                style={{
                  left: featureColumnX(index),
                  top: SUBFEATURE_Y,
                  width: FEATURE_COLUMN_WIDTH,
                  height: subfeatureContainerHeight(feature.subfeatures.length),
                }}
              >
                <ContainerChrome
                  title="Subfeatures"
                  count={feature.subfeatures.length}
                  tone="subfeature"
                  showBottomHandle
                >
                  {feature.subfeatures.map((subfeature) => (
                    <div
                      key={subfeature.id}
                      className="shrink-0"
                      style={{ height: SUBFEATURE_ROW_HEIGHT }}
                    >
                      <SubfeatureRowChrome label={subfeature.label} />
                    </div>
                  ))}
                </ContainerChrome>
              </div>
            ))}

            {SHOWCASE_FEATURES.map((feature, index) => {
              const tasks = tasksForFeature(feature.id)
              return (
                <RevealBlock
                  key={`${feature.id}-tasks`}
                  visible={extended}
                  delay={CABLE_DELAY + index * CABLE_STAGGER + 0.45}
                  rise={5}
                  style={{
                    left: featureColumnX(index),
                    top: TASK_ROW_Y,
                    width: FEATURE_COLUMN_WIDTH,
                    height: taskContainerHeight(tasks.length),
                  }}
                >
                  <ContainerChrome title="Tasks" count={tasks.length} tone="task">
                    {tasks.map((task, rowIndex) => {
                      const subfeature = subfeatureForTask(feature, task)
                      return (
                        <RevealRow
                          key={task.id}
                          visible={populated}
                          delay={0.95 + index * 0.12 + rowIndex * 0.07}
                          className="shrink-0"
                          style={{ height: TASK_ROW_HEIGHT }}
                        >
                          <TaskRowChrome
                            code={subfeature?.code ?? ''}
                            label={task.label}
                            selected={inspecting && index === 0 && rowIndex === TASKS_FOCUSED_ROW}
                          />
                        </RevealRow>
                      )
                    })}
                  </ContainerChrome>
                </RevealBlock>
              )
            })}

            <SimCursor
              visible={scene >= SCENE.extend && scene < SCENE.complete}
              x={cursor.x}
              y={cursor.y}
            />
            <ClickPulse
              x={FOCUSED_POINT.x - 2}
              y={FOCUSED_POINT.y}
              active={inspecting}
              delay={0.6}
            />
          </ArtifactStage>

          <AnimatePresence initial={false}>
            {inspecting ? (
              <motion.aside
                key="task-detail"
                aria-hidden="true"
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.28, ease: EASE_OUT }}
                className="absolute right-2 bottom-2 w-[218px] rounded-[8px] border border-border-strong bg-surface-elevated p-2.5 shadow-[var(--shadow-composer)]"
              >
                <p className="font-mono text-[8px] tracking-[0.08em] text-foreground-muted uppercase">
                  Task
                </p>
                <p className="mt-0.5 text-[11px] leading-[14px] font-medium text-foreground">
                  {SHOWCASE_FOCUSED_TASK.title}
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-x-2 border-t border-border-subtle pt-1.5">
                  <div>
                    <p className="text-[8px] text-foreground-muted">Feature</p>
                    <p className="text-[9px] leading-[12px] text-foreground">
                      {SHOWCASE_FOCUSED_TASK.feature}
                    </p>
                  </div>
                  <div>
                    <p className="text-[8px] text-foreground-muted">Subfeature</p>
                    <p className="text-[9px] leading-[12px] text-foreground">
                      {SHOWCASE_FOCUSED_TASK.subfeature}
                    </p>
                  </div>
                </div>
                <div className="mt-1.5 border-t border-border-subtle pt-1.5">
                  <p className="text-[8px] text-foreground-muted">Objective</p>
                  <p className="mt-0.5 text-[9px] leading-[12.5px] text-foreground-secondary">
                    {SHOWCASE_FOCUSED_TASK.objective}
                  </p>
                </div>
              </motion.aside>
            ) : null}
          </AnimatePresence>
        </div>
      </ArtifactPreviewFrame>
    </div>
  )
}
