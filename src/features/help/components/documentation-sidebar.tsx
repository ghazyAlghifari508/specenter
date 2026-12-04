import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import {
  getArticlesByTopic,
  HELP_TOPICS,
  type HelpArticleSummary,
  type HelpTopicId,
} from '@/features/help/content/article-catalog'
import { cn } from '@/lib/cn'

export interface DocumentationSidebarProps {
  activeArticle: HelpArticleSummary
}

/**
 * Sticky left documentation sidebar (`16313` Desktop 236px / `16614` Tablet 200px).
 * Category expansion is user-controlled. The active article's category opens
 * automatically on first render and when navigating into a new category, but it
 * can still be collapsed manually. Expansion state is kept separate from the
 * active article/category state.
 */
export function DocumentationSidebar({ activeArticle }: DocumentationSidebarProps) {
  const [expandedTopics, setExpandedTopics] = useState<Set<HelpTopicId>>(
    () => new Set([activeArticle.topicId]),
  )

  useEffect(() => {
    setExpandedTopics((prev) => {
      if (prev.has(activeArticle.topicId)) {
        return prev
      }
      const next = new Set(prev)
      next.add(activeArticle.topicId)
      return next
    })
  }, [activeArticle.topicId])

  const toggleGroup = (topicId: HelpTopicId) => {
    setExpandedTopics((prev) => {
      const next = new Set(prev)
      if (next.has(topicId)) {
        next.delete(topicId)
      } else {
        next.add(topicId)
      }
      return next
    })
  }

  return (
    <aside
      aria-label="Documentation navigation"
      className="help-doc-sidebar hidden md:sticky md:top-24 md:block md:max-h-[calc(100vh-7.5rem)] md:w-[200px] md:shrink-0 md:self-start md:overflow-y-auto md:pr-2 lg:w-[224px]"
    >
      <Link
        to="/help"
        activeOptions={{ exact: true }}
        className="inline-flex h-8 items-center gap-2 rounded-[6px] px-2 text-[13px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        <span>Help center</span>
      </Link>

      <nav className="mt-4 space-y-4">
        {HELP_TOPICS.map((topic) => {
          const articles = getArticlesByTopic(topic.id)
          const isActiveCategory = activeArticle.topicId === topic.id
          const expanded = expandedTopics.has(topic.id)

          return (
            <div key={topic.id}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => toggleGroup(topic.id)}
                className={cn(
                  'flex h-7 w-full cursor-pointer items-center justify-between gap-2 px-2 text-left text-[13px] font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                  isActiveCategory && !expanded ? 'text-accent-text' : '',
                )}
              >
                <span>{topic.title}</span>
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 text-foreground-secondary transition-transform duration-200 ease-out motion-reduce:transition-none',
                    !expanded && '-rotate-90',
                  )}
                  aria-hidden="true"
                />
              </button>

              <div
                className="help-doc-submenu"
                data-state={expanded ? 'open' : 'closed'}
                inert={!expanded}
              >
                <div className="help-doc-submenu-inner">
                  <ul className="mt-1 space-y-0.5">
                    {articles.map((article) => {
                      const isActive = article.id === activeArticle.id
                      return (
                        <li key={article.id}>
                          <Link
                            to="/help/$slug"
                            params={{ slug: article.slug }}
                            aria-current={isActive ? 'page' : undefined}
                            className={cn(
                              'block rounded-[6px] px-2.5 py-1.5 text-[13px] leading-[1.45] transition-colors',
                              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                              isActive
                                ? 'font-medium text-accent-text'
                                : 'text-foreground-secondary hover:text-foreground',
                            )}
                          >
                            {article.title}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            </div>
          )
        })}
      </nav>
    </aside>
  )
}
