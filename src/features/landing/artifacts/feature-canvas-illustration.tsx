import {
  FEATURE_CANVAS_WORLD,
  FEATURE_COLUMN_WIDTH,
  FEATURE_HANDLE_Y,
  FEATURE_ROW_Y,
  ROOT_BOX,
  ROOT_HANDLE,
  SUBFEATURE_ROW_HEIGHT,
  SUBFEATURE_Y,
  featureColumnX,
  featureCenterX,
  subfeatureContainerHeight,
  subfeatureRowCenterY,
} from './canvas-layout'
import { SHOWCASE_FEATURES, SHOWCASE_PRODUCT } from './hierarchy'
import {
  ARTIFACT_STAGE_HEIGHT,
  ArtifactPreviewFrame,
  ArtifactStage,
  CanvasCable,
  ClickPulse,
  ContainerChrome,
  FeatureNodeChrome,
  ProductRootNode,
  RevealBlock,
  RevealRow,
  SimCursor,
  SubfeatureRowChrome,
  cameraAt,
  type ArtifactCamera,
} from './primitives'
import { useArtifactPlayback, useArtifactSequence, type SequenceStep } from './sequence'
import { useInView } from '@/features/landing/lib/use-in-view'

const SCENE = {
  blank: 0,
  root: 1,
  features: 2,
  subfeatures: 3,
  focus: 4,
  out: 5,
} as const

const STEPS: readonly SequenceStep[] = [
  { scene: SCENE.blank, hold: 220, barrier: true },
  { scene: SCENE.root, hold: 950 },
  { scene: SCENE.features, hold: 2300 },
  { scene: SCENE.subfeatures, hold: 2600 },
  { scene: SCENE.focus, hold: 2900 },
  { scene: SCENE.out, hold: 360, barrier: true },
]

const CAMERA: readonly ArtifactCamera[] = [
  { scale: 1.12, x: 0, y: -8 },
  { scale: 1.12, x: 0, y: -8 },
  { scale: 1.03, x: 0, y: 0 },
  { scale: 0.98, x: 0, y: 4 },
  { scale: 0.94, x: 0, y: 10 },
  { scale: 0.94, x: 0, y: 10 },
]

const COLUMN_CABLE_DELAY = 0.26
const COLUMN_CABLE_STAGGER = 0.18
const CONTAINER_DELAY = 0.9
const CONTAINER_STAGGER = 0.16

const FOCUS_ROW_INDEX = 1
const FOCUS_POINT = {
  x: featureCenterX(0),
  y: subfeatureRowCenterY(FOCUS_ROW_INDEX),
}

const LABEL =
  'Illustration: an Expense Tracker feature canvas built from the top down. The product root connects to Expenses, Budgets, and Reports, and each feature expands into a grouped container of three subfeatures.'

export function FeatureCanvasIllustration() {
  const { paused, reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible
  const scene = useArtifactSequence({
    steps: STEPS,
    finalScene: SCENE.focus,
    active,
    paused,
    reducedMotion,
    startDelayMs: 0,
    startIndex: STEPS.length - 1,
  })

  const featuresDrawn = scene >= SCENE.features
  const subfeaturesDrawn = scene >= SCENE.subfeatures
  const focused = scene === SCENE.focus
  const cursor = focused
    ? { x: FOCUS_POINT.x + 40, y: FOCUS_POINT.y + 1 }
    : subfeaturesDrawn
      ? { x: featureCenterX(0), y: SUBFEATURE_Y + 26 }
      : featuresDrawn
        ? { x: featureCenterX(2), y: FEATURE_ROW_Y - 2 }
        : { x: ROOT_HANDLE.x, y: ROOT_HANDLE.y - 12 }

  return (
    <div ref={ref} data-artifact-paused={!active || paused ? 'true' : undefined}>
      <ArtifactPreviewFrame surface="canvas">
        <div className={ARTIFACT_STAGE_HEIGHT}>
          <ArtifactStage
            label={LABEL}
            world={FEATURE_CANVAS_WORLD}
            camera={cameraAt(CAMERA, scene)}
            fadedOut={scene === SCENE.out}
          >
            <svg
              width={FEATURE_CANVAS_WORLD.width}
              height={FEATURE_CANVAS_WORLD.height}
              viewBox={`0 0 ${FEATURE_CANVAS_WORLD.width} ${FEATURE_CANVAS_WORLD.height}`}
              fill="none"
              className="absolute inset-0"
            >
              {SHOWCASE_FEATURES.map((feature, index) => (
                <CanvasCable
                  key={`${feature.id}-root-cable`}
                  from={ROOT_HANDLE}
                  to={{ x: featureCenterX(index), y: FEATURE_ROW_Y }}
                  drawn={featuresDrawn}
                  delay={COLUMN_CABLE_DELAY + index * COLUMN_CABLE_STAGGER}
                  duration={1}
                  showBeam={focused && !reducedMotion}
                  beamDelay={index * 0.45}
                />
              ))}
              {SHOWCASE_FEATURES.map((feature, index) => (
                <CanvasCable
                  key={`${feature.id}-subfeature-cable`}
                  from={{ x: featureCenterX(index), y: FEATURE_HANDLE_Y }}
                  to={{ x: featureCenterX(index), y: SUBFEATURE_Y }}
                  drawn={subfeaturesDrawn}
                  delay={index * CONTAINER_STAGGER}
                  duration={0.9}
                  showBeam={focused && !reducedMotion && index === 0}
                  beamDelay={1.1}
                />
              ))}
            </svg>

            <RevealBlock
              visible={scene >= SCENE.root}
              delay={0.1}
              rise={8}
              duration={0.5}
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
            </RevealBlock>

            {SHOWCASE_FEATURES.map((feature, index) => (
              <RevealBlock
                key={feature.id}
                visible={featuresDrawn}
                delay={COLUMN_CABLE_DELAY + index * COLUMN_CABLE_STAGGER + 0.8}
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
              </RevealBlock>
            ))}

            {SHOWCASE_FEATURES.map((feature, index) => {
              const containerDelay = index * CONTAINER_STAGGER + CONTAINER_DELAY
              return (
                <RevealBlock
                  key={`${feature.id}-container`}
                  visible={subfeaturesDrawn}
                  delay={containerDelay}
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
                  >
                    {feature.subfeatures.map((subfeature, rowIndex) => (
                      <RevealRow
                        key={subfeature.id}
                        visible={subfeaturesDrawn}
                        delay={containerDelay + 0.16 + rowIndex * 0.08}
                        className="shrink-0"
                        style={{ height: SUBFEATURE_ROW_HEIGHT }}
                      >
                        <SubfeatureRowChrome
                          label={subfeature.label}
                          selected={focused && index === 0 && rowIndex === FOCUS_ROW_INDEX}
                        />
                      </RevealRow>
                    ))}
                  </ContainerChrome>
                </RevealBlock>
              )
            })}

            <SimCursor
              visible={scene >= SCENE.root && scene !== SCENE.out}
              x={cursor.x}
              y={cursor.y}
            />
            <ClickPulse x={FOCUS_POINT.x - 4} y={FOCUS_POINT.y} active={focused} delay={0.7} />
          </ArtifactStage>
        </div>
      </ArtifactPreviewFrame>
    </div>
  )
}
