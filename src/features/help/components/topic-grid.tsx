import {
  ArrowRight,
  BookOpen,
  CreditCard,
  FileText,
  Pencil,
  UserRound,
  Workflow,
} from 'lucide-react'
import {
  getTopicArticleCount,
  HELP_TOPICS,
  type HelpTopicIconKey,
  type HelpTopicId,
} from '@/features/help/content/article-catalog'
import { cn } from '@/lib/cn'

function renderTopicIcon(icon: HelpTopicIconKey, isSelected: boolean) {
  const iconClass = cn(
    'size-4 shrink-0',
    isSelected ? 'text-[#088BB2] dark:text-[#67D8F7]' : 'text-foreground-secondary',
  )
  switch (icon) {
    case 'book-open':
      return <BookOpen className={iconClass} aria-hidden="true" />
    case 'workflow':
      return <Workflow className={iconClass} aria-hidden="true" />
    case 'file-text':
      return <FileText className={iconClass} aria-hidden="true" />
    case 'pencil':
      return <Pencil className={iconClass} aria-hidden="true" />
    case 'credit-card':
      return <CreditCard className={iconClass} aria-hidden="true" />
    default:
      return <UserRound className={iconClass} aria-hidden="true" />
  }
}

export interface TopicGridProps {
  selectedTopicId: HelpTopicId | null
  onSelectTopic: (topicId: HelpTopicId) => void
}

/**
 * Connected 6-topic grid (`HC03 — Browse by Topic`, Desktop 3x2 / Tablet 2x3 / Mobile 1x6).
 * Preserves hairline borders across breakpoints and selected cyan tint from `15318` / `34009`.
 */
export function TopicGrid({ selectedTopicId, onSelectTopic }: TopicGridProps) {
  return (
    <div
      role="group"
      aria-label="Help topics"
      className="mt-7 grid grid-cols-1 gap-px overflow-hidden rounded-[8px] border border-border bg-border md:grid-cols-2 lg:grid-cols-3"
    >
      {HELP_TOPICS.map((topic) => {
        const count = getTopicArticleCount(topic.id)
        const isSelected = selectedTopicId === topic.id

        return (
          <button
            key={topic.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelectTopic(topic.id)}
            className={cn(
              'group flex min-h-[148px] cursor-pointer flex-col justify-between p-6 text-left transition-colors duration-150 md:min-h-[182px]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]',
              isSelected
                ? 'bg-[#DFF5FD] ring-1 ring-inset ring-[var(--accent)] dark:bg-[#0D2C36]'
                : 'bg-surface hover:bg-[#F5F4F2] dark:hover:bg-[#202020]',
            )}
          >
            <div>
              {renderTopicIcon(topic.icon, isSelected)}
              <h3
                className={cn(
                  'mt-3 text-[16px] font-medium leading-[1.35]',
                  isSelected ? 'text-[#062B36] dark:text-[#67D8F7]' : 'text-foreground',
                )}
              >
                {topic.title}
              </h3>
              <p
                className={cn(
                  'mt-1.5 text-[13px] leading-[1.5]',
                  isSelected
                    ? 'text-[#062B36]/80 dark:text-[#AAAAA6]'
                    : 'text-foreground-secondary',
                )}
              >
                {topic.description}
              </p>
            </div>

            <div className="mt-5 flex items-center justify-between gap-2 text-[12px]">
              <span
                className={cn(
                  isSelected
                    ? 'font-medium text-[#088BB2] dark:text-[#67D8F7]'
                    : 'text-foreground-muted',
                )}
              >
                {count} {count === 1 ? 'article' : 'articles'}
              </span>
              <ArrowRight
                className={cn(
                  'size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none',
                  isSelected ? 'text-[#088BB2] dark:text-[#67D8F7]' : 'text-foreground-secondary',
                )}
                aria-hidden="true"
              />
            </div>
          </button>
        )
      })}
    </div>
  )
}
