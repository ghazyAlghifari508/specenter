import { Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  getCategoryComparisonTable,
  getSearchPlaceholder,
  getSelectorDialogTitle,
  resolveTechnology,
  searchCatalogTechnologies,
  type SearchCatalogOptions,
} from '@/features/tech-stack/content/technology-catalog'
import { cn } from '@/lib/cn'
import type { StackCategoryDefinition, TechnologyDefinition } from '@/schemas/tech-stack'
import { CustomTechnologyForm } from './custom-technology-form'
import { TechnologyComparison } from './technology-comparison'
import { TechnologyDetails } from './technology-details'
import { TechnologyLogo } from './technology-logo'

export interface TechnologySelectionDialogProps {
  open: boolean
  category: StackCategoryDefinition | null
  committedTechId: string | null
  recommendedTechId: string | null
  customTechnologies: Record<string, TechnologyDefinition>
  catalogContext?: SearchCatalogOptions
  isFintrackProject: boolean
  isSaving?: boolean
  onOpenChange: (open: boolean) => void
  onApply: (payload: {
    categoryId: string
    technologyId: string | null
    customTechnology?: TechnologyDefinition
  }) => void
}

type SelectorSubView =
  | { kind: 'list' }
  | { kind: 'details'; tech: TechnologyDefinition }
  | { kind: 'comparison' }
  | { kind: 'custom' }

