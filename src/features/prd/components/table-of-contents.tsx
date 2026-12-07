import { ChevronDown, ChevronRight } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ExtractedTocHeading } from '../domain/document-identity'

export interface PrdTableOfContentsProps {
  headings: readonly ExtractedTocHeading[]
  activeSectionId: string | null
  onSelectSection: (sectionId: string) => void
}

interface OutlineNode {
  heading: ExtractedTocHeading
  children: OutlineNode[]
}

function buildOutlineTree(headings: readonly ExtractedTocHeading[]): OutlineNode[] {
  const roots: OutlineNode[] = []
  const ancestors: OutlineNode[] = []

  for (const heading of headings) {
    const node: OutlineNode = { heading, children: [] }
    while (
      ancestors.length > 0 &&
      ancestors[ancestors.length - 1]!.heading.level >= heading.level
    ) {
      ancestors.pop()
    }
    const parent = ancestors[ancestors.length - 1]
    if (parent) parent.children.push(node)
    else roots.push(node)
    ancestors.push(node)
  }

  return roots
}

function findParentSections(nodes: readonly OutlineNode[], targetId: string): string[] {
  for (const node of nodes) {
    if (node.heading.sectionId === targetId) return []
    const nestedParents = findParentSections(node.children, targetId)
    if (
      nestedParents.length > 0 ||
      node.children.some((child) => child.heading.sectionId === targetId)
    ) {
      return [node.heading.sectionId, ...nestedParents]
    }
  }
  return []
}

export function PrdTableOfContents({
  headings,
  activeSectionId,
  onSelectSection,
}: PrdTableOfContentsProps) {
  const tree = useMemo(() => buildOutlineTree(headings), [headings])
  const firstGroupId = tree.find((node) => node.children.length > 0)?.heading.sectionId
  const activeParents = useMemo(
    () => new Set(activeSectionId ? findParentSections(tree, activeSectionId) : []),
    [activeSectionId, tree],
  )
  const [expandedSections, setExpandedSections] = useState<Set<string>>(() => new Set())
  const [collapsedForActiveSection, setCollapsedForActiveSection] = useState<
    Map<string, string | null>
  >(() => new Map())
  const [hasUserToggled, setHasUserToggled] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const activeHeading = headings.find((heading) => heading.sectionId === activeSectionId)

  if (headings.length === 0) {
    return (
      <p className="px-2 py-4 text-[13px] text-foreground-muted">
        Add headings to build your outline.
      </p>
    )
  }

  function toggleSection(sectionId: string) {
    const isExpanded = isSectionExpanded(sectionId)
    setHasUserToggled(true)
    setExpandedSections((current) => {
      const next = new Set(current)
      if (isExpanded) next.delete(sectionId)
      else next.add(sectionId)
      return next
    })
    setCollapsedForActiveSection((current) => {
      const next = new Map(current)
      if (isExpanded) next.set(sectionId, activeSectionId)
      else next.delete(sectionId)
      return next
    })
  }

  function isSectionExpanded(sectionId: string): boolean {
    const wasCollapsedForActive = collapsedForActiveSection.get(sectionId) === activeSectionId
    return (
      !wasCollapsedForActive &&
      (expandedSections.has(sectionId) ||
        activeParents.has(sectionId) ||
        (!hasUserToggled && sectionId === firstGroupId))
    )
  }

  function renderNodes(
    nodes: readonly OutlineNode[],
    depth = 0,
    closeMobileMenuOnSelect = false,
  ): ReactNode {
    return nodes.map(({ heading, children }) => {
      const isActive = heading.sectionId === activeSectionId
      const hasChildren = children.length > 0
      const isExpanded = isSectionExpanded(heading.sectionId)
      return (
        <li key={heading.sectionId} className="min-w-0">
          <div
            role="group"
            aria-label={heading.text}
            className={cn(
              'flex min-w-0 items-center rounded-[6px] transition-colors',
              isActive ? 'bg-surface-subtle' : 'hover:bg-surface-hover',
            )}
          >
            <button
              type="button"
              aria-current={isActive ? 'location' : undefined}
              onClick={() => {
                onSelectSection(heading.sectionId)
                if (closeMobileMenuOnSelect) setMobileMenuOpen(false)
              }}
              style={{ paddingLeft: `${Math.min(depth, 4) * 12 + 10}px` }}
              className={cn(
                'min-w-0 flex-1 rounded-[5px] py-1.5 pr-1 text-left text-[14px] leading-[21px] focus-visible:outline-2 focus-visible:outline-accent',
                isActive
                  ? 'font-medium text-foreground'
                  : 'text-foreground-secondary hover:text-foreground',
              )}
            >
              <span className="block truncate">{heading.text}</span>
            </button>
            {hasChildren ? (
              <button
                type="button"
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${heading.text}`}
                aria-expanded={isExpanded}
                onClick={() => toggleSection(heading.sectionId)}
                className="mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded-[5px] text-foreground-muted hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              >
                {isExpanded ? (
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                )}
              </button>
            ) : (
              <span aria-hidden="true" className="mr-1 size-6 shrink-0" />
            )}
          </div>
          {hasChildren && isExpanded ? (
            <ul className="space-y-0.5">
              {renderNodes(children, depth + 1, closeMobileMenuOnSelect)}
            </ul>
          ) : null}
        </li>
      )
    })
  }

  return (
    <>
      <div className="xl:hidden">
        <Popover open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <PopoverTrigger
            type="button"
            aria-label="Choose document section"
            className="inline-flex h-9 w-full min-w-0 items-center justify-between gap-3 rounded-[7px] bg-surface-subtle px-3 text-left text-[14px] leading-5 font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span className="min-w-0 truncate">
              {activeHeading?.text ?? headings[0]?.text ?? 'Choose a section'}
            </span>
            <ChevronDown
              className={cn(
                'size-3.5 shrink-0 text-foreground-muted transition-transform',
                mobileMenuOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </PopoverTrigger>
          <PopoverContent
            data-testid="mobile-toc-popup"
            side="bottom"
            align="start"
            sideOffset={4}
            className="max-h-[60vh] w-[calc(100vw-2rem)] overflow-y-auto p-1.5 sm:w-[min(360px,calc(100vw-2rem))]"
          >
            <nav aria-label="On this page">
              <ul className="space-y-0.5">{renderNodes(tree, 0, true)}</ul>
            </nav>
          </PopoverContent>
        </Popover>
      </div>
      <div className="hidden xl:block">
        <nav aria-label="On this page">
          <ul className="space-y-0.5">{renderNodes(tree)}</ul>
        </nav>
      </div>
    </>
  )
}
