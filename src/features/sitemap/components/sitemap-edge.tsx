import { BaseEdge, type Edge, type EdgeProps, getSmoothStepPath, Position } from '@xyflow/react'

export type SitemapFlowEdge = Edge<Record<string, never>, 'sitemapOrthogonal'>

/**
 * Thin orthogonal connector: exits parent bottom centre, enters child top
 * centre, with clean right-angle corners and no arrows or animation.
 */
export function SitemapOrthogonalEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  selected,
}: EdgeProps<SitemapFlowEdge>) {
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition: Position.Bottom,
    targetX,
    targetY,
    targetPosition: Position.Top,
    borderRadius: 0,
    offset: 16,
  })
  return (
    <BaseEdge
      id={id}
      path={path}
      style={{
        stroke: selected ? 'var(--accent)' : 'var(--canvas-edge)',
        strokeWidth: 1,
      }}
      interactionWidth={12}
    />
  )
}
