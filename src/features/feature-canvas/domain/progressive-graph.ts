/**
 * Shared progressive graph generation primitives.
 *
 * Designed for Scope Canvas now and direct reuse by the future Progressive
 * Build Canvas (Phase 06):
 * - operation-scoped lifecycle phases separate from canonical graph data
 * - idempotent entity reconciliation with out-of-order parent buffering
 * - strict cycle/parent validation (never attaches orphans to root)
 * - monotonic stale-event guard across operation attempts and poll responses
 */

export type ProgressiveOperationPhase =
  | 'idle'
  | 'preparing'
  | 'generating'
  | 'validating'
  | 'persisting'
  | 'completed'
  | 'failed'
  | 'cancelled'

export type ProgressiveEntityStatus = 'pending' | 'available' | 'failed'

export interface ParentLinkedEntity {
  id: string
  parentId: string | null
}

export interface ReconcileProgressiveEntitiesOptions<T extends ParentLinkedEntity> {
  /** Entities already accepted into the canonical/provisional graph. */
  existing: readonly T[]
  /** Buffered entities waiting for an ancestor from an earlier batch. */
  pending?: readonly T[]
  /** Newly received complete, schema-valid candidate entities. */
  incoming: readonly T[]
  /** Validates parent-child semantics (for example kind compatibility). */
  isValidParent: (child: T, parent: T | null) => boolean
  /** Structural equality check used to preserve unchanged object references. */
  isEqual?: (previous: T, next: T) => boolean
}

export interface ReconcileProgressiveEntitiesResult<T extends ParentLinkedEntity> {
  /** Validated, parent-linked, cycle-free entities in stable insertion order. */
  accepted: T[]
  acceptedById: Map<string, T>
  /** Buffered entities awaiting a parent that has not arrived yet. */
  unresolved: T[]
  /** Buffered entities grouped by the missing parentId they wait on. */
  pendingByParent: Map<string, T[]>
  /** Count of rejected duplicates, self-parents, cycles, or invalid parent links. */
  rejectedCount: number
  /** True if accepted membership or content changed relative to `existing`. */
  changed: boolean
}

function defaultIsEqual<T extends ParentLinkedEntity>(a: T, b: T): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function createsCycle<T extends ParentLinkedEntity>(
  candidate: T,
  acceptedById: ReadonlyMap<string, T>,
): boolean {
  if (candidate.parentId === null) return false
  if (candidate.parentId === candidate.id) return true
  const seen = new Set<string>([candidate.id])
  let cursorId: string | null = candidate.parentId
  while (cursorId !== null) {
    if (seen.has(cursorId)) return true
    seen.add(cursorId)
    const parent = acceptedById.get(cursorId)
    if (!parent) return false
    cursorId = parent.parentId
  }
  return false
}

function groupPendingByParent<T extends ParentLinkedEntity>(
  unresolved: readonly T[],
): Map<string, T[]> {
  const byParent = new Map<string, T[]>()
  for (const entity of unresolved) {
    if (entity.parentId === null) continue
    const list = byParent.get(entity.parentId) ?? []
    list.push(entity)
    byParent.set(entity.parentId, list)
  }
  return byParent
}

/**
 * Reconciles incremental graph entities idempotently without mutating inputs.
 *
 * Out-of-order children (whose parent has not arrived yet) stay buffered in
 * `unresolved`/`pendingByParent` and attach automatically via fixed-point
 * passes as soon as their parent is accepted. Invalid parent relationships,
 * self-parents, and cycles are rejected rather than fabricated or attached to
 * the root.
 */
