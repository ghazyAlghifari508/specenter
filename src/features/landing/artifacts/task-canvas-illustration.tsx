import { cn } from '@/lib/cn'
import {
  FEATURE_COLUMN_WIDTH,
  FEATURE_HANDLE_Y,
  FEATURE_ROW_Y,
  ROOT_BOX,
  ROOT_HANDLE,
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
} from './canvas-layout'
import {
  SHOWCASE_FEATURES,
  SHOWCASE_PRODUCT,
  subfeatureForTask,
  tasksForFeature,
} from './hierarchy'
import {
  ARTIFACT_STAGE_HEIGHT,
  ArtifactPreviewFrame,
  ArtifactStage,
  CanvasCable,
  ContainerChrome,
  FeatureNodeChrome,
  ProductRootNode,
  RevealBlock,
  RevealRow,
  SubfeatureRowChrome,
  TaskRowChrome,
} from './primitives'
import { useArtifactPlayback, useArtifactSequence, type SequenceStep } from './sequence'
import { useInView } from '@/features/landing/lib/use-in-view'

const SCENE = {
  hierarchy: 0,
  extend: 1,
  populate: 2,
  complete: 3,
  reset: 4,
} as const

const CABLE_DELAY = 0.25
const CABLE_STAGGER = 0.16
const ROOT_BEAM_DELAYS = [0, 0.62, 1.24] as const
const FEATURE_BEAM_DELAYS = [0.31, 0.93, 1.55] as const
const TASK_BEAM_DELAYS = [0.15, 0.55, 0.95] as const
/** Long enough to read the completed board before only the task level resets. */
const TASK_LEVEL_HOLD_MS = 10000

const STEPS: readonly SequenceStep[] = [
  { scene: SCENE.hierarchy, hold: 2600 },
  { scene: SCENE.extend, hold: 1500 },
  { scene: SCENE.populate, hold: 2000 },
  { scene: SCENE.complete, hold: TASK_LEVEL_HOLD_MS },
  { scene: SCENE.reset, hold: 420 },
]

const LABEL =
  'Illustration: the Expense Tracker feature canvas. The product root connects to Expenses, Budgets, and Reports; each feature connects to its subfeatures; and each subfeature group builds its own implementation task list.'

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
    startDelayMs: 2100,
  })

  const extended = scene >= SCENE.extend && scene !== SCENE.reset
  const populated = scene >= SCENE.populate && scene !== SCENE.reset
  const showBeams = !reducedMotion

  return (
    <div ref={ref} data-artifact-paused={!active || paused ? 'true' : undefined}>
      <ArtifactPreviewFrame surface="canvas">
        <div className={cn('relative', ARTIFACT_STAGE_HEIGHT)}>
          <ArtifactStage label={LABEL} world={TASK_CANVAS_WORLD}>
            <svg
              width={TASK_CANVAS_WORLD.width}
              height={TASK_CANVAS_WORLD.height}
              viewBox={`0 0 ${TASK_CANVAS_WORLD.width} ${TASK_CANVAS_WORLD.height}`}
              fill="none"
              data-artifact-cables=""
              className="absolute inset-0"
            >
              {SHOWCASE_FEATURES.map((feature, index) => (
                <CanvasCable
                  key={`${feature.id}-root-cable`}
                  from={ROOT_HANDLE}
                  to={{ x: featureCenterX(index), y: FEATURE_ROW_Y }}
                  drawn
                  showBeam={showBeams}
                  beamDelay={ROOT_BEAM_DELAYS[index] ?? 0}
                />
              ))}
              {SHOWCASE_FEATURES.map((feature, index) => (
                <CanvasCable
                  key={`${feature.id}-subfeature-cable`}
                  from={{ x: featureCenterX(index), y: FEATURE_HANDLE_Y }}
                  to={{ x: featureCenterX(index), y: SUBFEATURE_Y }}
                  drawn
                  showBeam={showBeams}
                  beamDelay={FEATURE_BEAM_DELAYS[index] ?? 0}
                />
              ))}
              {SHOWCASE_FEATURES.map((feature, index) => (
                <CanvasCable
                  key={`${feature.id}-task-cable`}
                  from={{ x: featureCenterX(index), y: subfeatureContainerBottom(3) }}
                  to={{ x: featureCenterX(index), y: TASK_ROW_Y }}
                  drawn={extended}
                  delay={CABLE_DELAY + index * CABLE_STAGGER}
                  duration={0.7}
                  showBeam={showBeams && populated}
                  beamDelay={TASK_BEAM_DELAYS[index] ?? 0}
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
                          delay={0.2 + index * 0.1 + rowIndex * 0.06}
                          className="shrink-0"
                          style={{ height: TASK_ROW_HEIGHT }}
                        >
                          <TaskRowChrome code={subfeature?.code ?? ''} label={task.label} />
                        </RevealRow>
                      )
                    })}
                  </ContainerChrome>
                </RevealBlock>
              )
            })}
          </ArtifactStage>
        </div>
      </ArtifactPreviewFrame>
    </div>
  )
}
