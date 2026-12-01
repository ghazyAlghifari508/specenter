import { useEffect, useId, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { LEGAL_DOCUMENTS } from '@/features/legal/content/legal-documents'
import type { LegalDocument, LegalDocumentId } from '@/features/legal/content/legal-types'
import { cn } from '@/lib/cn'

export interface LegalNavigationProps {
  activeDocumentId: LegalDocumentId
}

/**
 * Sticky left Legal documents rail (`LG03 — Left Legal Navigation`, `200px` on Tablet & Desktop).
 * Derives the active item directly from route-supplied `activeDocumentId`.
 */
export function LegalNavigation({ activeDocumentId }: LegalNavigationProps) {
  return (
    <aside
      aria-label="Legal documents navigation"
      className="hidden md:sticky md:top-24 md:block md:w-[200px] md:shrink-0 md:self-start"
    >
      <p className="px-3 text-[12px] font-medium leading-[18px] text-foreground-muted">
        Legal documents
      </p>
      <nav aria-label="Legal documents" className="mt-2">
        <ul className="space-y-1">
          {LEGAL_DOCUMENTS.map((doc) => {
            const isActive = doc.id === activeDocumentId
            return (
              <li key={doc.id}>
                <Link
                  to={doc.to}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'block rounded-[6px] px-3 py-2 text-[14px] leading-[20px] transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                    isActive
                      ? 'bg-accent-subtle font-medium text-accent-foreground bg-accent-subtle dark:text-accent-text'
                      : 'text-foreground-secondary hover:bg-[#161616]/[0.05] hover:text-foreground dark:hover:bg-[#161616]',
                  )}
                >
                  {doc.title}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}

export interface MobileLegalNavigationProps {
  activeDocument: LegalDocument
}

/**
 * Compact mobile document switcher (`20726` / `21756` Light, `40349` Dark).
 * Preserves true router `<Link>` navigation items, closes on selection/Escape/outside tap,
 * and avoids scroll locking or horizontal overflow.
 */
export function MobileLegalNavigation({ activeDocument }: MobileLegalNavigationProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [prevDocId, setPrevDocId] = useState<LegalDocumentId>(activeDocument.id)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuId = useId()

  // Close drawer deterministically when route document changes without effect-driven cascading state
  if (activeDocument.id !== prevDocId) {
    setPrevDocId(activeDocument.id)
    setIsOpen(false)
  }

  useEffect(() => {
    if (!isOpen) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [isOpen])

  return (
    <div ref={containerRef} className="relative md:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-label={`Legal document: ${activeDocument.title}`}
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-3 rounded-[8px] border bg-surface px-[15px] py-[10px] text-left text-[14px] font-medium leading-[20px] text-foreground transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
          isOpen ? 'border-[var(--accent)]' : 'border-border',
        )}
      >
        <span className="truncate">{activeDocument.title}</span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-foreground-secondary transition-transform duration-150',
            isOpen && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {isOpen ? (
        <nav
          id={menuId}
          aria-label="Select legal document"
          className="mt-1.5 w-full rounded-[8px] border border-border bg-surface p-[7px] dark:bg-[#242424]"
        >
          <ul className="space-y-0.5">
            {LEGAL_DOCUMENTS.map((doc) => {
              const isActive = doc.id === activeDocument.id
              return (
                <li key={`mobile-legal-${doc.id}`}>
                  <Link
                    to={doc.to}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setIsOpen(false)}
                    className={cn(
                      'block rounded-[6px] px-2.5 py-2 text-[14px] leading-[20px] transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                      isActive
                        ? 'bg-accent-subtle font-medium text-accent-foreground bg-accent-subtle dark:text-accent-text'
                        : 'text-foreground hover:bg-[#F7F6F5] dark:hover:bg-[#1C1C1C]',
                    )}
                  >
                    {doc.title}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  )
}
