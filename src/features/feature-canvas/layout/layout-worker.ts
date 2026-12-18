import type { FeatureHierarchyNode, NodePosition } from '../domain/hierarchy-schema'
import { type NodeDimensionsMap, runElkHierarchyLayout } from './elk-layout'
import type { ElkWorkerRequest, ElkWorkerResponse } from './elk.worker'

export interface AutoLayoutResult {
  operationId: number
  hierarchyRevision: string
  positions: Record<string, NodePosition>
}

interface PendingLayoutRequest {
  resolve: (value: AutoLayoutResult) => void
  reject: (reason?: unknown) => void
}

let sharedWorker: Worker | null = null
const pendingRequests = new Map<number, PendingLayoutRequest>()

function canUseWebWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof import.meta !== 'undefined' &&
    !import.meta.env.VITEST
  )
}

function rejectAllPending(reason: Error): void {
  const requests = Array.from(pendingRequests.values())
  pendingRequests.clear()
  for (const request of requests) {
    request.reject(reason)
  }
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
    const pending = pendingRequests.get(data.operationId)
    if (!pending) {
      return
    }
    pendingRequests.delete(data.operationId)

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
    rejectAllPending(new Error(err.message || 'ELK worker crashed.'))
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
    // Keep bundled ELK out of the main client graph; this path only runs when
    // the platform cannot host the layout worker (tests, worker-less shells).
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
    pendingRequests.set(payload.operationId, { resolve, reject })
    try {
      const worker = getOrCreateWorker()
      const message: ElkWorkerRequest = {
        operationId: payload.operationId,
        hierarchyRevision: payload.hierarchyRevision,
        nodes: payload.nodes,
        dimensions: payload.dimensions,
      }
      worker.postMessage(message)
    } catch (err) {
      pendingRequests.delete(payload.operationId)
      reject(err)
    }
  })
}

export function terminateElkLayoutWorker(): void {
  rejectAllPending(new Error('Auto layout worker was terminated.'))
  if (sharedWorker) {
    sharedWorker.terminate()
    sharedWorker = null
  }
}