function SelectorBody({
  category,
  committedTechId,
  recommendedTechId,
  customTechnologies,
  catalogContext,
  isFintrackProject,
  isSaving,
  onClose,
  onApply,
}: {
  category: StackCategoryDefinition
  committedTechId: string | null
  recommendedTechId: string | null
  customTechnologies: Record<string, TechnologyDefinition>
  catalogContext?: SearchCatalogOptions
  isFintrackProject: boolean
  isSaving: boolean
  onClose: () => void
  onApply: TechnologySelectionDialogProps['onApply']
}) {
  const [pendingTechId, setPendingTechId] = useState<string | null>(committedTechId)
  const [stagedCustomMap, setStagedCustomMap] = useState<Record<string, TechnologyDefinition>>({})
  const [searchQuery, setSearchQuery] = useState('')
  const [showAllOptions, setShowAllOptions] = useState(false)
  const [subView, setSubView] = useState<SelectorSubView>({ kind: 'list' })

  const mergedCustomMap = useMemo(
    () => ({ ...customTechnologies, ...stagedCustomMap }),
    [customTechnologies, stagedCustomMap],
  )

  const contextualTechs = useMemo(
    () =>
      searchCatalogTechnologies(
        category.id,
        searchQuery,
        mergedCustomMap,
        showAllOptions ? undefined : catalogContext,
      ),
    [catalogContext, category.id, mergedCustomMap, searchQuery, showAllOptions],
  )

  const unfilteredCount = useMemo(
    () => searchCatalogTechnologies(category.id, searchQuery, mergedCustomMap).length,
    [category.id, mergedCustomMap, searchQuery],
  )

  const hasHiddenByContext =
    Boolean(catalogContext) && !showAllOptions && contextualTechs.length < unfilteredCount

  const recommendedTech = recommendedTechId
    ? (contextualTechs.find((t) => t.id === recommendedTechId) ?? null)
    : null

  const alternativeTechs = contextualTechs.filter((t) => t.id !== recommendedTechId)

  const comparisonAvailable =
    getCategoryComparisonTable({ categoryId: category.id, isFintrackProject }) !== null

  const pendingTechObj = pendingTechId ? resolveTechnology(pendingTechId, mergedCustomMap) : null

  if (subView.kind === 'details') {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Technology details</DialogTitle>
        </DialogHeader>
        <TechnologyDetails
          technology={subView.tech}
          onBack={() => setSubView({ kind: 'list' })}
          onSelect={(techId) => {
            setPendingTechId(techId)
            setSubView({ kind: 'list' })
          }}
        />
      </>
    )
  }

  if (subView.kind === 'comparison') {
    const tableTitle =
      getCategoryComparisonTable({ categoryId: category.id, isFintrackProject })?.title ??
      `Compare ${category.name.toLowerCase()}`
    return (
      <>
        <DialogHeader>
          <DialogTitle>{tableTitle}</DialogTitle>
        </DialogHeader>
        <TechnologyComparison
          categoryId={category.id}
          categoryName={category.name}
          isFintrackProject={isFintrackProject}
          pendingTechId={pendingTechId}
          onBack={() => setSubView({ kind: 'list' })}
          onSelectTechnology={(techId) => {
            setPendingTechId(techId)
            setSubView({ kind: 'list' })
          }}
        />
      </>
    )
  }

  if (subView.kind === 'custom') {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Add custom technology</DialogTitle>
        </DialogHeader>
        <CustomTechnologyForm
          categoryId={category.id}
          categoryName={category.name}
          onCancel={() => setSubView({ kind: 'list' })}
          onAdd={(customTech) => {
            setStagedCustomMap((prev) => ({ ...prev, [customTech.id]: customTech }))
            setPendingTechId(customTech.id)
            setSearchQuery('')
            setSubView({ kind: 'list' })
          }}
        />
      </>
    )
  }

  const renderTechRow = (tech: TechnologyDefinition, isCurrentCommitted: boolean) => {
    const isPending = pendingTechId === tech.id
    return (
      <div
        key={tech.id}
        className={cn(
          'flex items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 transition-colors',
          isPending
            ? 'border-accent bg-accent-subtle/40 dark:bg-[#0D2C36]/40'
            : 'border-border bg-surface hover:border-border-strong dark:bg-[#1C1C1C]',
        )}
      >
        <button
          type="button"
          onClick={() => setPendingTechId(tech.id)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {!tech.isCustom ? <TechnologyLogo technology={tech} size={36} /> : null}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-[14px] font-medium text-foreground">{tech.name}</span>
              {isCurrentCommitted && !isPending ? (
                <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-foreground-muted">
                  Current choice
                </span>
              ) : null}
              {isPending ? (
                <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
                  {isCurrentCommitted ? 'Current choice' : 'Selected'}
                </span>
              ) : null}
            </div>
            <p className="truncate text-[12px] text-foreground-secondary">
              {tech.shortDescription}
            </p>
          </div>
        </button>

        {!tech.isCustom ? (
          <button
            type="button"
            onClick={() => setSubView({ kind: 'details', tech })}
            className="shrink-0 text-[12px] font-medium text-foreground-secondary hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            View details
          </button>
        ) : null}
      </div>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{getSelectorDialogTitle(category.id, category.name)}</DialogTitle>
      </DialogHeader>

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
          aria-hidden="true"
        />
        <label htmlFor={`search-${category.id}-input`} className="sr-only">
          {getSearchPlaceholder(category.id, category.name)}
        </label>
        <input
          id={`search-${category.id}-input`}
          type="text"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder={getSearchPlaceholder(category.id, category.name)}
          className="w-full rounded-[8px] border border-border bg-background py-2 pr-9 pl-9 text-[13px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none"
        />
        {searchQuery.length > 0 ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setSearchQuery('')}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-foreground-muted hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="max-h-[340px] space-y-4 overflow-y-auto pr-0.5">
        {contextualTechs.length === 0 ? (
          <EmptyState
            size="inline"
            className="px-4 py-6"
            title="No matching technologies"
            description={
              hasHiddenByContext
                ? 'Try showing all options for this category or add a custom technology.'
                : 'Try another search or add it as a custom technology.'
            }
          />
        ) : (
          <>
            {recommendedTech ? (
              <div className="space-y-2">
                <p className="text-[12px] font-medium text-foreground-muted">Recommended</p>
                <div className="space-y-2">
                  {renderTechRow(recommendedTech, committedTechId === recommendedTech.id)}
                </div>
              </div>
            ) : null}

            {alternativeTechs.length > 0 ? (
              <div className="space-y-2">
                {recommendedTech ? (
                  <p className="text-[12px] font-medium text-foreground-muted">Alternatives</p>
                ) : null}
                <div className="space-y-2">
                  {alternativeTechs.map((tech) => renderTechRow(tech, committedTechId === tech.id))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Compact actions outside the technology selection grid */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => setSubView({ kind: 'custom' })}
          className="text-[13px] font-medium text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          + Add custom technology
        </button>

        {hasHiddenByContext ? (
          <button
            type="button"
            onClick={() => setShowAllOptions(true)}
            className="text-[12px] font-medium text-foreground-secondary hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Show all ({unfilteredCount})
          </button>
        ) : showAllOptions && catalogContext ? (
          <button
            type="button"
            onClick={() => setShowAllOptions(false)}
            className="text-[12px] font-medium text-foreground-secondary hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Show compatible only
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex items-center gap-2">
          {comparisonAvailable ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setSubView({ kind: 'comparison' })}
            >
              Compare technologies
            </Button>
          ) : null}
          {!category.required && (committedTechId !== null || pendingTechId !== null) ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => setPendingTechId(null)}>
              Clear selection
            </Button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={isSaving}
            onClick={() => {
              const stagedCustom = pendingTechId ? stagedCustomMap[pendingTechId] : undefined
              onApply({
                categoryId: category.id,
                technologyId: pendingTechObj?.id ?? pendingTechId,
                customTechnology: stagedCustom,
              })
            }}
          >
            {isSaving ? 'Applying...' : 'Apply'}
          </Button>
        </div>
      </div>
    </>
  )
}

export function TechnologySelectionDialog({
  open,
  category,
  committedTechId,
  recommendedTechId,
  customTechnologies,
  catalogContext,
  isFintrackProject,
  isSaving = false,
  onOpenChange,
  onApply,
}: TechnologySelectionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:w-[640px]">
        {category ? (
          <SelectorBody
            key={`${category.id}-${open ? 'open' : 'closed'}`}
            category={category}
            committedTechId={committedTechId}
            recommendedTechId={recommendedTechId}
            customTechnologies={customTechnologies}
            catalogContext={catalogContext}
            isFintrackProject={isFintrackProject}
            isSaving={isSaving}
            onClose={() => onOpenChange(false)}
            onApply={onApply}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