export function reconcileProgressiveEntities<T extends ParentLinkedEntity>(
  options: ReconcileProgressiveEntitiesOptions<T>,
): ReconcileProgressiveEntitiesResult<T> {
  const isEqual = options.isEqual ?? defaultIsEqual
  const accepted: T[] = []
  const acceptedById = new Map<string, T>()
  const existingIds = new Set<string>()
  let rejectedCount = 0
  let changed = false

  for (const entity of options.existing) {
    if (acceptedById.has(entity.id)) {
      rejectedCount += 1
      continue
    }
    accepted.push(entity)
    acceptedById.set(entity.id, entity)
    existingIds.add(entity.id)
  }

  const queue: T[] = [...(options.pending ?? []), ...options.incoming]
  const seenIncomingIds = new Set<string>()
  const waiting: T[] = []
  const waitingIds = new Set<string>()

  for (const candidate of queue) {
    if (candidate.parentId === candidate.id) {
      rejectedCount += 1
      continue
    }

    const existing = acceptedById.get(candidate.id)
    if (existing) {
      if (isEqual(existing, candidate)) {
        continue
      }
      const parent =
        candidate.parentId === null ? null : (acceptedById.get(candidate.parentId) ?? null)
      if (candidate.parentId !== null && !parent) {
        rejectedCount += 1
        continue
      }
      if (!options.isValidParent(candidate, parent) || createsCycle(candidate, acceptedById)) {
        rejectedCount += 1
        continue
      }
      const index = accepted.findIndex((item) => item.id === candidate.id)
      if (index >= 0) {
        accepted[index] = candidate
        acceptedById.set(candidate.id, candidate)
        changed = true
      }
      continue
    }

    if (seenIncomingIds.has(candidate.id) || waitingIds.has(candidate.id)) {
      rejectedCount += 1
      continue
    }
    seenIncomingIds.add(candidate.id)
    waiting.push(candidate)
    waitingIds.add(candidate.id)
  }

  // Fixed-point resolution: keep scanning buffered items while at least one
  // parent becomes available in the current pass.
  let remaining = waiting
  for (;;) {
    const nextRemaining: T[] = []
    let progressed = false

    for (const candidate of remaining) {
      if (candidate.parentId === null) {
        if (!options.isValidParent(candidate, null)) {
          rejectedCount += 1
          continue
        }
        accepted.push(candidate)
        acceptedById.set(candidate.id, candidate)
        progressed = true
        changed = true
        continue
      }

      const parent = acceptedById.get(candidate.parentId)
      if (!parent) {
        nextRemaining.push(candidate)
        continue
      }

      if (!options.isValidParent(candidate, parent) || createsCycle(candidate, acceptedById)) {
        rejectedCount += 1
        continue
      }

      accepted.push(candidate)
      acceptedById.set(candidate.id, candidate)
      progressed = true
      changed = true
    }

    remaining = nextRemaining
    if (!progressed || remaining.length === 0) {
      break
    }
  }

  // Guard against any existing entry disappearing (never happens here, kept explicit).
  if (!changed && accepted.length !== existingIds.size) {
    changed = true
  }

  return {
    accepted,
    acceptedById,
    unresolved: remaining,
    pendingByParent: groupPendingByParent(remaining),
    rejectedCount,
    changed,
  }
}

export interface OperationEventGuard {
  /** Activates a new operation identity and resets the sequence watermark. */
  activate(operationId: string): void
  /** Clears the active operation identity (for example on unmount/reset). */
  reset(): void
  /** Returns the currently active operation id, or null when idle. */
  getActiveOperationId(): string | null
  /**
   * Returns true and advances the watermark when the event belongs to the
   * active operation and carries a sequence strictly newer than the last
   * accepted event.
   */
  accept(operationId: string, sequence: number): boolean
  /** Returns true when `operationId` matches the active operation. */
  isCurrent(operationId: string): boolean
}

/**
 * Protects active client graph state against late/stale events from previous
 * generation attempts or out-of-order responses.
 */
export function createOperationEventGuard(): OperationEventGuard {
  let activeOperationId: string | null = null
  let lastSequence = -1

  return {
    activate(operationId: string) {
      if (activeOperationId === operationId) return
      activeOperationId = operationId
      lastSequence = -1
    },
    reset() {
      activeOperationId = null
      lastSequence = -1
    },
    getActiveOperationId() {
      return activeOperationId
    },
    accept(operationId: string, sequence: number) {
      if (activeOperationId !== operationId) return false
      if (!Number.isFinite(sequence) || sequence <= lastSequence) return false
      lastSequence = sequence
      return true
    },
    isCurrent(operationId: string) {
      return activeOperationId !== null && activeOperationId === operationId
    },
  }
}
