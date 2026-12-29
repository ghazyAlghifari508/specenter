import { useNavigate } from '@tanstack/react-router'
import { useMemo, useRef, useState } from 'react'
import { DocumentBannerArtwork } from '@/components/ui/document-banner-artwork'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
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
import { CanvasInlineError } from '@/features/feature-canvas/components/canvas-inline-error'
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
import {
  generationStepDetails,
  generationSteps,
  retryGeneration,
  type GenerationTargetOperation,
} from '../generation-manager'
import { resolveGenerationFailureAction } from '../domain/generation-failure'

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
  const { status, target, progress } = operation
  const step =
    status === 'preparing' || status === 'generating' || status === 'saving'
      ? generationSteps(target, status, generationStepDetails(project, progress)).at(-1)
      : undefined
  return (
    <p role="status" className="sr-only">
      {step?.label ?? ''}
    </p>
  )
}

/** Resolves the recovery that matches the actual failure responsibility. */
function useGenerationRecovery(operation: GenerationTargetOperation, openStage: () => void) {
  const navigate = useNavigate()
  const { projectId, target } = operation
  const action = resolveGenerationFailureAction(operation.failureKind)
  const run = () => {
    if (action.kind === 'review-scope') {
      void navigate({ to: '/projects/$projectId/features', params: { projectId } })
    } else if (action.kind === 'open-stage') {
      openStage()
    } else {
      void retryGeneration(projectId, target)
    }
  }
  return { kind: action.kind, label: action.label, run: action.kind === 'upgrade' ? null : run }
}

/**
 * Explains why a draft is incomplete without taking the draft away. It sits
 * below the document so appearing does not move what is being read.
 */
export function DraftInterruptionNotice({
  operation,
  title,
  openStage,
}: {
  operation: GenerationTargetOperation
  title: string
  openStage: () => void
}) {
  const recovery = useGenerationRecovery(operation, openStage)
  const cancelled = operation.status === 'cancelled'
  return (
    <div
      role={cancelled ? 'status' : 'alert'}
      data-testid="generation-draft-notice"
      className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border bg-surface px-5 py-2.5"
    >
      <p className="min-w-0 text-[13px] leading-[20px] text-foreground-secondary">
        <span className="font-medium text-foreground">
          {cancelled ? 'Generation stopped.' : title}
        </span>{' '}
        {cancelled || !operation.error ? '' : `${operation.error} `}
        This draft is not saved.
      </p>
      {recovery.kind === 'upgrade' && operation.canUpgrade ? (
        <UsageLimitAction label="View usage options" />
      ) : recovery.run && recovery.label ? (
        <Button variant="secondary" size="sm" className="h-7 px-2.5" onClick={recovery.run}>
          {recovery.label}
        </Button>
      ) : null}
    </div>
  )
}

/**
 * Compact horizontal failure surface inside the affected editor area. The
 * workspace shell, tabs, assistant and any existing canonical document stay
 * visible; the recovery action matches the real failure responsibility.
 */
export function GenerationFailurePanel({
  operation,
  title,
  description,
  backLabel,
  onBack,
  className,
}: {
  operation: GenerationTargetOperation
  title: string
  description: string
  backLabel: string
  onBack: () => void
  className?: string
}) {
  const recovery = useGenerationRecovery(operation, onBack)
  const cancelled = operation.status === 'cancelled'
  const isInsufficient = recovery.kind === 'upgrade'
  const isNavigation = recovery.kind === 'review-scope' || recovery.kind === 'open-stage'
  const secondaryLabel = recovery.kind === 'review-scope' ? null : backLabel
  const message = cancelled
    ? 'Generation stopped'
    : isInsufficient
      ? operation.canUpgrade
        ? 'Not enough AI usage'
        : 'Usage limit reached'
      : title

  return (
    <div
      data-testid="generation-in-place-error"
      className={className ?? 'mx-auto w-full max-w-[760px] px-5 py-6 sm:px-8'}
    >
      <div role="alert">
        {isInsufficient && operation.canUpgrade ? (
          <div className="flex items-center justify-between gap-3 rounded-[10px] border border-border bg-surface px-3.5 py-2.5">
            <p className="min-w-0 text-[13px] leading-[18px] font-medium text-foreground">
              {message}
            </p>
            <UsageLimitAction label="View usage options" />
          </div>
        ) : (
          <CanvasInlineError
            className="flex w-full items-center gap-3 rounded-[10px] border border-border bg-surface px-3.5 py-2.5"
            message={message}
            actionLabel={recovery.label ?? 'Retry'}
            onAction={recovery.run ?? undefined}
            showActionIcon={!isNavigation}
          />
        )}
      </div>
      <p className="mt-2 px-0.5 text-[12px] leading-[18px] text-foreground-secondary">
        {cancelled ? description : (operation.error ?? description)}
      </p>
      {secondaryLabel ? (
        <button
          type="button"
          onClick={onBack}
          className="mt-2 px-0.5 text-[12px] font-medium text-foreground-secondary underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-accent"
        >
          {secondaryLabel}
        </button>
      ) : null}
    </div>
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
  const navigate = useNavigate()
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

  const backToScope = () =>
    void navigate({ to: '/projects/$projectId/features', params: { projectId: project.id } })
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
            <GenerationFailurePanel
              operation={operation}
              title="Couldn't generate the Spec"
              description="Your scope is unchanged. Try again or return to Scope."
              backLabel="Back to Scope"
              onBack={backToScope}
              className="w-full"
            />
          ) : (
            <DocumentSkeleton label="Generating the Spec document" />
          )
        }
        notice={
          draft && interrupted ? (
            <DraftInterruptionNotice
              operation={operation}
              title="Couldn't finish the Spec."
              openStage={backToScope}
            />
          ) : null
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
  const navigate = useNavigate()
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

  const backToSpec = () =>
    void navigate({ to: '/projects/$projectId/prd', params: { projectId: project.id } })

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
        notice={
          hasDraft && interrupted ? (
            <DraftInterruptionNotice
              operation={operation}
              title="Couldn't finish the acceptance criteria."
              openStage={backToSpec}
            />
          ) : null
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
            <GenerationFailurePanel
              operation={operation}
              title="Couldn't generate acceptance criteria"
              description="Your Spec is saved. Try again or return to your document."
              backLabel="Back to Spec"
              onBack={backToSpec}
              className="w-full"
            />
          ) : (
            <DocumentSkeleton label="Generating acceptance criteria" />
          )}
        </PrdDocumentFrame>
      </DocumentViewport>
    </div>
  )
}
