import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { ArticleSectionBlock } from '@/features/help/content/article-bodies'
import { cn } from '@/lib/cn'

export interface TableOfContentsProps {
  sections: readonly ArticleSectionBlock[]
}

/**
 * Right-rail Desktop TOC (`16525`, `184px` sticky) and inline Tablet/Mobile collapsible TOC (`16696`, `16900`).
 * Generated strictly from article sections and synchronizes active section cleanly without polluting history.
 */
export function DesktopTableOfContents({ sections }: TableOfContentsProps) {
  const [activeId, setActiveId] = useState<string>(() => sections[0]?.id ?? '')

  // Reset active section when switching articles cleanly using render key from parent or effect-free derive
  const resolvedActiveId = sections.some((s) => s.id === activeId)
    ? activeId
    : (sections[0]?.id ?? '')

  useEffect(() => {
    if (
      sections.length === 0 ||
      typeof window === 'undefined' ||
      typeof window.IntersectionObserver !== 'function'
    ) {
      return
    }

    const headingElements = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el !== null)

    if (headingElements.length === 0) {
      return
    }

    const observer = new IntersectionObserver(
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

    for (const el of headingElements) {
      observer.observe(el)
    }

    return () => observer.disconnect()
  }, [sections])

  if (sections.length === 0) {
    return null
  }

  return (
    <aside
      aria-label="On this page"
      className="hidden lg:sticky lg:top-24 lg:block lg:w-[184px] lg:shrink-0 lg:self-start"
    >
      <p className="text-[12px] font-medium text-foreground">On this page</p>
      <ul className="mt-3 space-y-1 border-l border-border">
        {sections.map((section) => {
          const isActive = section.id === resolvedActiveId
          return (
            <li key={section.id} className="-ml-px">
              <a
                href={`#${section.id}`}
                aria-current={isActive ? 'location' : undefined}
                onClick={() => setActiveId(section.id)}
                className={cn(
                  'block border-l-2 py-1 pl-3 text-[13px] leading-[1.4] transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                  isActive
                    ? 'border-[var(--accent)] font-medium text-[#088BB2] dark:text-[#67D8F7]'
                    : 'border-transparent text-foreground-secondary hover:border-foreground hover:text-foreground',
                )}
              >
                {section.tocLabel}
              </a>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}

/**
 * Inline collapsible "On this page" disclosure for Tablet & Mobile (`16696`, `16900`).
 */
export function InlineTableOfContents({ sections }: TableOfContentsProps) {
  const [isOpen, setIsOpen] = useState(false)

  if (sections.length <= 1) {
    return null
  }

  return (
    <div className="mt-6 rounded-[8px] border border-border bg-surface lg:hidden">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-[13px] font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <span>On this page</span>
        {isOpen ? (
          <ChevronDown className="size-4 text-foreground-secondary" aria-hidden="true" />
        ) : (
          <ChevronRight className="size-4 text-foreground-secondary" aria-hidden="true" />
        )}
      </button>

      {isOpen ? (
        <ul className="space-y-1 border-t border-border-subtle px-4 py-3">
          {sections.map((section) => (
            <li key={`inline-${section.id}`}>
              <a
                href={`#${section.id}`}
                onClick={() => setIsOpen(false)}
                className="block py-1 text-[13px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {section.tocLabel}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
