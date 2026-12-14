import { useViewport } from '@xyflow/react'
import { AdaptiveGridBackground } from './adaptive-grid-background'

/**
 * Live React Flow wrapper for the shared grid renderer. `useViewport`
 * subscribes only this component to the transform, so the canvas nodes and
 * edges are not re-rendered while the user pans or zooms.
 */
export function ReactFlowAdaptiveGridBackground() {
  const { x, y, zoom } = useViewport()

  return <AdaptiveGridBackground viewport={{ x, y, zoom }} />
}
