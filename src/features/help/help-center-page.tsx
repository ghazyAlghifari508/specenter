import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import {
  ContactEnvelopeArtwork,
  HelpTopicArtwork,
  IssueReportArtwork,
} from '@/features/help/components/help-center-artwork'
import { HelpGuidePreview } from '@/features/help/components/help-guide-previews'
import { HelpSearch } from '@/features/help/components/help-search'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { FaqSectionLayout } from '@/components/ui/faq-section-layout'
import {
  HELP_CENTER_GUIDES,
  HELP_CENTER_SHORTCUTS,
  HELP_CENTER_TOPICS,
  resolveHelpArticles,
} from '@/features/help/content/help-center-content'
import { findHelpArticleBySlug } from '@/features/help/content/article-catalog'

const SECTION_HEADING_CLASS =
  'text-[24px] font-normal leading-[1.25] tracking-[-0.02em] text-foreground md:text-[28px]'

const SECTION_LEDE_CLASS = 'mt-2 text-[15px] leading-[1.6] text-foreground-secondary'

const HELP_FAQ_ITEMS = [
  {
    id: 'project-limits',
    question: 'How many projects can I create?',
    answer:
      'Free includes one project, Starter includes up to three, and Pro and Max include unlimited projects. AI generation remains subject to your credit allowance.',
  },
  {
    id: 'out-of-ai-credits',
    question: 'What happens when I run out of AI credits?',
    answer:
      'You can still access, edit, and export your existing plans. Pro and Max subscribers can purchase additional credits.',
  },
  {
    id: 'ai-agent-implementation',
    question: 'Which plans include AI Agent implementation?',
    answer:
      'Implement with AI Agent is available on Pro and Max. Free and Starter users can still export their plans as Markdown.',
  },
  {
    id: 'edit-generated-documents',
    question: 'Can I edit my generated documents?',
    answer: 'Yes. You can manually edit your planning documents without consuming AI credits.',
  },
  {
    id: 'export-project-plan',
    question: 'How do I export my project plan?',
    answer:
      'Use the existing export option in your project workspace to export your planning documents as Markdown.',
  },
  {
    id: 'external-coding-agents',
    question: 'Does Specenter include Claude Code or Codex?',
    answer:
      'No. Access to external coding agents is separate and may require its own subscription or API credits.',
  },
] as const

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

/**
 * Full public Help Center homepage (`04 · Help Center`), R25 editorial layout:
 * search hero, three sequential basics, a topic directory, the shared FAQ
 * accordion, and a connected support action panel. Search survives theme toggles.
 */
export function HelpCenterPage() {
  const [searchQuery, setSearchQuery] = useState('')

  return (
    <div>
      {/* 01 — Help Center hero */}
      <section aria-labelledby="help-center-heading" className="border-b border-border-subtle">
        <PublicContainer>
          <div className="mx-auto max-w-[640px] py-12 text-center md:py-14 lg:py-16">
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
              className="mt-5 flex flex-wrap items-center justify-center gap-2"
            >
              {HELP_CENTER_SHORTCUTS.map((shortcut) => {
                const className =
                  'inline-flex rounded-full border border-border-subtle bg-surface-subtle px-3 py-1.5 text-[12px] leading-[18px] text-foreground-secondary transition-colors hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]'
                return shortcut.destination.kind === 'article' ? (
                  <Link
                    key={shortcut.label}
                    to="/help/$slug"
                    params={{ slug: shortcut.destination.slug }}
                    className={className}
                  >
                    {shortcut.label}
                  </Link>
                ) : (
                  <Link
                    key={shortcut.label}
                    to="/contact"
                    search={{ topic: shortcut.destination.topic }}
                    className={className}
                  >
                    {shortcut.label}
                  </Link>
                )
              })}
            </nav>
          </div>
        </PublicContainer>
      </section>

      {/* 02 — Start with the basics */}
      <section
        aria-labelledby="help-basics-heading"
        className="border-t border-border-subtle py-14 md:py-16"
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
        className="border-t border-border-subtle py-14 md:py-16"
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

      {/* 04 — Frequently asked questions */}
      <FaqSectionLayout
        labelledBy="help-faq-heading"
        className="border-t border-border-subtle py-14 md:py-16 lg:py-20"
        gridClassName="grid grid-cols-1 gap-10 lg:grid-cols-[380px_1fr] lg:gap-16"
        heading="Frequently asked questions"
        headingClassName="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px]"
        description="Common questions about using Specenter."
        action={
          <Link
            to="/"
            hash="faq"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground transition-colors hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <span>View all FAQs</span>
            <ArrowRight className="size-3.5 text-foreground-secondary" aria-hidden="true" />
          </Link>
        }
      >
        <Accordion defaultValue={[HELP_FAQ_ITEMS[0].id]} className="border-t border-border-subtle">
          {HELP_FAQ_ITEMS.map((item) => (
            <AccordionItem key={item.id} value={item.id}>
              <AccordionTrigger>{item.question}</AccordionTrigger>
              <AccordionContent>{item.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </FaqSectionLayout>

      {/* 05 — Still need help? */}
      <section
        aria-labelledby="help-support-heading"
        className="border-t border-border-subtle py-14 md:py-16"
      >
        <PublicContainer>
          <div>
            <div className="text-center">
              <h2 id="help-support-heading" className={SECTION_HEADING_CLASS}>
                Still need help?
              </h2>
              <p className={SECTION_LEDE_CLASS}>Can't find the answer you're looking for?</p>
            </div>

            <div
              data-testid="help-support-actions"
              className="mt-7 grid grid-cols-1 overflow-hidden rounded-[12px] border border-border bg-surface md:grid-cols-2 md:divide-x md:divide-border"
            >
              <article className="flex flex-col items-start p-5 sm:p-6">
                <ContactEnvelopeArtwork />
                <h3 className="mt-4 text-[16px] font-medium text-foreground">Contact support</h3>
                <p className="mt-1 text-[13px] leading-[1.5] text-foreground-secondary">
                  Get help with your account, projects, or billing.
                </p>
                <Link
                  to="/contact"
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-[6px] border border-border px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Contact us <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </article>
              <article className="flex flex-col items-start border-t border-border p-5 sm:p-6 md:border-t-0">
                <IssueReportArtwork />
                <h3 className="mt-4 text-[16px] font-medium text-foreground">Report an issue</h3>
                <p className="mt-1 text-[13px] leading-[1.5] text-foreground-secondary">
                  Tell us if something isn't working as expected.
                </p>
                <Link
                  to="/contact"
                  search={{ topic: 'technical' }}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-[6px] border border-border px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Report an issue <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </article>
            </div>
          </div>
        </PublicContainer>
      </section>
    </div>
  )
}
