import { useState } from 'react'

/**
 * Current-page selection policy: selection always refers to visible entity IDs.
 * When the visible page or filter changes, the exposed selection is reconciled
 * to the current page; selecting all affects the current page only.
 */
export function toggleSelectedId(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  return next
}

export function addVisibleSelection(
  selected: ReadonlySet<string>,
  visibleIds: readonly string[],
): Set<string> {
  const next = new Set(selected)
  for (const id of visibleIds) {
    next.add(id)
  }
  return next
}

export function removeVisibleSelection(
  selected: ReadonlySet<string>,
  visibleIds: readonly string[],
): Set<string> {
  const next = new Set(selected)
  for (const id of visibleIds) {
    next.delete(id)
  }
  return next
}

export function reconcileSelection(
  selected: ReadonlySet<string>,
  visibleIds: readonly string[],
): Set<string> {
  const visible = new Set(visibleIds)
  const next = new Set<string>()
  for (const id of selected) {
    if (visible.has(id)) {
      next.add(id)
    }
  }
  return next
}

export function areAllVisibleSelected(
  selected: ReadonlySet<string>,
  visibleIds: readonly string[],
): boolean {
  return visibleIds.length > 0 && visibleIds.every((id) => selected.has(id))
}

export function isVisibleSelectionIndeterminate(
  selected: ReadonlySet<string>,
  visibleIds: readonly string[],
): boolean {
  const count = visibleIds.filter((id) => selected.has(id)).length
  return count > 0 && count < visibleIds.length
}

export function useCurrentPageSelection(visibleIds: readonly string[]) {
  const [rawSelectedIds, setRawSelectedIds] = useState<ReadonlySet<string>>(() => new Set())
  const selectedIds = reconcileSelection(rawSelectedIds, visibleIds)
  const allVisibleSelected = areAllVisibleSelected(selectedIds, visibleIds)
  const someVisibleSelected = isVisibleSelectionIndeterminate(selectedIds, visibleIds)

  function toggleRow(id: string) {
    setRawSelectedIds((current) => toggleSelectedId(reconcileSelection(current, visibleIds), id))
  }

  function toggleAll() {
    setRawSelectedIds((current) => {
      const reconciled = reconcileSelection(current, visibleIds)
      return areAllVisibleSelected(reconciled, visibleIds)
        ? removeVisibleSelection(reconciled, visibleIds)
        : addVisibleSelection(reconciled, visibleIds)
    })
  }

  function clear() {
    setRawSelectedIds(new Set())
  }

  return {
    selectedIds,
    toggleRow,
    toggleAll,
    clear,
    allVisibleSelected,
    someVisibleSelected,
  }
}
