import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import {
  extractTopLevelSectionHeadings,
  resolveTopLevelSectionId,
  type ExtractedTocHeading,
} from '../domain/document-identity'

export interface PrdTableOfContentsProps {
  headings: readonly ExtractedTocHeading[]
  activeSectionId: string | null
  onSelectSection: (sectionId: string) => void
  className?: string
  emptyMessage?: string
}

/**
 * Flat, top-level document navigation: no numbering, no subsections, no
 * expand/collapse affordances, and no independent panel surface.
 */
export function PrdTableOfContents({
  headings,
  activeSectionId,
  onSelectSection,
  className,
  emptyMessage = 'Add headings to build your outline.',
}: PrdTableOfContentsProps) {
  const sections = useMemo(() => extractTopLevelSectionHeadings(headings), [headings])
  const activeId = useMemo(
    () => resolveTopLevelSectionId(headings, activeSectionId) ?? sections[0]?.sectionId,
    [activeSectionId, headings, sections],
  )

  if (sections.length === 0) {
    return (
      <p className={cn('px-1 py-2 text-[13px] leading-[21px] text-foreground-muted', className)}>
        {emptyMessage}
      </p>
    )
  }

  return (
    <nav aria-label="On this page" className={cn('min-w-0', className)}>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-px bg-border"
        />
        <ul>
          {sections.map((section) => {
            const isActive = section.sectionId === activeId
            return (
              <li key={section.sectionId} className="min-w-0">
                <button
                  type="button"
                  aria-current={isActive ? 'location' : undefined}
                  onClick={() => onSelectSection(section.sectionId)}
                  className={cn(
                    'relative block w-full py-[10px] pr-1 pl-[17px] text-left text-[14px] leading-[22px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                    isActive
                      ? 'font-medium text-foreground'
                      : 'text-foreground-secondary hover:text-foreground',
                  )}
                >
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-0 h-full w-[2px] bg-foreground"
                    />
                  ) : null}
                  <span className="block min-w-0 break-words">{section.label}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}

/**
 * Compact section control for narrow workspace widths, where the inline
 * outline column is not rendered.
 */
export function PrdOutlinePicker({
  headings,
  activeSectionId,
  onSelectSection,
  className,
}: Omit<PrdTableOfContentsProps, 'emptyMessage'>) {
  const [open, setOpen] = useState(false)
  const sections = useMemo(() => extractTopLevelSectionHeadings(headings), [headings])
  const activeId = useMemo(
    () => resolveTopLevelSectionId(headings, activeSectionId) ?? sections[0]?.sectionId,
    [activeSectionId, headings, sections],
  )

  if (sections.length === 0) {
    return null
  }

  const current = sections.find((section) => section.sectionId === activeId) ?? sections[0]!

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        aria-label="Choose document section"
        className={cn(
          'inline-flex h-9 w-full min-w-0 items-center justify-between gap-3 rounded-[7px] border border-border bg-surface-subtle px-3 text-left text-[14px] leading-5 font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent',
          className,
        )}
      >
        <span className="min-w-0 truncate">{current.label}</span>
        <ChevronDown
          className={cn(
            'size-3.5 shrink-0 text-foreground-muted transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </PopoverTrigger>
      <PopoverContent
        data-testid="mobile-toc-popup"
        side="bottom"
        align="start"
        sideOffset={4}
        className="max-h-[60vh] w-[calc(100vw-2rem)] overflow-y-auto p-1.5 sm:w-[min(340px,calc(100vw-2rem))]"
      >
        <nav aria-label="On this page">
          <ul className="space-y-0.5">
            {sections.map((section) => {
              const isActive = section.sectionId === activeId
              return (
                <li key={section.sectionId} className="min-w-0">
                  <button
                    type="button"
                    aria-current={isActive ? 'location' : undefined}
                    onClick={() => {
                      onSelectSection(section.sectionId)
                      setOpen(false)
                    }}
                    className={cn(
                      'block w-full rounded-[6px] px-2.5 py-2 text-left text-[14px] leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                      isActive
                        ? 'font-medium text-foreground'
                        : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
                    )}
                  >
                    <span className="block min-w-0 break-words">{section.label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
      </PopoverContent>
    </Popover>
  )
}
