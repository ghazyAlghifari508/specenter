import ELK from 'elkjs/lib/elk.bundled.js'
import type { FeatureHierarchyNode } from '../domain/hierarchy-schema'
import { type NodeDimensionsMap, runElkHierarchyLayout } from './elk-layout'

export interface ElkWorkerRequest {
  operationId: number
  hierarchyRevision: string
  nodes: FeatureHierarchyNode[]
  dimensions?: NodeDimensionsMap
}

export interface ElkWorkerResponse {
  operationId: number
  hierarchyRevision: string
  positions?: Record<string, { x: number; y: number }>
  error?: string
}

const elk = new ELK()

self.onmessage = async (event: MessageEvent<ElkWorkerRequest>) => {
  const { operationId, hierarchyRevision, nodes, dimensions } = event.data
  try {
    const positions = await runElkHierarchyLayout(elk, nodes, dimensions)
    const response: ElkWorkerResponse = {
      operationId,
      hierarchyRevision,
      positions,
    }
    self.postMessage(response)
  } catch (err) {
    const response: ElkWorkerResponse = {
      operationId,
      hierarchyRevision,
      error: err instanceof Error ? err.message : 'ELK layout execution failed.',
    }
    self.postMessage(response)
  }
}
