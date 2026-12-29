import type { Edge, Node } from '@xyflow/react'

function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  // Callbacks are stable, so a different one is a real change.
  if (typeof left !== 'object' || typeof right !== 'object') return false
  return JSON.stringify(left) === JSON.stringify(right)
}

function sameEntry(left: Node | Edge, right: Node | Edge): boolean {
  const { data: leftData = {}, ...leftRest } = left
  const { data: rightData = {}, ...rightRest } = right
  const keys = new Set([...Object.keys(leftData), ...Object.keys(rightData)])
  return (
    sameValue(leftRest, rightRest) &&
    [...keys].every((key) => sameValue(leftData[key], rightData[key]))
  )
}

/**
 * Keeps the previous object of every node or edge that did not change. React
 * Flow and the memoized node components skip an entry whose object is the same,
 * so an update touches only the branch it belongs to.
 */
export function createFlowReconciler<T extends Node | Edge>(): (next: T[]) => T[] {
  let previous: T[] = []
  return (next) => {
    const byId = new Map(previous.map((entry) => [entry.id, entry]))
    const reconciled = next.map((entry) => {
      const known = byId.get(entry.id)
      return known && sameEntry(known, entry) ? known : entry
    })
    if (
      reconciled.length !== previous.length ||
      reconciled.some((entry, index) => entry !== previous[index])
    ) {
      previous = reconciled
    }
    return previous
  }
}
