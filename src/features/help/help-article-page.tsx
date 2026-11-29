import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, Info } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { ArticleFeedback } from '@/features/help/components/article-feedback'
import { DocumentationSidebar } from '@/features/help/components/documentation-sidebar'
import { HelpArticleIllustration } from '@/features/help/components/fintrack-illustrations'
import { MobileArticleNavigation } from '@/features/help/components/mobile-article-navigation'
import {
  DesktopTableOfContents,
  InlineTableOfContents,
} from '@/features/help/components/table-of-contents'
import { getHelpArticleDocument } from '@/features/help/content/article-bodies'
import {
  findHelpArticleBySlug,
  getHelpTopicById,
  getNextArticle,
  getPreviousArticle,
} from '@/features/help/content/article-catalog'

export interface HelpArticlePageProps {
  slug: string
}

/**
 * Reusable Help Article documentation layout (`05 · Help Article`: Desktop 3-col, Tablet 2-col + inline TOC, Mobile disclosure + inline TOC).
 */
export function HelpArticlePage({ slug }: HelpArticlePageProps) {
  const article = findHelpArticleBySlug(slug)

  if (!article) {
    return (
      <section aria-labelledby="help-not-found-heading" className="bg-background py-16 md:py-24">
        <PublicContainer>
          <div className="mx-auto max-w-[540px] rounded-[12px] border border-border bg-surface p-8 text-center">
            <h1
              id="help-not-found-heading"
              className="text-[24px] font-normal leading-[1.25] tracking-[-0.02em] text-foreground"
            >
              Article not found
            </h1>
            <p className="mt-2.5 text-[15px] leading-[1.55] text-foreground-secondary">
              The help guide you requested does not match an article in the Help Center.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link to="/help" className={getButtonClassName({ variant: 'primary', size: 'md' })}>
                Browse Help Center
              </Link>
              <Link
                to="/contact"
                className={getButtonClassName({ variant: 'secondary', size: 'md' })}
              >
                Contact support
              </Link>
            </div>
          </div>
        </PublicContainer>
      </section>
    )
  }

  const topic = getHelpTopicById(article.topicId)
  const document = getHelpArticleDocument(article.id)
  const previousArticle = getPreviousArticle(article.id)
  const nextArticle = getNextArticle(article.id)

  return (
    <div className="bg-background py-8 md:py-12">
      <PublicContainer>
        <div className="flex flex-col md:flex-row md:items-start md:gap-8 lg:grid lg:grid-cols-[236px_minmax(0,1fr)_184px] lg:gap-10">
          {/* Left Sticky Sidebar (Desktop 236px / Tablet 200px) */}
          <DocumentationSidebar activeArticle={article} />

          {/* Main Reading Column */}
          <div className="min-w-0 flex-1">
            <div className="mx-auto max-w-[716px]">
              {/* Mobile inline article navigation (`Browse articles`) */}
              <MobileArticleNavigation activeArticle={article} />

              {/* HA03 — Article Header */}
              <header className="border-b border-border pb-6">
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[13px]">
                  <Link
                    to="/help"
                    className="text-foreground-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    Help center
                  </Link>
                  <span aria-hidden="true" className="text-foreground-muted">
                    /
                  </span>
                  <span className="font-medium text-foreground-secondary">{topic.title}</span>
                </nav>

                <h1 className="mt-4 text-[28px] font-normal leading-[1.2] tracking-[-0.025em] text-foreground md:text-[34px] lg:text-[36px]">
                  {article.title}
                </h1>
                <p className="mt-2.5 text-[16px] leading-[1.55] text-foreground-secondary md:text-[17px]">
                  {article.description}
                </p>
              </header>

              {/* Inline collapsible TOC on Tablet and Mobile */}
              <InlineTableOfContents key={`inline-${article.id}`} sections={document.sections} />

              {/* HA04 — Article Body */}
              <article className="mt-8 space-y-8">
                {document.sections.map((section) => (
                  <section key={section.id} aria-labelledby={section.id}>
                    <h2
                      id={section.id}
                      className="scroll-mt-24 text-[21px] font-medium leading-[1.3] tracking-[-0.015em] text-foreground md:text-[22px]"
                    >
                      {section.heading}
                    </h2>

                    {section.paragraphs?.map((paragraph) => (
                      <p
                        key={paragraph}
                        className="mt-3 text-[15px] leading-[1.7] text-foreground-secondary md:text-[16px]"
                      >
                        {paragraph}
                      </p>
                    ))}

                    {section.bullets && section.bullets.length > 0 ? (
                      <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-[1.65] text-foreground-secondary md:text-[16px]">
                        {section.bullets.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    ) : null}

                    {section.orderedItems && section.orderedItems.length > 0 ? (
                      <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-[1.65] text-foreground-secondary md:text-[16px]">
                        {section.orderedItems.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ol>
                    ) : null}

                    {section.illustration ? (
                      <HelpArticleIllustration kind={section.illustration} />
                    ) : null}

                    {section.callout ? (
                      <div className="mt-5 flex items-start gap-3 rounded-[8px] border border-[var(--accent)] bg-[#DFF5FD] px-4 py-3.5 text-[14px] leading-[1.5] text-[#062B36] dark:bg-[#0D2C36] dark:text-[#67D8F7]">
                        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        <p>{section.callout}</p>
                      </div>
                    ) : null}
                  </section>
                ))}

                {document.status === 'unavailable' ? (
                  <div className="flex flex-wrap gap-3 pt-2">
                    <Link
                      to="/pricing"
                      className={getButtonClassName({ variant: 'secondary', size: 'sm' })}
                    >
                      View Plans &amp; Pricing
                    </Link>
                    <Link
                      to="/contact"
                      className={getButtonClassName({ variant: 'secondary', size: 'sm' })}
                    >
                      Contact support
                    </Link>
                  </div>
                ) : null}
              </article>

              {/* Interactive Article Feedback */}
              <ArticleFeedback articleId={article.id} />

              {/* HA08 — Previous / Next Article Navigation */}
              {previousArticle || nextArticle ? (
                <nav
                  aria-label="Article navigation"
                  className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2"
                >
                  {previousArticle ? (
                    <Link
                      to="/help/$slug"
                      params={{ slug: previousArticle.slug }}
                      className="group flex flex-col justify-between rounded-[8px] border border-border bg-surface p-4 text-left transition-colors hover:bg-[#F5F4F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:hover:bg-[#202020]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[12px] text-foreground-muted">
                        <ArrowLeft className="size-3.5" aria-hidden="true" />
                        <span>Previous article</span>
                      </span>
                      <span className="mt-1.5 text-[15px] font-medium text-foreground group-hover:text-[#088BB2] dark:group-hover:text-[#67D8F7]">
                        {previousArticle.title}
                      </span>
                    </Link>
                  ) : null}

                  {nextArticle ? (
                    <Link
                      to="/help/$slug"
                      params={{ slug: nextArticle.slug }}
                      className="group flex flex-col justify-between rounded-[8px] border border-border bg-surface p-4 text-left transition-colors hover:bg-[#F5F4F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:hover:bg-[#202020]"
                    >
                      <span className="inline-flex items-center justify-between gap-1.5 text-[12px] text-foreground-muted">
                        <span>Next article</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </span>
                      <span className="mt-1.5 text-[15px] font-medium text-foreground group-hover:text-[#088BB2] dark:group-hover:text-[#67D8F7]">
                        {nextArticle.title}
                      </span>
                    </Link>
                  ) : null}
                </nav>
              ) : null}
            </div>
          </div>

          {/* Right Sticky TOC (`On this page`, Desktop only) */}
          <DesktopTableOfContents key={`toc-${article.id}`} sections={document.sections} />
        </div>
      </PublicContainer>
    </div>
  )
}
