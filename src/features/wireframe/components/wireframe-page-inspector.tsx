import { SitemapInspector } from '@/features/sitemap/components/sitemap-inspector'
import type { SitemapPage } from '@/features/sitemap/domain/sitemap-schema'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { WireframeSectionEditor } from './wireframe-section-editor'
import type {
  WireframeLayoutType,
  WireframePage,
  WireframeSectionContent,
} from '../domain/wireframe-schema'

export interface WireframePageInspectorProps {
  page: SitemapPage
  wireframePage: WireframePage
  nodes: readonly FeatureHierarchyNode[]
  editable: boolean
  selectedSectionId: string | null
  onChangeMeta: (patch: {
    name?: string
    slug?: string
    title?: string
    description?: string
  }) => string | undefined
  onOpenSettings: () => void
  onClose: () => void
  onRenameSection: (sectionId: string, title: string) => string | undefined
  onReorderSection: (sectionId: string, direction: 'up' | 'down') => void
  onChangeSectionLayout: (sectionId: string, layoutType: WireframeLayoutType) => string | undefined
  onChangeSectionContent: (
    sectionId: string,
    content: Partial<WireframeSectionContent>,
  ) => string | undefined
  onResetSection: (sectionId: string) => string | undefined
  onClearSection: () => void
}

export function WireframePageInspector({
  page,
  wireframePage,
  nodes,
  editable,
  selectedSectionId,
  onChangeMeta,
  onOpenSettings,
  onClose,
  onRenameSection,
  onReorderSection,
  onChangeSectionLayout,
  onChangeSectionContent,
  onResetSection,
  onClearSection,
}: WireframePageInspectorProps) {
  const orderedSections = [...page.sections].sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  )
  const selectedIndex = selectedSectionId
    ? orderedSections.findIndex((section) => section.id === selectedSectionId)
    : -1
  const selectedSource = selectedIndex >= 0 ? orderedSections[selectedIndex] : undefined
  const selectedLayout = selectedSectionId
    ? wireframePage.sectionLayouts.find((section) => section.sectionId === selectedSectionId)
    : undefined

  const sectionEditor =
    selectedSource && selectedLayout ? (
      <WireframeSectionEditor
        section={selectedLayout}
        title={selectedSource.title}
        index={selectedIndex}
        count={orderedSections.length}
        editable={editable}
        onRename={(title) => onRenameSection(selectedSource.id, title)}
        onReorder={(direction) => onReorderSection(selectedSource.id, direction)}
        onChangeLayout={(layout) => onChangeSectionLayout(selectedSource.id, layout)}
        onChangeContent={(content) => onChangeSectionContent(selectedSource.id, content)}
        onReset={() => onResetSection(selectedSource.id)}
        onClose={onClearSection}
      />
    ) : null

  return (
    <SitemapInspector
      page={page}
      nodes={nodes}
      editable={editable}
      onChangeMeta={onChangeMeta}
      onOpenSettings={onOpenSettings}
      onClose={onClose}
      sectionEditor={sectionEditor}
    />
  )
}
