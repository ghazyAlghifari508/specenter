import { cn } from '@/lib/cn'
import type { ExtractedTocHeading } from '../domain/document-identity'

export interface PrdTableOfContentsProps {
  headings: readonly ExtractedTocHeading[]
  activeSectionId: string | null
  onSelectSection: (sectionId: string) => void
}

export function PrdTableOfContents({
  headings,
  activeSectionId,
  onSelectSection,
}: PrdTableOfContentsProps) {
  if (headings.length === 0) {
    return (
      <p className="px-2 py-4 text-[12px] text-foreground-muted">
        Add headings to build your outline.
      </p>
    )
  }

  return (
    <nav aria-label="On this page" className="space-y-0.5">
      {headings.map((item) => {
        const isActive = item.sectionId === activeSectionId
        return (
          <button
            key={item.sectionId}
            type="button"
            onClick={() => onSelectSection(item.sectionId)}
            className={cn(
              'flex w-full items-center rounded-[6px] py-1.5 pr-2 text-left text-[12px] leading-[17px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
              item.level === 3 ? 'pl-5' : item.level >= 4 ? 'pl-8' : 'pl-2.5',
              isActive
                ? 'bg-surface-hover font-medium text-foreground'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <span className="truncate">{item.text}</span>
          </button>
        )
      })}
    </nav>
  )
}
