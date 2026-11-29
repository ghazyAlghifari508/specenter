import { useEffect, useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import {
  LEGAL_CONTACT_SECTION_HEADING,
  LEGAL_CONTACT_SECTION_ID,
  type LegalDocument,
} from '@/features/legal/content/legal-types'
import { cn } from '@/lib/cn'

export interface LegalTocItem {
  id: string
  label: string
}

export function getDocumentTocItems(document: LegalDocument): readonly LegalTocItem[] {
  return [
    ...document.sections.map((section) => ({
      id: section.id,
      label: section.tocLabel,
    })),
    {
      id: LEGAL_CONTACT_SECTION_ID,
      label: LEGAL_CONTACT_SECTION_HEADING,
    },
  ]
}

/**
 * Single coordinated observer + bottom-of-page scroll check for active legal TOC highlighting.
 * Prevents competing desktop/inline observers and never writes extra browser history entries.
 */
export function useActiveLegalSection(tocItems: readonly LegalTocItem[]) {
  const [activeId, setActiveId] = useState<string>(() => tocItems[0]?.id ?? '')

  const resolvedActiveId = tocItems.some((item) => item.id === activeId)
    ? activeId
    : (tocItems[0]?.id ?? '')

  useEffect(() => {
    if (tocItems.length === 0 || typeof window === 'undefined') {
      return
    }

    const syncFromHash = () => {
      const hash = window.location.hash.replace(/^#/, '')
      if (hash && tocItems.some((item) => item.id === hash)) {
        setActiveId(hash)
      }
    }

    const frameId = window.requestAnimationFrame(syncFromHash)

    let observer: IntersectionObserver | null = null
    if (typeof window.IntersectionObserver === 'function') {
      const elements = tocItems
        .map((item) => document.getElementById(item.id))
        .filter((el): el is HTMLElement => el !== null)

      if (elements.length > 0) {
        observer = new IntersectionObserver(
          (entries) => {
            const visible = entries.find((entry) => entry.isIntersecting)
            if (visible?.target.id) {
              setActiveId(visible.target.id)
            }
          },
          {
            rootMargin: '-96px 0px -65% 0px',
            threshold: 0.1,
          },
        )

        for (const el of elements) {
          observer.observe(el)
        }
      }
    }

    const handleScrollEndCheck = () => {
      const scrollBottom = window.scrollY + window.innerHeight
      const docHeight = document.documentElement.scrollHeight
      if (docHeight > 0 && scrollBottom >= docHeight - 24) {
        const lastItem = tocItems[tocItems.length - 1]
        if (lastItem) {
          setActiveId(lastItem.id)
        }
      }
    }

    window.addEventListener('hashchange', syncFromHash)
    window.addEventListener('scroll', handleScrollEndCheck, { passive: true })

    return () => {
      window.cancelAnimationFrame(frameId)
      observer?.disconnect()
      window.removeEventListener('hashchange', syncFromHash)
      window.removeEventListener('scroll', handleScrollEndCheck)
    }
  }, [tocItems])

  return {
    activeSectionId: resolvedActiveId,
    selectSection: setActiveId,
  }
}

export interface LegalDesktopTableOfContentsProps {
  items: readonly LegalTocItem[]
  activeSectionId: string
  onSelectSection: (id: string) => void
}

/**
 * Sticky Desktop right Table of Contents (`LG05 — Right Table of Contents`, `200px`).
 * Visible at `lg+` (`1024px+`); Tablet and Mobile render `LegalInlineTableOfContents`.
 */
export function LegalDesktopTableOfContents({
  items,
  activeSectionId,
  onSelectSection,
}: LegalDesktopTableOfContentsProps) {
  if (items.length === 0) {
    return null
  }

  return (
    <aside
      aria-label="On this page"
      className="hidden lg:sticky lg:top-24 lg:block lg:w-[200px] lg:shrink-0 lg:self-start"
    >
      <p className="text-[12px] font-medium leading-[18px] text-foreground-muted">On this page</p>
      <ul className="mt-2.5 border-l border-border">
        {items.map((item) => {
          const isActive = item.id === activeSectionId
          return (
            <li key={item.id} className="-ml-px">
              <a
                href={`#${item.id}`}
                aria-current={isActive ? 'location' : undefined}
                onClick={() => onSelectSection(item.id)}
                className={cn(
                  'block border-l-2 py-[5px] pl-3 text-[13px] leading-[18px] transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                  isActive
                    ? 'border-[var(--accent)] font-medium text-[#088BB2] dark:text-[#67D8F7]'
                    : 'border-transparent text-foreground-secondary hover:border-foreground/30 hover:text-foreground',
                )}
              >
                {item.label}
              </a>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}

export interface LegalInlineTableOfContentsProps {
  items: readonly LegalTocItem[]
  activeSectionId: string
  onSelectSection: (id: string) => void
}

/**
 * Inline expandable Table of Contents for Tablet (`456px`) and Mobile (`350px` / fluid).
 * Hidden at `lg+` and closes cleanly after selecting a section without locking page scroll.
 */
export function LegalInlineTableOfContents({
  items,
  activeSectionId,
  onSelectSection,
}: LegalInlineTableOfContentsProps) {
  const [isOpen, setIsOpen] = useState(false)
  const panelId = useId()

  if (items.length === 0) {
    return null
  }

  return (
    <div className="rounded-[8px] border border-border bg-surface lg:hidden">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-3 px-[15px] py-[10px] text-left text-[14px] font-medium leading-[20px] transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
          isOpen ? 'text-foreground' : 'text-foreground-secondary hover:text-foreground',
        )}
      >
        <span>On this page</span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-foreground-secondary transition-transform duration-150',
            isOpen && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {isOpen ? (
        <nav id={panelId} aria-label="On this page" className="px-[15px] pb-[15px]">
          <div className="border-t border-border pt-2.5">
            <ul className="border-l border-border">
              {items.map((item) => {
                const isActive = item.id === activeSectionId
                return (
                  <li key={`inline-${item.id}`} className="-ml-px">
                    <a
                      href={`#${item.id}`}
                      aria-current={isActive ? 'location' : undefined}
                      onClick={() => {
                        onSelectSection(item.id)
                        setIsOpen(false)
                      }}
                      className={cn(
                        'block border-l-2 py-[5px] pl-3 text-[13px] leading-[18px] transition-colors',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                        isActive
                          ? 'border-[var(--accent)] font-medium text-[#088BB2] dark:text-[#67D8F7]'
                          : 'border-transparent text-foreground-secondary hover:text-foreground',
                      )}
                    >
                      {item.label}
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>
        </nav>
      ) : null}
    </div>
  )
}
