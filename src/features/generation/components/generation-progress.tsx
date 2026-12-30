import { useMemo, useRef, useState } from 'react'
import { DocumentBannerArtwork } from '@/components/ui/document-banner-artwork'
import { Skeleton } from '@/components/ui/loading'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { DocumentHeaderBanner } from '@/features/prd/components/document-header-banner'
import { DocumentViewport } from '@/features/prd/components/document-viewport'
import { PrdDocumentFrame } from '@/features/prd/components/prd-document-frame'
import { PrdOutlinePicker, PrdTableOfContents } from '@/features/prd/components/table-of-contents'
import { PrdEditor } from '@/features/prd/editor/prd-editor'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import {
  computeContentRevision,
  extractTocHeadings,
  type ExtractedTocHeading,
} from '@/features/prd/domain/document-identity'
import { readingPositionKey } from '@/features/prd/domain/reading-position'
import { useDocumentNavigation } from '@/features/prd/hooks/use-document-navigation'
import { buildProvisionalSpecDocument } from '@/features/prd/domain/generation/provisional-document'
import { projectLegacySpecContent } from '@/features/prd/domain/legacy-projection'
import { AcDocumentSections } from '@/features/ac/components/ac-document-sections'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { acDocumentSections } from '@/features/ac/domain/document-sections'
import {
  getAcCriterionAnchor,
  getAcGroupAnchor,
  groupCriteriaByFeature,
} from '@/features/ac/domain/criteria-groups'
import { AcCriterionBody } from '@/features/ac/components/ac-criterion-body'
import type { PrdJsonNode } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import { operationSteps, type GenerationTargetOperation } from '../generation-manager'

function isActive(operation: GenerationTargetOperation): boolean {
  return (
    operation.status === 'preparing' ||
    operation.status === 'generating' ||
    operation.status === 'saving'
  )
}

function isInterrupted(operation: GenerationTargetOperation): boolean {
  return operation.status === 'failed' || operation.status === 'cancelled'
}

/**
 * The visible progress lives in the assistant; this keeps the phase available to
 * screen readers when that panel is closed.
 */
export function GenerationAnnouncement({
  operation,
  project = null,
}: {
  operation: GenerationTargetOperation
  project?: ProjectRecord | null
}) {
  const { status } = operation
  const step =
    status === 'preparing' || status === 'generating' || status === 'saving'
      ? operationSteps(operation, project, status).find(({ state }) => state === 'active')
      : undefined
  return (
    <p role="status" className="sr-only">
      {step?.label ?? ''}
    </p>
  )
}

/**
 * Body of an ended generation that wrote nothing. The assistant explains the
 * outcome and owns its recovery, so this neither repeats it nor keeps loading.
 */
function EmptyDraft({ label }: { label: string }) {
  return (
    <p data-testid="generation-empty-draft" className="text-[14px] text-foreground-muted">
      {label}
    </p>
  )
}

/** Stands in for the body only; banner, outline and scrolling are already real. */
function DocumentSkeleton({ label }: { label: string }) {
  return (
    <div data-testid="document-generation-skeleton" role="img" aria-label={label}>
      {['w-48', 'w-40'].map((width) => (
        <div key={width} className="mb-8 space-y-3">
          <Skeleton className={`h-6 ${width}`} />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ))}
    </div>
  )
}

const OUTLINE_PENDING_MESSAGE = 'Sections appear here as they are written.'
const EMPTY_SPEC_CONTENT: PrdJsonNode = { type: 'doc', content: [{ type: 'paragraph' }] }

/** Document written so far, projected with the canonical editor contract. */
function projectSpecDraft(
  project: ProjectRecord,
  operationId: string,
  progress: NonNullable<GenerationTargetOperation['progress']>['prd'],
) {
  const built = progress?.provisional ? buildProvisionalSpecDocument(progress.provisional) : null
  if (built) {
    return {
      content: built.content,
      documentId: `provisional_${operationId}`,
      documentRevision: computeContentRevision(built.content),
      headings: built.headings,
    }
  }
  if (!progress?.handoff) return null
  const seeded = initializePrdWorkspaceFromProject({
    ...project,
    planningStage: 'workspace',
    initialPrdHandoff: progress.handoff,
  })
  if (!seeded.ok) return null
  const { content, id, documentRevision } = seeded.state.document
  return {
    content,
    documentId: id,
    documentRevision,
    headings: extractTocHeadings(projectLegacySpecContent(content)),
  }
}

export function SpecGenerationView({
  project,
  operation,
}: {
  project: ProjectRecord
  operation: GenerationTargetOperation
}) {
  const [scrollRequest, setScrollRequest] = useState<{
    sectionId: string
    nonce: number
  } | null>(null)
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null)
  const progress = operation.progress?.prd
  const { operationId } = operation
  const draft = useMemo(
    () => projectSpecDraft(project, operationId, progress),
    [operationId, progress, project],
  )
  const interrupted = isInterrupted(operation)
  const headings = draft?.headings ?? []

  const selectSection = (sectionId: string) =>
    setScrollRequest((previous) => ({ sectionId, nonce: (previous?.nonce ?? 0) + 1 }))

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <GenerationAnnouncement operation={operation} />
      <PrdEditor
        projectId={project.id}
        projectName={project.name}
        documentId={draft?.documentId ?? `provisional_${operationId}`}
        documentRevision={draft?.documentRevision ?? 'pending'}
        initialContent={draft?.content ?? EMPTY_SPEC_CONTENT}
        scrollToSectionRequest={scrollRequest}
        onActiveSectionChange={setActiveSectionId}
        showSelectionToolbar={false}
        draft
        streaming={isActive(operation)}
        placeholder={
          draft ? null : interrupted ? (
            <EmptyDraft label="No sections have been written yet." />
          ) : (
            <DocumentSkeleton label="Generating the Spec document" />
          )
        }
        outlinePicker={
          headings.length > 0 ? (
            <PrdOutlinePicker
              headings={headings}
              activeSectionId={activeSectionId}
              onSelectSection={selectSection}
            />
          ) : null
        }
        tocContent={
          <PrdTableOfContents
            headings={headings}
            activeSectionId={activeSectionId}
            onSelectSection={selectSection}
            emptyMessage={OUTLINE_PENDING_MESSAGE}
          />
        }
      />
    </div>
  )
}

