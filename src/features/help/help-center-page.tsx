import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import {
  HelpHeroDocumentsArtwork,
  HelpHeroTaskArtwork,
  HelpTopicArtwork,
} from '@/features/help/components/help-center-artwork'
import { HelpGuidePreview } from '@/features/help/components/help-guide-previews'
import { HelpSearch } from '@/features/help/components/help-search'
import {
  HELP_CENTER_GUIDES,
  HELP_CENTER_SHORTCUTS,
  HELP_CENTER_TOPICS,
  HELP_QUICK_ANSWERS,
  resolveHelpArticles,
  type HelpAnswerDestination,
} from '@/features/help/content/help-center-content'
import { findHelpArticleBySlug } from '@/features/help/content/article-catalog'

const SECTION_HEADING_CLASS =
  'text-[24px] font-normal leading-[1.25] tracking-[-0.02em] text-foreground md:text-[28px]'

const SECTION_LEDE_CLASS = 'mt-2 text-[15px] leading-[1.6] text-foreground-secondary'

function ArticleLinkList({ slugs, className }: { slugs: readonly string[]; className?: string }) {
  const articles = resolveHelpArticles(slugs, findHelpArticleBySlug)

  return (
    <ul className={className}>
      {articles.map((article) => (
        <li key={article.id}>
          <Link
            to="/help/$slug"
            params={{ slug: article.slug }}
            className="group flex items-center justify-between gap-4 py-2.5 text-[13.5px] leading-[1.45] text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <span className="min-w-0">{article.title}</span>
            <ArrowRight
              className="size-3.5 shrink-0 text-foreground-muted transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}

function AnswerRow({
  question,
  destination,
}: {
  question: string
  destination: HelpAnswerDestination
}) {
  const rowClassName =
    'group flex items-center justify-between gap-4 py-3.5 text-[14.5px] leading-[1.5] text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]'
  const arrow = (
    <ArrowRight
      className="size-4 shrink-0 text-foreground-muted transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none"
      aria-hidden="true"
    />
  )

  if (destination.kind === 'article') {
    return (
      <Link to="/help/$slug" params={{ slug: destination.slug }} className={rowClassName}>
        <span>{question}</span>
        {arrow}
      </Link>
    )
  }

  return (
    <Link to="/pricing" hash="pricing-faq-heading" className={rowClassName}>
      <span>{question}</span>
      {arrow}
    </Link>
  )
}

/**
 * Full public Help Center homepage (`04 · Help Center`), R25 editorial layout:
 * search hero, three sequential basics, a topic directory, quick answers, and
 * two support rows. Search query survives theme toggles because it lives here.
 */
export function HelpCenterPage() {
  const [searchQuery, setSearchQuery] = useState('')

  return (
    <div>
      {/* 01 — Help Center hero */}
      <section
        aria-labelledby="help-center-heading"
        className="relative overflow-hidden border-b border-border-subtle bg-background"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden select-none lg:block"
        >
          <div className="absolute top-1/2 left-0 w-[210px] -translate-x-14 -translate-y-1/2 opacity-90 xl:w-[260px] xl:-translate-x-10">
            <HelpHeroDocumentsArtwork />
          </div>
          <div className="absolute top-1/2 right-0 w-[210px] -translate-y-1/2 translate-x-14 opacity-90 xl:w-[260px] xl:translate-x-10">
            <HelpHeroTaskArtwork />
          </div>
        </div>

        <PublicContainer>
          <div className="relative mx-auto max-w-[640px] py-14 text-center md:py-20 lg:py-24">
            <h1
              id="help-center-heading"
              className="text-[32px] font-normal leading-[1.15] tracking-[-0.03em] text-foreground md:text-[42px] lg:text-[48px]"
            >
              How can we help?
            </h1>
            <p className="mt-3 text-[16px] leading-[1.55] text-foreground-secondary md:text-[18px]">
              Find answers and learn how to use Specenter.
            </p>

            <div className="mt-8">
              <HelpSearch
                query={searchQuery}
                onQueryChange={setSearchQuery}
                placeholder="Search projects, PRD, credits..."
              />
            </div>

            <nav
              aria-label="Popular help topics"
              className="mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[13px] text-foreground-secondary"
            >
              {HELP_CENTER_SHORTCUTS.map((shortcut, index) => (
                <span key={shortcut.label} className="inline-flex items-center gap-2.5">
                  {index > 0 ? (
                    <span aria-hidden="true" className="text-border-strong">
                      ·
                    </span>
                  ) : null}
                  {shortcut.destination.kind === 'article' ? (
                    <Link
                      to="/help/$slug"
                      params={{ slug: shortcut.destination.slug }}
                      className="rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      {shortcut.label}
                    </Link>
                  ) : (
                    <Link
                      to="/contact"
                      search={{ topic: shortcut.destination.topic }}
                      className="rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      {shortcut.label}
                    </Link>
                  )}
                </span>
              ))}
            </nav>
          </div>
        </PublicContainer>
      </section>

      {/* 02 — Start with the basics */}
      <section
        aria-labelledby="help-basics-heading"
        className="border-t border-border-subtle bg-background py-14 md:py-16"
      >
        <PublicContainer>
          <div className="max-w-[560px]">
            <h2 id="help-basics-heading" className={SECTION_HEADING_CLASS}>
              Start with the basics
            </h2>
            <p className={SECTION_LEDE_CLASS}>Learn how to plan your first software project.</p>
          </div>

          <ol className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-5">
            {HELP_CENTER_GUIDES.map((guide) => (
              <li key={guide.number} className="min-w-0">
                <Link
                  to="/help/$slug"
                  params={{ slug: guide.articleSlug }}
                  className="group flex h-full flex-col overflow-hidden rounded-[10px] border border-border bg-surface transition-colors duration-150 hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <div className="flex h-[172px] shrink-0 items-center justify-center overflow-hidden border-b border-border-subtle bg-surface-subtle p-4">
                    <HelpGuidePreview kind={guide.preview} />
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <p className="font-mono text-[11px] leading-none tracking-[0.08em] text-foreground-muted">
                      {guide.number}
                    </p>
                    <h3 className="mt-2.5 text-[17px] font-medium leading-[1.35] text-foreground transition-colors group-hover:text-accent-text">
                      {guide.title}
                    </h3>
                    <p className="mt-2 text-[13px] leading-[1.55] text-foreground-secondary">
                      {guide.description}
                    </p>
                    <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-[13px] font-medium text-foreground">
                      Read guide
                      <ArrowRight
                        className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </PublicContainer>
      </section>

      {/* 03 — Browse by topic */}
      <section
        aria-labelledby="browse-topics-heading"
        className="border-t border-border-subtle bg-surface-subtle py-14 md:py-16"
      >
        <PublicContainer>
          <h2 id="browse-topics-heading" className={SECTION_HEADING_CLASS}>
            Browse by topic
          </h2>

          <div className="mt-9 grid grid-cols-1 gap-x-10 gap-y-10 md:grid-cols-2 lg:grid-cols-3 lg:gap-y-12">
            {HELP_CENTER_TOPICS.map((topic) => (
              <article key={topic.id} className="min-w-0">
                <div className="flex h-16 items-center">
                  <HelpTopicArtwork kind={topic.artwork} />
                </div>

                <h3 className="mt-4 text-[17px] font-medium leading-[1.35] text-foreground">
                  {topic.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-[1.5] text-foreground-secondary">
                  {topic.description}
                </p>

                <ArticleLinkList
                  slugs={topic.articleSlugs}
                  className="mt-3 divide-y divide-border-subtle border-y border-border-subtle"
                />

                <a
                  href={`#articles-${topic.id}`}
                  className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-text underline-offset-4 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  View all articles
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </a>
              </article>
            ))}
          </div>

          {/* Complete index the directory's "View all articles" links land on. */}
          <div id="all-articles" className="mt-14 border-t border-border pt-8">
            <h3 className={SECTION_HEADING_CLASS}>All articles</h3>
            <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {HELP_CENTER_TOPICS.map((topic) => (
                <section key={topic.id} id={`articles-${topic.id}`} aria-label={topic.title}>
                  <p className="text-[12px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
                    {topic.title}
                  </p>
                  <ArticleLinkList
                    slugs={topic.allArticleSlugs}
                    className="mt-2 divide-y divide-border-subtle border-t border-border-subtle"
                  />
                </section>
              ))}
            </div>
          </div>
        </PublicContainer>
      </section>

      {/* 04 — Quick answers */}
      <section
        aria-labelledby="quick-answers-heading"
        className="border-t border-border-subtle bg-background py-14 md:py-16"
      >
        <PublicContainer>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="quick-answers-heading" className={SECTION_HEADING_CLASS}>
                Quick answers
              </h2>
              <p className={SECTION_LEDE_CLASS}>Short answers to the questions we hear most.</p>
            </div>

            <Link
              to="/"
              hash="faq"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-text underline-offset-4 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              View all FAQs
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <ul className="mt-7 max-w-[760px] divide-y divide-border-subtle border-y border-border-subtle">
            {HELP_QUICK_ANSWERS.map((answer) => (
              <li key={answer.question}>
                <AnswerRow question={answer.question} destination={answer.destination} />
              </li>
            ))}
          </ul>
        </PublicContainer>
      </section>

      {/* 05 — Still need help? */}
      <section
        aria-labelledby="help-support-heading"
        className="border-t border-border-subtle bg-surface-subtle py-14 md:py-16"
      >
        <PublicContainer>
          <div className="max-w-[640px]">
            <h2 id="help-support-heading" className={SECTION_HEADING_CLASS}>
              Still need help?
            </h2>
            <p className={SECTION_LEDE_CLASS}>Get in touch if you couldn't find the answer.</p>

            <ul className="mt-7 divide-y divide-border-subtle border-y border-border-subtle">
              <li>
                <Link
                  to="/contact"
                  className="group flex items-center justify-between gap-6 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium text-foreground transition-colors group-hover:text-accent-text">
                      Contact support
                    </span>
                    <span className="mt-1 block text-[13px] leading-[1.5] text-foreground-secondary">
                      Questions about your account, projects, or billing.
                    </span>
                  </span>
                  <ArrowRight
                    className="size-4 shrink-0 text-foreground-muted transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none"
                    aria-hidden="true"
                  />
                </Link>
              </li>
              <li>
                <Link
                  to="/contact"
                  search={{ topic: 'technical' }}
                  className="group flex items-center justify-between gap-6 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium text-foreground transition-colors group-hover:text-accent-text">
                      Report an issue
                    </span>
                    <span className="mt-1 block text-[13px] leading-[1.5] text-foreground-secondary">
                      Let us know if something isn't working.
                    </span>
                  </span>
                  <ArrowRight
                    className="size-4 shrink-0 text-foreground-muted transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            </ul>
          </div>
        </PublicContainer>
      </section>
    </div>
  )
}
