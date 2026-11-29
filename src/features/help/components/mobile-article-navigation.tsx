import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  getArticlesByTopic,
  HELP_TOPICS,
  type HelpArticleSummary,
} from '@/features/help/content/article-catalog'
import { cn } from '@/lib/cn'

export interface MobileArticleNavigationProps {
  activeArticle: HelpArticleSummary
}

/**
 * Compact mobile "Browse articles" disclosure (`17109` / `17114` & Dark `34901` / `34906`).
 * Hidden at `md+` and closes cleanly after article selection without locking document scroll.
 */
export function MobileArticleNavigation({ activeArticle }: MobileArticleNavigationProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <div className="mb-6 rounded-[8px] border border-border bg-surface md:hidden">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-[14px] font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <span>Browse articles</span>
        {isOpen ? (
          <ChevronDown className="size-4 text-foreground-secondary" aria-hidden="true" />
        ) : (
          <ChevronRight className="size-4 text-foreground-secondary" aria-hidden="true" />
        )}
      </button>

      {isOpen ? (
        <nav
          aria-label="Mobile documentation articles"
          className="max-h-[360px] space-y-3 overflow-y-auto border-t border-border-subtle px-4 py-3.5"
        >
          {HELP_TOPICS.map((topic) => {
            const articles = getArticlesByTopic(topic.id)
            return (
              <div key={`mobile-${topic.id}`}>
                <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-foreground-muted">
                  {topic.title}
                </p>
                <ul className="mt-1.5 space-y-1">
                  {articles.map((article) => {
                    const isActive = article.id === activeArticle.id
                    return (
                      <li key={`mobile-${article.id}`}>
                        <Link
                          to="/help/$slug"
                          params={{ slug: article.slug }}
                          aria-current={isActive ? 'page' : undefined}
                          onClick={() => setIsOpen(false)}
                          className={cn(
                            'block rounded-[6px] py-1 text-[13px] transition-colors',
                            isActive
                              ? 'font-medium text-[#088BB2] dark:text-[#67D8F7]'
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
            )
          })}
        </nav>
      ) : null}
    </div>
  )
}
