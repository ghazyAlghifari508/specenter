import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import {
  getArticlesByTopic,
  getFeaturedArticles,
  getHelpTopicById,
  type HelpTopicId,
} from '@/features/help/content/article-catalog'
import { cn } from '@/lib/cn'

export interface FeaturedGuidesProps {
  selectedTopicId: HelpTopicId | null
  onClearTopic: () => void
}

/**
 * Featured guides & inline category-filtered article list (`HC04` & `15333`–`15379`).
 */
export function FeaturedGuides({ selectedTopicId, onClearTopic }: FeaturedGuidesProps) {
  const selectedTopic = selectedTopicId ? getHelpTopicById(selectedTopicId) : null
  const featuredArticles = getFeaturedArticles()
  const filteredArticles = selectedTopicId ? getArticlesByTopic(selectedTopicId) : []

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="help-guides-heading"
          className="text-[24px] font-normal leading-[1.25] tracking-[-0.02em] text-foreground md:text-[26px]"
        >
          {selectedTopic ? selectedTopic.title : 'Featured guides'}
        </h2>

        {selectedTopic ? (
          <button
            type="button"
            onClick={onClearTopic}
            className="cursor-pointer text-[13px] font-medium text-[#088BB2] transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-[#67D8F7]"
          >
            Show all featured guides
          </button>
        ) : null}
      </div>

      {selectedTopic ? (
        <ul
          data-testid="filtered-topic-articles"
          className="mt-5 divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface"
        >
          {filteredArticles.map((article) => (
            <li key={article.id}>
              <Link
                to="/help/$slug"
                params={{ slug: article.slug }}
                className={cn(
                  'group flex items-center justify-between gap-4 px-5 py-4 transition-colors',
                  'hover:bg-[#F5F4F2] dark:hover:bg-[#202020]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]',
                )}
              >
                <span className="text-[15px] font-normal text-foreground group-hover:text-[#088BB2] dark:group-hover:text-[#67D8F7]">
                  {article.title}
                </span>
                <ArrowRight
                  className="size-4 shrink-0 text-foreground-secondary transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul
          data-testid="featured-guides-list"
          className="mt-5 grid grid-cols-1 gap-x-12 md:grid-cols-2"
        >
          {featuredArticles.map((article) => {
            const topic = getHelpTopicById(article.topicId)
            const displayLabel = article.featuredTitle ?? article.title

            return (
              <li key={article.id} className="border-b border-border">
                <Link
                  to="/help/$slug"
                  params={{ slug: article.slug }}
                  className={cn(
                    'group flex min-h-[80px] items-center justify-between gap-4 px-2 py-4 transition-colors',
                    'hover:bg-[#F5F4F2] dark:hover:bg-[#202020]',
                    'focus-visible:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] dark:focus-visible:bg-[#1C1C1C]',
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium leading-[1.4] text-foreground group-hover:text-[#088BB2] dark:group-hover:text-[#67D8F7]">
                      {displayLabel}
                    </p>
                    <p className="mt-0.5 text-[13px] text-foreground-muted">{topic.title}</p>
                  </div>
                  <ArrowRight
                    className="size-4 shrink-0 text-foreground-secondary transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
