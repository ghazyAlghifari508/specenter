import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Select } from '@/components/ui/select'
import type { WireframePage } from '../domain/wireframe-schema'

export interface WireframePageSettingsDialogProps {
  page: WireframePage
  pages: readonly WireframePage[]
  onClose: () => void
  onReparent: (pageId: string, targetParentId: string | null) => string | undefined
  onReorder: (pageId: string, direction: 'up' | 'down') => void
  onDelete: (pageId: string) => string | undefined
}

function descendantsOf(pages: readonly WireframePage[], pageId: string): Set<string> {
  const removed = new Set([pageId])
  let changed = true
  while (changed) {
    changed = false
    for (const page of pages) {
      if (page.parentPageId && removed.has(page.parentPageId) && !removed.has(page.pageId)) {
        removed.add(page.pageId)
        changed = true
      }
    }
  }
  return removed
}

export function WireframePageSettingsDialog({
  page,
  pages,
  onClose,
  onReparent,
  onReorder,
  onDelete,
}: WireframePageSettingsDialogProps) {
  const descendants = descendantsOf(pages, page.pageId)
  const parentOptions = [
    ...(page.parentPageId !== null ? [{ value: '', label: 'Top level' }] : []),
    ...pages
      .filter(
        (candidate) =>
          candidate.pageId !== page.pageId &&
          !descendants.has(candidate.pageId) &&
          candidate.parentPageId !== null,
      )
      .map((candidate) => ({
        value: candidate.pageId,
        label:
          candidate.pageId === page.parentPageId
            ? `${candidate.name ?? candidate.pageId} (current)`
            : (candidate.name ?? candidate.pageId),
      })),
  ]
  const [targetParentId, setTargetParentId] = useState(page.parentPageId ?? '')
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const siblings = pages
    .filter((candidate) => (candidate.parentPageId ?? null) === (page.parentPageId ?? null))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.pageId.localeCompare(b.pageId))
  const siblingIndex = siblings.findIndex((sibling) => sibling.pageId === page.pageId)
  const descendantCount = descendants.size - 1

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Page Settings</DialogTitle>
            <DialogDescription>
              Move “{page.name ?? page.pageId}” within the wireframe screens or remove it. Scope
              capabilities are never deleted from the Map.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="wireframe-parent-page"
              className="text-[12px] font-medium text-foreground"
            >
              Parent page
            </label>
            <Select
              aria-label="Parent page"
              options={parentOptions}
              value={targetParentId}
              onValueChange={(value) => {
                setTargetParentId(value ?? '')
                setError(null)
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!targetParentId || targetParentId === (page.parentPageId ?? '')}
              onClick={() => {
                const moveError = onReparent(page.pageId, targetParentId || null)
                if (moveError) {
                  setError(moveError)
                  return
                }
                onClose()
              }}
            >
              Move page
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={siblingIndex <= 0}
              onClick={() => onReorder(page.pageId, 'up')}
            >
              Move up
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={siblingIndex < 0 || siblingIndex >= siblings.length - 1}
              onClick={() => onReorder(page.pageId, 'down')}
            >
              Move down
            </Button>
          </div>

          <div className="rounded-[8px] border border-border-subtle p-3">
            {confirmDelete ? (
              <div className="space-y-2.5">
                <p className="text-[12.5px] text-foreground-secondary">
                  Delete “{page.name ?? page.pageId}”
                  {descendantCount > 0
                    ? ` and ${descendantCount} nested child page${descendantCount === 1 ? '' : 's'}`
                    : ''}
                  ? Scope capabilities stay in the Map.
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      const deleteError = onDelete(page.pageId)
                      if (deleteError) {
                        setError(deleteError)
                        return
                      }
                      onClose()
                    }}
                  >
                    Delete page
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-danger-text"
                onClick={() => setConfirmDelete(true)}
              >
                Delete page
              </Button>
            )}
          </div>

          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
