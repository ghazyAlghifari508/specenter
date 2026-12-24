import {
  NODE_DIMENSIONS_BY_KIND,
  measureCapabilityNodeDimensions,
  type FeatureNodeKind,
  type NodePosition,
} from './hierarchy-schema'

export interface FeatureSkeletonNode {
  id: string
  kind: FeatureNodeKind
  position: NodePosition
  width: number
  height: number
}

export interface FeatureSkeletonEdge {
  id: string
  source: string
  target: string
}

export interface FeatureSkeletonSpec {
  nodes: FeatureSkeletonNode[]
  edges: FeatureSkeletonEdge[]
}

const FEATURE_HEIGHT = measureCapabilityNodeDimensions(2).height

/**
 * Presentation-only placeholder composition matching the canonical Features
 * Map geometry (same node dimensions, spacing scale, and Bézier connectors).
 * It is never persisted, counted, selected, or sent to the provider.
 */
export function buildFeatureMapSkeletonSpec(): FeatureSkeletonSpec {
  const root = { ...NODE_DIMENSIONS_BY_KIND.project }
  const module = { ...NODE_DIMENSIONS_BY_KIND.module }
  const feature = { width: NODE_DIMENSIONS_BY_KIND.feature.width, height: FEATURE_HEIGHT }
  const subfeature = { ...NODE_DIMENSIONS_BY_KIND.subfeature }

  const nodes: FeatureSkeletonNode[] = [
    { id: 'skeleton-root', kind: 'project', position: { x: 0, y: 270 }, ...root },
    { id: 'skeleton-module-1', kind: 'module', position: { x: 320, y: 70 }, ...module },
    { id: 'skeleton-module-2', kind: 'module', position: { x: 320, y: 470 }, ...module },
    { id: 'skeleton-feature-1', kind: 'feature', position: { x: 640, y: 10 }, ...feature },
    { id: 'skeleton-feature-2', kind: 'feature', position: { x: 640, y: 150 }, ...feature },
    { id: 'skeleton-feature-3', kind: 'feature', position: { x: 640, y: 410 }, ...feature },
    { id: 'skeleton-feature-4', kind: 'feature', position: { x: 640, y: 550 }, ...feature },
    { id: 'skeleton-sub-1', kind: 'subfeature', position: { x: 990, y: 36 }, ...subfeature },
    { id: 'skeleton-sub-2', kind: 'subfeature', position: { x: 990, y: 76 }, ...subfeature },
    { id: 'skeleton-sub-3', kind: 'subfeature', position: { x: 990, y: 436 }, ...subfeature },
    { id: 'skeleton-sub-4', kind: 'subfeature', position: { x: 990, y: 476 }, ...subfeature },
  ]

  const edges: FeatureSkeletonEdge[] = [
    { id: 'skeleton-e-root-1', source: 'skeleton-root', target: 'skeleton-module-1' },
    { id: 'skeleton-e-root-2', source: 'skeleton-root', target: 'skeleton-module-2' },
    { id: 'skeleton-e-mod1-f1', source: 'skeleton-module-1', target: 'skeleton-feature-1' },
    { id: 'skeleton-e-mod1-f2', source: 'skeleton-module-1', target: 'skeleton-feature-2' },
    { id: 'skeleton-e-mod2-f3', source: 'skeleton-module-2', target: 'skeleton-feature-3' },
    { id: 'skeleton-e-mod2-f4', source: 'skeleton-module-2', target: 'skeleton-feature-4' },
    { id: 'skeleton-e-f1-s1', source: 'skeleton-feature-1', target: 'skeleton-sub-1' },
    { id: 'skeleton-e-f1-s2', source: 'skeleton-feature-1', target: 'skeleton-sub-2' },
    { id: 'skeleton-e-f3-s3', source: 'skeleton-feature-3', target: 'skeleton-sub-3' },
    { id: 'skeleton-e-f3-s4', source: 'skeleton-feature-3', target: 'skeleton-sub-4' },
  ]

  return { nodes, edges }
}
