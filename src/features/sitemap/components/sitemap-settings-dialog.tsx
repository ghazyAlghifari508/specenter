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
import type { SitemapPage } from '../domain/sitemap-schema'
import { getOrderedSitemapChildren, getSitemapRemovalIds } from '../domain/sitemap-selectors'
import { validateReparentPage } from '../domain/sitemap-validation'

export interface SitemapPageSettingsDialogProps {
  page: SitemapPage
  pages: readonly SitemapPage[]
  onClose: () => void
  onReparent: (pageId: string, targetParentId: string) => string | undefined
  onReorder: (pageId: string, direction: 'up' | 'down') => void
  onDelete: (pageId: string) => string | undefined
}

export function SitemapPageSettingsDialog({
  page,
  pages,
  onClose,
  onReparent,
  onReorder,
  onDelete,
}: SitemapPageSettingsDialogProps) {
  const parentOptions = pages
    .filter((candidate) => validateReparentPage(pages, page.id, candidate.id).valid)
    .map((candidate) => ({
      value: candidate.id,
      label: candidate.id === page.parentPageId ? `${candidate.name} (current)` : candidate.name,
    }))
  const [targetParentId, setTargetParentId] = useState(
    page.parentPageId && parentOptions.some((option) => option.value === page.parentPageId)
      ? page.parentPageId
      : (parentOptions[0]?.value ?? ''),
  )
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const siblings = getOrderedSitemapChildren(pages, page.parentPageId)
  const siblingIndex = siblings.findIndex((sibling) => sibling.id === page.id)
  const descendantCount = getSitemapRemovalIds(pages, page.id).length - 1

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
              Move “{page.name}” within the sitemap or remove it. Scope capabilities are never
              deleted from the Map.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="sitemap-parent-page"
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
              disabled={!targetParentId || targetParentId === page.parentPageId}
              onClick={() => {
                const moveError = onReparent(page.id, targetParentId)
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
              onClick={() => onReorder(page.id, 'up')}
            >
              Move up
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={siblingIndex < 0 || siblingIndex >= siblings.length - 1}
              onClick={() => onReorder(page.id, 'down')}
            >
              Move down
            </Button>
          </div>

          <div className="rounded-[8px] border border-border-subtle p-3">
            {confirmDelete ? (
              <div className="space-y-2.5">
                <p className="text-[12.5px] text-foreground-secondary">
                  Delete “{page.name}”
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
                      const deleteError = onDelete(page.id)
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
