import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Loader2, Search, X } from 'lucide-react'
import {
  getHelpTopicById,
  normalizeSearchQuery,
  searchHelpArticles,
} from '@/features/help/content/article-catalog'
import { cn } from '@/lib/cn'

export interface HelpSearchProps {
  query: string
  onQueryChange: (nextQuery: string) => void
  isLoading?: boolean
  placeholder?: string
}

/**
 * Interactive local article search bar matching `15245` / `33936` Search & Category States.
 * Supports Ctrl+K / Cmd+K focus, Escape/outside dismiss, Arrow/Enter keyboard selection, and Clear button.
 */
export function HelpSearch({
  query,
  onQueryChange,
  isLoading = false,
  placeholder = 'Search articles...',
}: HelpSearchProps) {
  const navigate = useNavigate()
  const inputId = useId()
  const listboxId = useId()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)

  const normalizedQuery = normalizeSearchQuery(query)
  const results = useMemo(() => searchHelpArticles(query), [query])
  const showPanel = isOpen && normalizedQuery.length > 0

  // Single Ctrl+K / Meta+K shortcut focuses the Help Center search input.
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
        setIsOpen(true)
      }
    }

    window.addEventListener('keydown', handleGlobalKeyDown)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown)
  }, [])

  // Dismiss result panel on outside pointer interaction without clearing search query.
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [])

  const safeHighlightedIndex =
    results.length === 0 ? -1 : Math.min(highlightedIndex, results.length - 1)

  const handleClear = () => {
    onQueryChange('')
    setHighlightedIndex(0)
    setIsOpen(false)
    inputRef.current?.focus()
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setIsOpen(false)
      return
    }

    if (!showPanel || results.length === 0) {
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlightedIndex((prev) => (prev + 1) % results.length)
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlightedIndex((prev) => (prev - 1 + results.length) % results.length)
      return
    }

    if (event.key === 'Enter') {
      const target = results[Math.max(0, safeHighlightedIndex)]
      if (target) {
        event.preventDefault()
        setIsOpen(false)
        void navigate({ to: '/help/$slug', params: { slug: target.slug } })
      }
    }
  }

  const activeDescendantId =
    showPanel && safeHighlightedIndex >= 0 && results[safeHighlightedIndex]
      ? `${listboxId}-option-${results[safeHighlightedIndex]!.id}`
      : undefined

  return (
    <div
      ref={containerRef}
      className="relative mx-auto w-full max-w-[350px] sm:max-w-[560px] lg:max-w-[600px]"
    >
      <label htmlFor={inputId} className="sr-only">
        Search help articles
      </label>

      <div
        className={cn(
          'flex h-[46px] items-center gap-3 rounded-[8px] border bg-surface px-4 transition-colors duration-150 lg:h-12',
          'focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-glow)]',
          normalizedQuery.length > 0 ? 'border-[var(--accent)]' : 'border-border',
        )}
      >
        <Search className="size-4 shrink-0 text-foreground-secondary" aria-hidden="true" />

        <input
          ref={inputRef}
          id={inputId}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showPanel}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendantId}
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            onQueryChange(event.target.value)
            setHighlightedIndex(0)
            setIsOpen(true)
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-foreground placeholder:text-foreground-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />

        {query.length > 0 ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <kbd className="hidden shrink-0 rounded-[4px] border border-border-subtle bg-surface-subtle px-2 py-0.5 font-mono text-[11px] leading-4 text-foreground-muted lg:inline-flex">
            Ctrl K
          </kbd>
        )}
      </div>

      {/* Results panel */}
      {showPanel ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Article search results"
          data-testid="help-search-results"
          className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-[8px] border border-border bg-surface shadow-sm"
        >
          {isLoading ? (
            <div className="flex items-center gap-2.5 px-4 py-3.5 text-[14px] text-foreground-secondary">
              <Loader2 className="size-4 animate-spin text-foreground-muted" aria-hidden="true" />
              <span>Searching articles...</span>
            </div>
          ) : results.length > 0 ? (
            <div className="max-h-[340px] divide-y divide-border overflow-y-auto">
              {results.map((article, index) => {
                const topic = getHelpTopicById(article.topicId)
                const isActive = index === safeHighlightedIndex
                return (
                  <Link
                    key={article.id}
                    id={`${listboxId}-option-${article.id}`}
                    role="option"
                    aria-selected={isActive}
                    to="/help/$slug"
                    params={{ slug: article.slug }}
                    onClick={() => setIsOpen(false)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    className={cn(
                      'flex items-center justify-between gap-4 px-4 py-3 text-left transition-colors',
                      isActive
                        ? 'bg-surface-subtle dark:bg-[#202020]'
                        : 'hover:bg-surface-subtle dark:hover:bg-[#202020]',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-foreground">
                        {article.title}
                      </p>
                      <p className="mt-0.5 text-[12px] text-foreground-muted">{topic.title}</p>
                    </div>
                    <ArrowRight
                      className="size-4 shrink-0 text-foreground-secondary"
                      aria-hidden="true"
                    />
                  </Link>
                )
              })}
            </div>
          ) : (
            <div className="px-4 py-5 text-left">
              <p className="text-[14px] font-medium text-foreground">No articles found.</p>
              <p className="mt-1 text-[13px] text-foreground-secondary">
                Try another keyword or browse the topics below.
              </p>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
