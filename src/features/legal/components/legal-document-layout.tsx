import { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import {
  LEGAL_CONTACT_SECTION_HEADING,
  LEGAL_CONTACT_SECTION_ID,
  type LegalDocument,
} from '@/features/legal/content/legal-types'
import { LegalNavigation, MobileLegalNavigation } from './legal-navigation'
import {
  getDocumentTocItems,
  LegalDesktopTableOfContents,
  LegalInlineTableOfContents,
  useActiveLegalSection,
} from './legal-table-of-contents'

export interface LegalDocumentLayoutProps {
  document: LegalDocument
}

/**
 * Shared legal document template (`10 · Legal` / `21569` Light, `40159` Dark).
 * Renders one layout across `/privacy`, `/terms`, and `/refund`:
 * - Desktop (`lg+`, 1200px): 200px left nav | 704px reading column | 200px sticky TOC
 * - Tablet (`md`, 688px): 200px sticky left nav | 456px reading column + inline collapsible TOC
 * - Mobile (`< md`, fluid): document dropdown + collapsible inline TOC + reading column
 */
export function LegalDocumentLayout({ document }: LegalDocumentLayoutProps) {
  return <LegalDocumentView key={document.id} document={document} />
}

function LegalDocumentView({ document }: LegalDocumentLayoutProps) {
  const tocItems = useMemo(() => getDocumentTocItems(document), [document])
  const { activeSectionId, selectSection } = useActiveLegalSection(tocItems)

  return (
    <div className="bg-background py-8 md:py-11 lg:pt-14 lg:pb-22">
      <PublicContainer innerClassName="max-w-[1200px]">
        {/* LG02 — Legal Document Header */}
        <header className="border-b border-border pb-5 md:pb-6">
          <h1 className="text-[30px] font-normal leading-[1.15] tracking-[-0.02em] text-foreground md:text-[36px] lg:text-[46px] lg:leading-[52px]">
            {document.title}
          </h1>
          <p className="mt-2.5 text-[12px] leading-[18px] text-foreground-muted md:text-[13px]">
            {document.updatedAtLabel}
          </p>
        </header>

        {/* Mobile Document Selector & Collapsible TOC (`350px` / fluid stack) */}
        <div className="mt-5 space-y-2.5 md:hidden">
          <MobileLegalNavigation activeDocument={document} />
          <LegalInlineTableOfContents
            items={tocItems}
            activeSectionId={activeSectionId}
            onSelectSection={selectSection}
          />
        </div>

        {/* Tablet Two-Column / Desktop Three-Column Reading Area */}
        <div className="mt-6 md:mt-7 md:flex md:items-start md:gap-8 lg:mt-10 lg:grid lg:grid-cols-[200px_minmax(0,704px)_200px] lg:justify-between lg:gap-12">
          <LegalNavigation activeDocumentId={document.id} />

          {/* Main Legal Document Content */}
          <div className="min-w-0 flex-1">
            {/* Tablet inline collapsible TOC */}
            <div className="mb-6 hidden md:block lg:hidden">
              <LegalInlineTableOfContents
                items={tocItems}
                activeSectionId={activeSectionId}
                onSelectSection={selectSection}
              />
            </div>

            <article aria-label={document.title} className="space-y-7 md:space-y-9">
              {document.sections.map((section, index) => (
                <section
                  key={section.id}
                  aria-labelledby={section.id}
                  className={index > 0 ? 'border-t border-border pt-[21px] md:pt-6' : undefined}
                >
                  <h2
                    id={section.id}
                    className="scroll-mt-24 text-[20px] font-medium leading-[26px] tracking-[-0.01em] text-foreground md:text-[22px] md:leading-[28px]"
                  >
                    {section.heading}
                  </h2>

                  <div className="mt-3 space-y-3">
                    {section.blocks.map((block, blockIndex) => {
                      if (block.type === 'subheading') {
                        return (
                          <h3
                            key={`${section.id}-sub-${blockIndex}`}
                            className="pt-0.5 text-[16px] font-medium leading-[24px] text-foreground"
                          >
                            {block.text}
                          </h3>
                        )
                      }

                      if (block.type === 'unordered-list') {
                        return (
                          <ul
                            key={`${section.id}-ul-${blockIndex}`}
                            className="list-disc space-y-1.5 pl-6 text-[15px] leading-[25px] text-foreground-secondary"
                          >
                            {block.items.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                        )
                      }

                      if (block.type === 'ordered-list') {
                        return (
                          <ol
                            key={`${section.id}-ol-${blockIndex}`}
                            className="list-decimal space-y-1.5 pl-6 text-[15px] leading-[25px] text-foreground-secondary"
                          >
                            {block.items.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ol>
                        )
                      }

                      return (
                        <p
                          key={`${section.id}-p-${blockIndex}`}
                          className="text-[15px] leading-[26px] text-foreground-secondary"
                        >
                          {block.text}
                        </p>
                      )
                    })}
                  </div>
                </section>
              ))}

              {/* LG06 — Unnumbered Document Contact Information */}
              <section
                aria-labelledby={LEGAL_CONTACT_SECTION_ID}
                className="border-t border-border pt-[25px] md:pt-7"
              >
                <h2
                  id={LEGAL_CONTACT_SECTION_ID}
                  className="scroll-mt-24 text-[20px] font-medium leading-[26px] tracking-[-0.01em] text-foreground md:text-[22px] md:leading-[28px]"
                >
                  {LEGAL_CONTACT_SECTION_HEADING}
                </h2>
                <p className="mt-2.5 text-[15px] leading-[25px] text-foreground-secondary">
                  {document.contactPrompt}
                </p>
                <div className="mt-2.5">
                  <Link
                    to="/contact"
                    search={document.contactTopic ? { topic: document.contactTopic } : undefined}
                    className="inline-flex items-center gap-1.5 rounded-[4px] py-0.5 text-[14px] font-medium leading-[20px] text-accent-text transition-colors hover:text-accent-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-accent-text dark:hover:text-accent-text"
                  >
                    <span>Contact support</span>
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
                <p className="mt-4 text-[12px] leading-[18px] text-foreground-muted">
                  Provisional prototype draft — subject to formal legal review before release.
                </p>
              </section>
            </article>
          </div>

          {/* Right Sticky Table of Contents (`lg+`) */}
          <LegalDesktopTableOfContents
            items={tocItems}
            activeSectionId={activeSectionId}
            onSelectSection={selectSection}
          />
        </div>
      </PublicContainer>
    </div>
  )
}
