import { ChevronDown, ChevronRight } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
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

  if (headings.length === 0) {
    return (
      <p className="px-2 py-4 text-[12px] text-foreground-muted">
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

  function renderNodes(nodes: readonly OutlineNode[], depth = 0): ReactNode {
    return nodes.map(({ heading, children }) => {
      const isActive = heading.sectionId === activeSectionId
      const hasChildren = children.length > 0
      const isExpanded = isSectionExpanded(heading.sectionId)
      return (
        <li key={heading.sectionId} className="min-w-0">
          <div className="flex min-w-0 items-center gap-0.5">
            {hasChildren ? (
              <button
                type="button"
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${heading.text}`}
                aria-expanded={isExpanded}
                onClick={() => toggleSection(heading.sectionId)}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-[5px] text-foreground-muted hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              >
                {isExpanded ? (
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                )}
              </button>
            ) : (
              <span aria-hidden="true" className="size-6 shrink-0" />
            )}
            <button
              type="button"
              aria-current={isActive ? 'location' : undefined}
              onClick={() => onSelectSection(heading.sectionId)}
              style={{ paddingLeft: `${Math.min(depth, 4) * 12 + 4}px` }}
              className={cn(
                'min-w-0 flex-1 rounded-[6px] py-1.5 pr-2 text-left text-[12px] leading-[17px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                isActive
                  ? 'bg-surface-hover font-medium text-foreground'
                  : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
              )}
            >
              <span className="block truncate">{heading.text}</span>
            </button>
          </div>
          {hasChildren && isExpanded ? (
            <ul className="space-y-0.5">{renderNodes(children, depth + 1)}</ul>
          ) : null}
        </li>
      )
    })
  }

  return (
    <nav aria-label="On this page">
      <ul className="space-y-0.5">{renderNodes(tree)}</ul>
    </nav>
  )
}
