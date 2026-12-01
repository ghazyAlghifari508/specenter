import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import {
  getArticlesByTopic,
  getFeaturedArticles,
  getHelpTopicById,
  type HelpArticleSummary,
  type HelpTopicId,
} from '@/features/help/content/article-catalog'
import { cn } from '@/lib/cn'

export interface FeaturedGuidesProps {
  selectedTopicId: HelpTopicId | null
  onClearTopic: () => void
}

function GuideCard({
  article,
  featured = false,
}: {
  article: HelpArticleSummary
  featured?: boolean
}) {
  const topic = getHelpTopicById(article.topicId)
  const displayLabel = article.featuredTitle ?? article.title

  return (
    <Link
      to="/help/$slug"
      params={{ slug: article.slug }}
      className={cn(
        'reveal-on-view group flex flex-col justify-between rounded-[10px] border border-border bg-surface transition-[border-color,background-color] duration-300 ease-out motion-reduce:transition-none',
        'hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
        featured ? 'p-6 md:p-7' : 'p-5',
      )}
    >
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
          {topic.title}
        </p>
        <p
          className={cn(
            'mt-2 text-foreground transition-colors group-hover:text-accent-text',
            featured
              ? 'text-[21px] leading-[1.3] tracking-[-0.015em] md:text-[23px]'
              : 'text-[16px] leading-[1.4]',
          )}
        >
          {displayLabel}
        </p>
        <p
          className={cn(
            'mt-2 text-foreground-secondary',
            featured ? 'text-[14px] leading-[1.55]' : 'text-[13px] leading-[1.5]',
          )}
        >
          {article.description}
        </p>
      </div>

      <span className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground">
        Read guide
        <ArrowRight
          className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none"
          aria-hidden="true"
        />
      </span>
    </Link>
  )
}

/**
 * Featured guides and inline topic-filtered article list (`HC04`).
 * Guides carry category, title, description, and a clear reading affordance.
 */
export function FeaturedGuides({ selectedTopicId, onClearTopic }: FeaturedGuidesProps) {
  const selectedTopic = selectedTopicId ? getHelpTopicById(selectedTopicId) : null
  const featuredArticles = getFeaturedArticles()
  const filteredArticles = selectedTopicId ? getArticlesByTopic(selectedTopicId) : []
  const [primaryGuide, ...supportingGuides] = featuredArticles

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
            className="cursor-pointer text-[13px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Show all featured guides
          </button>
        ) : null}
      </div>

      {selectedTopic ? (
        <ul
          data-testid="filtered-topic-articles"
          className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          {filteredArticles.map((article) => (
            <li key={article.id}>
              <GuideCard article={article} />
            </li>
          ))}
        </ul>
      ) : (
        <div
          data-testid="featured-guides-list"
          className="mt-5 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"
        >
          {primaryGuide ? <GuideCard article={primaryGuide} featured /> : null}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {supportingGuides.map((article) => (
              <li key={article.id}>
                <GuideCard article={article} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
