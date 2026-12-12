import { Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { ADDITIONAL_CATEGORIES } from '@/features/tech-stack/content/technology-catalog'
import type { StackCategoryDefinition } from '@/schemas/tech-stack'

export interface AddCategoryDialogProps {
  open: boolean
  existingCategories: readonly StackCategoryDefinition[]
  onOpenChange: (open: boolean) => void
  onSelectCategory: (category: StackCategoryDefinition) => void
}

function normalizeCategoryKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function AddCategoryDialog({
  open,
  existingCategories,
  onOpenChange,
  onSelectCategory,
}: AddCategoryDialogProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [creatingCustom, setCreatingCustom] = useState(false)
  const [customCategoryName, setCustomCategoryName] = useState('')
  const [customError, setCustomError] = useState<string | null>(null)

  const existingIds = new Set(existingCategories.map((c) => c.id))
  const existingNameKeys = new Set(existingCategories.map((c) => normalizeCategoryKey(c.name)))

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const availableCategories = ADDITIONAL_CATEGORIES.filter((cat) => {
    if (existingIds.has(cat.id) || existingNameKeys.has(normalizeCategoryKey(cat.name))) {
      return false
    }
    if (!normalizedQuery) return true
    return cat.name.toLowerCase().includes(normalizedQuery)
  })

  const resetLocalState = () => {
    setSearchQuery('')
    setCreatingCustom(false)
    setCustomCategoryName('')
    setCustomError(null)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetLocalState()
    }
    onOpenChange(nextOpen)
  }

  const handleCreateCustomCategory = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = customCategoryName.trim()
    if (trimmed.length === 0) {
      setCustomError('Category name is required.')
      return
    }
    const key = normalizeCategoryKey(trimmed)
    if (!key) {
      setCustomError('Enter a valid category name.')
      return
    }
    if (existingIds.has(key) || existingNameKeys.has(key)) {
      setCustomError('A category with this name already exists in your stack.')
      return
    }

    const newCategory: StackCategoryDefinition = {
      id: `cat_${key}`,
      name: trimmed,
      description: `Select a technology for ${trimmed}.`,
      required: false,
      isCustom: true,
    }
    resetLocalState()
    onOpenChange(false)
    onSelectCategory(newCategory)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-[440px]">
        <DialogHeader>
          <DialogTitle>Add technology</DialogTitle>
        </DialogHeader>

        {creatingCustom ? (
          <form onSubmit={handleCreateCustomCategory} className="space-y-4">
            <div>
              <label
                htmlFor="custom-category-name"
                className="block text-[12px] font-medium text-foreground-secondary"
              >
                Category name
              </label>
              <input
                id="custom-category-name"
                type="text"
                value={customCategoryName}
                onChange={(event) => {
                  setCustomCategoryName(event.target.value)
                  if (customError) setCustomError(null)
                }}
                placeholder="e.g., Analytics, Observability..."
                className="mt-1.5 w-full rounded-[8px] border border-border bg-background px-3 py-2 text-[14px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none"
              />
              {customError ? (
                <p className="mt-1 text-[12px] text-red-600 dark:text-red-400">{customError}</p>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setCreatingCustom(false)
                  setCustomError(null)
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Add category
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
                aria-hidden="true"
              />
              <label htmlFor="search-categories-input" className="sr-only">
                Search categories
              </label>
              <input
                id="search-categories-input"
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search categories..."
                className="w-full rounded-[8px] border border-border bg-background py-2 pr-3 pl-9 text-[13px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none"
              />
            </div>

            {availableCategories.length > 0 ? (
              <div className="divide-y divide-border overflow-hidden rounded-[10px] border border-border">
                {availableCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      resetLocalState()
                      onOpenChange(false)
                      onSelectCategory(cat)
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-[14px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                  >
                    <span>{cat.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                size="inline"
                className="py-4"
                title="No matching additional categories available."
              />
            )}

            <button
              type="button"
              onClick={() => setCreatingCustom(true)}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Custom category</span>
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
