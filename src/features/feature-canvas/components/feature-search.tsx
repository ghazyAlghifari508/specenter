import { Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { EmptyState } from '@/components/ui/empty-state'
import type { FeatureHierarchyNode, ScopeExclusion } from '../domain/hierarchy-schema'
import { searchHierarchyNodes, searchScopeExclusions } from '../domain/hierarchy-selectors'

export interface FeatureSearchProps {
  nodes: readonly FeatureHierarchyNode[]
  exclusions?: readonly ScopeExclusion[]
  query: string
  onQueryChange: (query: string) => void
  onSelectResult: (nodeId: string) => void
  onSelectExclusion?: (exclusionId: string) => void
}

function getKindBadgeLabel(kind: FeatureHierarchyNode['kind']): string {
  switch (kind) {
    case 'module':
      return 'Module'
    case 'feature':
      return 'Feature'
    case 'subfeature':
      return 'Subfeature'
    default:
      return 'Project'
  }
}

export function FeatureSearch({
  nodes,
  exclusions = [],
  query,
  onQueryChange,
  onSelectResult,
  onSelectExclusion,
}: FeatureSearchProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const results = useMemo(() => searchHierarchyNodes(nodes, query), [nodes, query])
  const exclusionResults = useMemo(
    () => searchScopeExclusions(exclusions, query),
    [exclusions, query],
  )
  const hasResults = results.length > 0 || exclusionResults.length > 0
  const showDropdown = open && query.trim().length > 0

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-2.5 size-3.5 text-foreground-muted"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          aria-label="Search scope"
          placeholder="Search scope"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onQueryChange(e.target.value)
            setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onQueryChange('')
              setOpen(false)
              inputRef.current?.blur()
            } else if (e.key === 'Enter' && hasResults) {
              e.preventDefault()
              if (results.length > 0) {
                onSelectResult(results[0]!.node.id)
              } else if (onSelectExclusion) {
                onSelectExclusion(exclusionResults[0]!.id)
              }
              setOpen(false)
            }
          }}
          className="h-7 w-[124px] rounded-[7px] border border-border-input bg-input-bg pr-7 pl-7 text-[12px] text-foreground placeholder:text-foreground-muted focus-visible:border-accent focus-visible:outline-none [&::-webkit-search-cancel-button]:appearance-none sm:w-[196px]"
        />
        {query.length > 0 ? (
          <button
            type="button"
            aria-label="Clear scope search"
            onClick={() => {
              onQueryChange('')
              inputRef.current?.focus()
            }}
            className="absolute right-1.5 inline-flex size-4 items-center justify-center rounded text-foreground-muted hover:text-foreground"
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {showDropdown ? (
        <div
          role="listbox"
          aria-label="Matching scope items"
          className="absolute right-0 z-50 mt-1.5 max-h-[280px] w-[264px] overflow-y-auto rounded-[10px] border border-border bg-surface-elevated p-1.5 shadow-[var(--shadow-composer)] sm:w-[300px]"
        >
          {!hasResults ? (
            <EmptyState
              size="inline"
              align="start"
              className="px-2.5 py-2"
              title="No matching scope items"
              description="Try a different name."
            />
          ) : (
            <>
              {results.slice(0, 24).map(({ node, contextLabel }) => (
                <button
                  key={node.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    onSelectResult(node.id)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-left transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium text-foreground">{node.title}</p>
                    <p className="truncate text-[11px] text-foreground-secondary">{contextLabel}</p>
                  </div>
                  <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground-secondary">
                    {getKindBadgeLabel(node.kind)}
                  </span>
                </button>
              ))}
              {onSelectExclusion &&
                exclusionResults.map((exclusion) => (
                  <button
                    key={exclusion.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => {
                      onSelectExclusion(exclusion.id)
                      setOpen(false)
                    }}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-left transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-medium text-foreground">
                        {exclusion.title}
                      </p>
                      <p className="truncate text-[11px] text-foreground-secondary">
                        {exclusion.reason.trim() || 'Out of scope'}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground-secondary">
                      Out of scope
                    </span>
                  </button>
                ))}
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
