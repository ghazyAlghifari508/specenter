import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ChevronDown, ChevronRight } from 'lucide-react'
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
 * Hidden below `md` so Mobile renders inline `Browse articles` without duplicate nav trees.
 */
export function DocumentationSidebar({ activeArticle }: DocumentationSidebarProps) {
  const [collapsedTopics, setCollapsedTopics] = useState<Partial<Record<HelpTopicId, boolean>>>({})

  const toggleGroup = (topicId: HelpTopicId) => {
    setCollapsedTopics((prev) => ({
      ...prev,
      [topicId]: !prev[topicId],
    }))
  }

  return (
    <aside
      aria-label="Documentation navigation"
      className="hidden md:sticky md:top-24 md:block md:max-h-[calc(100vh-7.5rem)] md:w-[200px] md:shrink-0 md:self-start md:overflow-y-auto md:pr-2 lg:w-[236px]"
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
          const containsActive = activeArticle.topicId === topic.id
          const isCollapsed = Boolean(collapsedTopics[topic.id]) && !containsActive

          return (
            <div key={topic.id}>
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={() => toggleGroup(topic.id)}
                className="flex h-7 w-full cursor-pointer items-center justify-between gap-2 px-2 text-left text-[13px] font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <span>{topic.title}</span>
                {isCollapsed ? (
                  <ChevronRight
                    className="size-3.5 shrink-0 text-foreground-secondary"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronDown
                    className="size-3.5 shrink-0 text-foreground-secondary"
                    aria-hidden="true"
                  />
                )}
              </button>

              {!isCollapsed ? (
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
                              ? 'bg-[#DFF5FD] font-medium text-[#088BB2] dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                              : 'text-foreground-secondary hover:bg-[#F5F4F2] hover:text-foreground dark:hover:bg-[#202020]',
                          )}
                        >
                          {article.title}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
            </div>
          )
        })}
      </nav>
    </aside>
  )
}