const AC_DRAFT_SECTION_SELECTOR = 'article section[id]'
const NO_NODES: readonly FeatureHierarchyNode[] = []

export function AcGenerationView({
  project,
  operation,
}: {
  project: ProjectRecord
  operation: GenerationTargetOperation
}) {
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const partial = operation.progress?.ac?.result
  const nodes = project.featureCanvasState?.nodes ?? NO_NODES

  // Grouped, numbered and anchored exactly like the saved document.
  const groups = useMemo(
    () =>
      partial
        ? groupCriteriaByFeature(
            createAcWorkspaceFromGeneration(project.id, partial, undefined, nodes).criteria,
            nodes,
          )
        : [],
    [nodes, partial, project.id],
  )
  const document = partial?.document
  const sections = useMemo(() => acDocumentSections(document), [document])
  const headings = useMemo(() => {
    const result: ExtractedTocHeading[] = []
    for (const { id, title } of sections.intro) {
      result.push({ sectionId: id, level: 2, text: title, index: result.length })
    }
    for (const [groupIndex, group] of groups.entries()) {
      result.push({
        sectionId: getAcGroupAnchor(group.id),
        level: 2,
        text: `${groupIndex + 1}. ${group.title}`,
        index: result.length,
      })
      for (const [criterionIndex, criterion] of group.criteria.entries()) {
        result.push({
          sectionId: getAcCriterionAnchor(criterion.id),
          level: 3,
          text: `AC-${groupIndex + 1}.${criterionIndex + 1} ${criterion.title}`,
          index: result.length,
        })
      }
    }
    for (const { id, title } of sections.appendix) {
      result.push({ sectionId: id, level: 2, text: title, index: result.length })
    }
    return result
  }, [groups, sections])

  const hasDraft = headings.length > 0
  const interrupted = isInterrupted(operation)
  const { navigateToSection, jumpToLatest, canJumpToLatest } = useDocumentNavigation({
    containerRef: scrollRef,
    sectionSelector: AC_DRAFT_SECTION_SELECTOR,
    live: isActive(operation),
    contentKey: hasDraft ? String(headings.length) : null,
    positionKey: readingPositionKey(project.id, 'ac'),
    remembersPosition: true,
    onActiveSectionChange: setActiveSectionId,
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <GenerationAnnouncement operation={operation} />
      <DocumentViewport
        scrollRef={scrollRef}
        scrollTestId="ac-generation-scroll-region"
        onJumpToLatest={canJumpToLatest ? jumpToLatest : undefined}
        banner={
          <DocumentHeaderBanner
            testId="ac-header-banner"
            projectName={project.name}
            subtitle="Acceptance Criteria"
            artwork={<DocumentBannerArtwork className="h-full w-full" />}
            className="mb-10"
          />
        }
        outlinePicker={
          hasDraft ? (
            <PrdOutlinePicker
              headings={headings}
              activeSectionId={activeSectionId}
              onSelectSection={navigateToSection}
            />
          ) : null
        }
        tocContent={
          <PrdTableOfContents
            headings={headings}
            activeSectionId={activeSectionId}
            onSelectSection={navigateToSection}
            emptyMessage={OUTLINE_PENDING_MESSAGE}
          />
        }
      >
        <PrdDocumentFrame>
          {hasDraft ? (
            <article className="prd-document-body">
              <AcDocumentSections sections={sections.intro} />
              {groups.map((group, groupIndex) => (
                <section key={group.id} id={getAcGroupAnchor(group.id)} className="scroll-mt-5">
                  <h2>
                    {groupIndex + 1}. {group.title}
                  </h2>
                  {group.moduleTitle ? (
                    <p className="text-[14px] leading-[22px] text-foreground-muted">
                      {group.moduleTitle}
                    </p>
                  ) : null}
                  {group.description ? <p>{group.description}</p> : null}
                  {group.criteria.map((criterion, criterionIndex) => (
                    <section
                      key={criterion.id}
                      id={getAcCriterionAnchor(criterion.id)}
                      className="scroll-mt-5"
                    >
                      <h3 className="flex items-baseline gap-2">
                        <span className="font-mono text-[13px] text-foreground-muted">
                          AC-{groupIndex + 1}.{criterionIndex + 1}
                        </span>
                        <span>{criterion.title}</span>
                      </h3>
                      <AcCriterionBody criterion={criterion} />
                    </section>
                  ))}
                </section>
              ))}
              <AcDocumentSections sections={sections.appendix} />
            </article>
          ) : interrupted ? (
            <EmptyDraft label="No criteria have been written yet." />
          ) : (
            <DocumentSkeleton label="Generating acceptance criteria" />
          )}
        </PrdDocumentFrame>
      </DocumentViewport>
    </div>
  )
}
