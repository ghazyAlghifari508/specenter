import { X } from 'lucide-react'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { WireframePage } from '../domain/wireframe-schema'
import { sortWireframeSections } from '../domain/wireframe-revision'

export interface WireframePageInspectorProps {
  page: WireframePage
  nodes: readonly FeatureHierarchyNode[]
  selectedSectionId: string | null
  onClose: () => void
  onClearSection: () => void
}

const COMPACT_INPUT_CLASS =
  'h-8 rounded-[6px] border-border bg-surface-subtle px-2.5 text-[12px] leading-[17px]'
const COMPACT_TEXTAREA_CLASS =
  'min-h-[74px] rounded-[6px] border-border bg-surface-subtle p-2.5 text-[12px] leading-[17px]'

/**
 * Read-only Scope wireframe details. Structure and content are generated and
 * may only be changed through a Workspace Assistant proposal; the Scope stage
 * is a review surface, not an editor.
 */
export function WireframePageInspector({
  page,
  nodes,
  selectedSectionId,
  onClose,
  onClearSection,
}: WireframePageInspectorProps) {
  const orderedSections = sortWireframeSections(page.sectionLayouts)
  const selectedIndex = selectedSectionId
    ? orderedSections.findIndex((section) => section.sectionId === selectedSectionId)
    : -1
  const selectedSection = selectedIndex >= 0 ? orderedSections[selectedIndex] : undefined
  const linkedFeatures = (page.linkedFeatureIds ?? []).map((featureId) => {
    const node = nodes.find((candidate) => candidate.id === featureId)
    return {
      id: featureId,
      title: node?.title ?? featureId,
      available: Boolean(node),
    }
  })

  return (
    <div className="nodrag nopan nowheel flex h-full flex-col bg-surface">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <h2 className="text-[14px] font-medium text-foreground">Page</h2>
        <button
          type="button"
          aria-label="Close inspector"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="wireframe-page-name"
            className="text-[11.5px] font-medium text-foreground-secondary"
          >
            Page name
          </label>
          <Input
            id="wireframe-page-name"
            value={page.name ?? ''}
            readOnly
            className={COMPACT_INPUT_CLASS}
          />
        </div>

        <div className="space-y-3">
          <p className="text-[10.5px] font-semibold tracking-[0.08em] text-foreground-muted uppercase">
            Meta
          </p>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="wireframe-page-slug"
              className="text-[11.5px] font-medium text-foreground-secondary"
            >
              Slug
            </label>
            <Input
              id="wireframe-page-slug"
              value={page.slug ?? ''}
              readOnly
              className={COMPACT_INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="wireframe-page-title"
              className="text-[11.5px] font-medium text-foreground-secondary"
            >
              Title
            </label>
            <Input
              id="wireframe-page-title"
              value={page.title ?? ''}
              readOnly
              className={COMPACT_INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="wireframe-page-description"
              className="text-[11.5px] font-medium text-foreground-secondary"
            >
              Description
            </label>
            <Textarea
              id="wireframe-page-description"
              value={page.description ?? ''}
              readOnly
              rows={3}
              className={COMPACT_TEXTAREA_CLASS}
            />
          </div>
        </div>

        {linkedFeatures.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-[10.5px] font-semibold tracking-[0.08em] text-foreground-muted uppercase">
              Linked scope
            </p>
            <ul className="space-y-1">
              {linkedFeatures.map((link) => (
                <li
                  key={link.id}
                  className="flex items-center justify-between gap-2 rounded-[5px] bg-surface-subtle px-2 py-1 text-[11px]"
                >
                  <span
                    className={
                      link.available
                        ? 'min-w-0 truncate text-foreground-secondary'
                        : 'min-w-0 truncate text-danger-text'
                    }
                  >
                    {link.title}
                  </span>
                  {!link.available ? (
                    <span className="shrink-0 text-[10px] text-danger-text">
                      Removed from scope
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="space-y-2">
          <p className="text-[10.5px] font-semibold tracking-[0.08em] text-foreground-muted uppercase">
            Sections
          </p>
          {orderedSections.length === 0 ? (
            <p className="text-[11px] text-foreground-secondary">No sections in this page.</p>
          ) : (
            <ul className="space-y-1">
              {orderedSections.map((section, index) => (
                <li key={section.sectionId}>
                  <button
                    type="button"
                    aria-current={selectedSectionId === section.sectionId ? 'true' : undefined}
                    onClick={() => {
                      if (selectedSectionId === section.sectionId) onClearSection()
                    }}
                    className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1 text-left text-[11px] text-foreground-secondary"
                  >
                    <span className="text-[10px] tabular-nums text-foreground-muted">
                      {index + 1}
                    </span>
                    <span className="min-w-0 truncate">{section.title ?? section.sectionId}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {selectedSection ? (
            <div
              data-testid="wireframe-section-details"
              className="rounded-[8px] border border-border bg-surface-subtle p-2.5"
            >
              <p className="text-[12px] font-medium text-foreground">
                {selectedSection.title ?? selectedSection.sectionId}
              </p>
              <p className="mt-1 text-[11px] leading-[17px] text-foreground-secondary">
                {selectedSection.content.description || 'No placeholder copy.'}
              </p>
              <p className="mt-1.5 text-[10.5px] text-foreground-muted">
                {selectedSection.layoutType.replaceAll('-', ' ')}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
