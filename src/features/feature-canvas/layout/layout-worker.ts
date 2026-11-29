import type { FeatureHierarchyNode, NodePosition } from '../domain/hierarchy-schema'
import { type NodeDimensionsMap, runElkHierarchyLayout } from './elk-layout'
import type { ElkWorkerRequest, ElkWorkerResponse } from './elk.worker'

export interface AutoLayoutResult {
  operationId: number
  hierarchyRevision: string
  positions: Record<string, NodePosition>
}

let sharedWorker: Worker | null = null
let activePending: {
  operationId: number
  resolve: (value: AutoLayoutResult) => void
  reject: (reason?: unknown) => void
} | null = null

function canUseWebWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof import.meta !== 'undefined' &&
    !import.meta.env.VITEST
  )
}

function getOrCreateWorker(): Worker {
  if (sharedWorker) {
    return sharedWorker
  }

  const worker = new Worker(new URL('./elk.worker.ts', import.meta.url), {
    type: 'module',
  })

  worker.onmessage = (event: MessageEvent<ElkWorkerResponse>) => {
    const data = event.data
    if (!activePending || activePending.operationId !== data.operationId) {
      return
    }
    const pending = activePending
    activePending = null

    if (data.error || !data.positions) {
      pending.reject(new Error(data.error ?? 'Auto layout did not return positions.'))
      return
    }

    pending.resolve({
      operationId: data.operationId,
      hierarchyRevision: data.hierarchyRevision,
      positions: data.positions,
    })
  }

  worker.onerror = (err) => {
    if (activePending) {
      const pending = activePending
      activePending = null
      pending.reject(new Error(err.message || 'ELK worker crashed.'))
    }
    sharedWorker?.terminate()
    sharedWorker = null
  }

  sharedWorker = worker
  return worker
}

export async function runAutoLayoutInWorker(payload: {
  operationId: number
  hierarchyRevision: string
  nodes: FeatureHierarchyNode[]
  dimensions?: NodeDimensionsMap
}): Promise<AutoLayoutResult> {
  if (!canUseWebWorker()) {
    const elkModule = await import('elkjs/lib/elk.bundled.js')
    const ElkCtor = elkModule.default
    const elk = new ElkCtor()
    const positions = await runElkHierarchyLayout(elk, payload.nodes, payload.dimensions)
    return {
      operationId: payload.operationId,
      hierarchyRevision: payload.hierarchyRevision,
      positions,
    }
  }

  return new Promise<AutoLayoutResult>((resolve, reject) => {
    if (activePending) {
      activePending.reject(new Error('Superseded by newer layout request.'))
      activePending = null
    }

    try {
      const worker = getOrCreateWorker()
      activePending = {
        operationId: payload.operationId,
        resolve,
        reject,
      }
      const message: ElkWorkerRequest = {
        operationId: payload.operationId,
        hierarchyRevision: payload.hierarchyRevision,
        nodes: payload.nodes,
        dimensions: payload.dimensions,
      }
      worker.postMessage(message)
    } catch (err) {
      activePending = null
      reject(err)
    }
  })
}

export function terminateElkLayoutWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate()
    sharedWorker = null
  }
  activePending = null
}
