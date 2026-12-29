import { useNavigate } from '@tanstack/react-router'
import { FileText } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { DocumentBannerArtwork } from '@/components/ui/document-banner-artwork'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
import { AdaptiveGridBackground } from '@/features/feature-canvas/components/adaptive-grid-background'
import {
  NODE_DIMENSIONS_BY_KIND,
  measureCapabilityNodeDimensions,
  type FeatureHierarchyNode,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { CanvasZoomControls } from '@/features/feature-canvas/components/canvas-zoom-controls'
import { FloatingTools } from '@/features/feature-canvas/components/floating-tools'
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
import type { TaskViewId } from '@/schemas/task'
import {
  deriveDesignSkeletonFrames,
  generationSteps,
  retryGeneration,
  type GenerationTargetOperation,
} from '../generation-manager'
import { TaskPriorityIndicator } from '@/features/tasks/components/task-priority-indicator'
import { DesignCanvas } from '@/features/design/components/design-canvas'
import { resolveDesignDirection } from '@/features/design/domain/design-generation'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { BuildProvisionalDocument } from '@/features/tasks/domain/generation/provisional-plan'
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
function GenerationAnnouncement({ operation }: { operation: GenerationTargetOperation }) {
  const { status, target } = operation
  const step =
    status === 'preparing' || status === 'generating' || status === 'saving'
      ? generationSteps(target, status).at(-1)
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
function DraftInterruptionNotice({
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
function GenerationFailurePanel({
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

export function DesignGenerationView({
  project,
  operation,
}: {
  project: ProjectRecord
  operation: GenerationTargetOperation
}) {
  const navigate = useNavigate()
  const [zoom, setZoom] = useState(1)
  const [tool, setTool] = useState<'select' | 'hand'>('select')
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null)

  const frames = useMemo(() => {
    const reported = operation.progress?.design?.frames
    if (reported && reported.length > 0) return reported
    return deriveDesignSkeletonFrames(project)
  }, [operation.progress?.design?.frames, project])

  const provisional = operation.progress?.design?.provisional
  const active = isActive(operation)
  const provisionalArtifact = useMemo<ProjectDesignArtifact | null>(() => {
    if (!provisional || !active) return null
    const direction = resolveDesignDirection(project)
    return {
      id: `provisional_${operation.operationId}`,
      projectId: project.id,
      versionId: `provisional_${operation.operationId}`,
      sourceReferences: {
        specificationVersionId:
          project.prdWorkspaceState?.document.documentRevision ?? 'provisional',
        acceptanceCriteriaVersionId: project.acWorkspaceState?.revision ?? 'provisional',
        designDirectionId: direction.id,
      },
      designDirection: direction,
      screens: provisional.screens,
      createdAt: provisional.updatedAt,
      updatedAt: provisional.updatedAt,
    }
  }, [active, operation.operationId, project, provisional])

  const backToAc = () =>
    void navigate({ to: '/projects/$projectId/ac', params: { projectId: project.id } })

  if (isInterrupted(operation)) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-canvas-bg">
        <AdaptiveGridBackground viewport={null} />
        <div className="relative z-10 h-full overflow-y-auto">
          <GenerationFailurePanel
            operation={operation}
            title="Couldn't generate the design"
            description="Your Spec and acceptance criteria are unchanged. Try again."
            backLabel="Back to acceptance criteria"
            onBack={backToAc}
          />
        </div>
      </div>
    )
  }

  if (provisionalArtifact && provisional) {
    return (
      <div
        data-testid="design-provisional-workspace"
        className="flex h-full min-h-0 flex-col overflow-hidden bg-canvas-bg"
      >
        <GenerationAnnouncement operation={operation} />
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <DesignCanvas artifact={provisionalArtifact} readOnly onPersistLayout={() => undefined} />
        </div>
      </div>
    )
  }

  return (
    <div
      data-testid="design-generation-canvas"
      className="feature-canvas-surface relative h-full w-full overflow-hidden"
      onPointerDown={(event) => {
        if (tool !== 'hand') return
        if (event.button !== 0) return
        dragRef.current = {
          x: event.clientX,
          y: event.clientY,
          panX: pan.x,
          panY: pan.y,
        }
        event.currentTarget.setPointerCapture?.(event.pointerId)
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current
        if (!drag) return
        setPan({
          x: drag.panX + (event.clientX - drag.x),
          y: drag.panY + (event.clientY - drag.y),
        })
      }}
      onPointerUp={() => {
        dragRef.current = null
      }}
      onPointerCancel={() => {
        dragRef.current = null
      }}
    >
      <AdaptiveGridBackground viewport={{ x: pan.x, y: pan.y, zoom }} />
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
      >
        {frames.map((frame, index) => {
          const column = index % 3
          const row = Math.floor(index / 3)
          return (
            <div
              key={frame.id}
              data-testid="design-skeleton-frame"
              data-skeleton-frame-name={frame.name}
              className="absolute w-[320px]"
              style={{ left: 80 + column * 360, top: 96 + row * 420 }}
            >
              <div className="mb-2 flex items-center gap-2 text-[12px] font-medium text-foreground-secondary">
                <FileText className="size-3.5" aria-hidden="true" />
                <span className="truncate">{frame.name}</span>
              </div>
              <div className="h-[340px] overflow-hidden rounded-[10px] border border-border bg-white p-4 shadow-[var(--shadow-composer)]">
                <div className="flex items-center justify-between gap-3">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-5 w-14" />
                </div>
                <Skeleton className="mt-5 h-6 w-40" />
                <Skeleton className="mt-2 h-3 w-56" />
                <div className="mt-6 grid grid-cols-3 gap-3">
                  {[0, 1, 2].map((card) => (
                    <div key={card} className="space-y-2 rounded-[8px] border border-border/70 p-2">
                      <Skeleton className="h-16 w-full" />
                      <Skeleton className="h-3 w-4/5" />
                      <Skeleton className="h-3 w-3/5" />
                      <Skeleton className="h-5 w-full" />
                    </div>
                  ))}
                </div>
                <div className="mt-5 space-y-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-11/12" />
                  <Skeleton className="h-3 w-3/4" />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <GenerationAnnouncement operation={operation} />
      <div className="pointer-events-none absolute top-4 left-4 z-20">
        <div className="pointer-events-auto">
          <FloatingTools
            toolMode={tool === 'hand' ? 'pan' : 'select'}
            onChangeToolMode={(mode) => setTool(mode === 'pan' ? 'hand' : 'select')}
          />
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2">
        <div className="pointer-events-auto">
          <CanvasZoomControls
            zoom={zoom}
            hasSelection={false}
            onZoomIn={() => setZoom((current) => Math.min(2, Number((current + 0.15).toFixed(2))))}
            onZoomOut={() =>
              setZoom((current) => Math.max(0.4, Number((current - 0.15).toFixed(2))))
            }
            onSelectZoomPreset={(preset) => setZoom(preset)}
            onFitToView={() => {
              setZoom(1)
              setPan({ x: 0, y: 0 })
            }}
            onZoomToSelection={() => undefined}
          />
        </div>
      </div>
      {frames.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <Skeleton className="h-[260px] w-[300px] rounded-[10px]" />
        </div>
      ) : null}
    </div>
  )
}

function BuildPhasesSkeleton({ phases }: { phases?: readonly { id: string; title: string }[] }) {
  const rendered =
    phases && phases.length > 0
      ? phases.map((phase, index) => ({
          key: phase.id,
          number: index + 1,
          title: phase.title,
        }))
      : [0, 1, 2].map((index) => ({
          key: `placeholder-${index}`,
          number: index + 1,
          title: null,
        }))
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="build-skeleton-phases">
      <div className="task-phases-scroll min-h-0 min-w-0 flex-1 overflow-auto px-4 pb-6 pt-4 lg:px-6">
        <div className="w-full min-w-0">
          <div className="flex items-center gap-2 pb-1">
            <Skeleton className="size-4 shrink-0 rounded-[4px]" />
            <h2 className="text-[15px] font-semibold text-foreground">Build plan</h2>
            <Skeleton className="h-3 w-44 max-w-[45%]" />
          </div>
          <ol className="relative mt-2">
            {rendered.map((phase, index) => (
              <li key={phase.key} className="relative pb-5 last:pb-0">
                {index < rendered.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-[13px] top-8 w-px bg-border-subtle"
                  />
                ) : null}
                <div className="relative flex items-start gap-2.5">
                  <span className="flex size-[27px] shrink-0 items-center justify-center rounded-full border border-border bg-surface text-[11px] font-semibold tabular-nums text-foreground-muted">
                    {String(phase.number).padStart(2, '0')}
                  </span>
                  <Skeleton className="mt-1.5 size-4 shrink-0 rounded-[4px]" />
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <div className="min-w-0 flex-1">
                      {phase.title ? (
                        <span className="block text-[15px] font-semibold leading-5 break-words text-foreground">
                          {phase.title}
                        </span>
                      ) : (
                        <Skeleton className="h-5 w-44 max-w-[55%]" />
                      )}
                      <Skeleton className="mt-0.5 h-[18px] w-72 max-w-full" />
                    </div>
                    <span className="flex shrink-0 items-center gap-1 pt-0.5">
                      <Skeleton className="h-3 w-8" />
                      <Skeleton className="size-4 rounded-full" />
                    </span>
                  </div>
                </div>
                {index === 0 ? (
                  <div className="@container ml-[37px] mt-1.5 min-w-0">
                    {[0, 1, 2].map((task) => (
                      <div
                        key={task}
                        className="flex min-h-[40px] min-w-0 items-center gap-2.5 border-b border-border-subtle py-1.5 pr-1 last:border-b-0"
                      >
                        <Skeleton className="size-4 shrink-0 rounded-[4px]" />
                        <Skeleton className="hidden h-3 w-[52px] shrink-0 @[560px]:block" />
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <Skeleton className="h-3 flex-1" />
                        </div>
                        <Skeleton className="hidden h-3 w-[140px] shrink-0 @[1100px]:block" />
                        <Skeleton className="hidden h-3 w-[104px] shrink-0 @[900px]:block" />
                        <Skeleton className="h-5 w-16 shrink-0 @[900px]:hidden" />
                      </div>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}

interface BuildSkeletonNode {
  id: string
  title: string | null
  kind: 'project' | 'module' | 'feature'
  x: number
  y: number
  width: number
  height: number
}

interface BuildSkeletonEdge {
  id: string
  source: BuildSkeletonNode
  target: BuildSkeletonNode
}

function BuildMapSkeleton({ project }: { project: ProjectRecord }) {
  const { nodes, edges } = useMemo(() => {
    const hierarchy = project.featureCanvasState?.nodes ?? []
    const modules = hierarchy.filter((node) => node.kind === 'module').slice(0, 4)
    const features = hierarchy.filter((node) => node.kind === 'feature').slice(0, 6)
    const parentByFeatureId = new Map(
      hierarchy.filter((node) => node.kind === 'feature').map((node) => [node.id, node.parentId]),
    )
    const featureHeight = measureCapabilityNodeDimensions(2).height
    const projectNode: BuildSkeletonNode = {
      id: 'build-skeleton-root',
      title: project.name,
      kind: 'project',
      x: 40,
      y: 210,
      width: NODE_DIMENSIONS_BY_KIND.project.width,
      height: NODE_DIMENSIONS_BY_KIND.project.height,
    }
    const moduleNodes: BuildSkeletonNode[] = (modules.length > 0 ? modules : [null]).map(
      (module, index) => ({
        id: module?.id ?? `build-skeleton-module-${index}`,
        title: module?.title ?? null,
        kind: 'module',
        x: 360,
        y: 60 + index * 130,
        width: NODE_DIMENSIONS_BY_KIND.module.width,
        height: NODE_DIMENSIONS_BY_KIND.module.height,
      }),
    )
    const moduleIds = new Set(moduleNodes.map((node) => node.id))
    const featureNodes: BuildSkeletonNode[] = (features.length > 0 ? features : [null]).map(
      (feature, index) => {
        const parent =
          feature?.parentId && moduleIds.has(feature.parentId) ? feature.parentId : null
        return {
          id: feature?.id ?? `build-skeleton-feature-${index}`,
          title: feature?.title ?? null,
          kind: 'feature',
          x: 700,
          y: 20 + index * 105,
          width: NODE_DIMENSIONS_BY_KIND.feature.width,
          height: featureHeight,
          ...(parent ? { parentId: parent } : {}),
        }
      },
    )
    const nodeById = new Map([projectNode, ...moduleNodes, ...featureNodes].map((n) => [n.id, n]))
    const nextEdges: BuildSkeletonEdge[] = []
    for (const moduleNode of moduleNodes) {
      nextEdges.push({
        id: `build-skeleton-e-${projectNode.id}-${moduleNode.id}`,
        source: projectNode,
        target: moduleNode,
      })
    }
    for (const [index, featureNode] of featureNodes.entries()) {
      const parentId = featureNode.id.startsWith('build-skeleton-feature-')
        ? moduleNodes[index % moduleNodes.length]?.id
        : parentByFeatureId.get(featureNode.id)
      const source = (parentId ? nodeById.get(parentId) : null) ?? moduleNodes[0] ?? projectNode
      nextEdges.push({
        id: `build-skeleton-e-${source.id}-${featureNode.id}`,
        source,
        target: featureNode,
      })
    }
    return { nodes: [projectNode, ...moduleNodes, ...featureNodes], edges: nextEdges }
  }, [project.featureCanvasState?.nodes, project.name])

  return (
    <div
      data-testid="build-skeleton-map"
      className="feature-canvas-surface relative h-full w-full overflow-hidden"
    >
      <AdaptiveGridBackground viewport={null} />
      <svg
        data-testid="build-skeleton-connectors"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {edges.map(({ id, source, target }) => {
          const sx = source.x + source.width
          const sy = source.y + source.height / 2
          const tx = target.x
          const ty = target.y + target.height / 2
          const bend = Math.max(60, (tx - sx) / 2)
          return (
            <path
              key={id}
              data-testid="build-skeleton-edge"
              d={`M ${sx} ${sy} C ${sx + bend} ${sy}, ${tx - bend} ${ty}, ${tx} ${ty}`}
              fill="none"
              stroke="var(--canvas-edge)"
              strokeWidth={1.5}
              opacity={0.55}
            />
          )
        })}
      </svg>
      {nodes.map((node) => (
        <div
          key={node.id}
          data-testid="build-skeleton-node"
          data-skeleton-kind={node.kind}
          className="absolute rounded-[9px] border border-canvas-node-border/70 bg-canvas-node/70 p-3"
          style={{
            left: node.x,
            top: node.y,
            width: node.width,
            height: node.height,
          }}
        >
          <Skeleton className="h-3 w-16" />
          {node.title ? (
            <p className="mt-2 truncate text-[12px] font-medium text-foreground-secondary">
              {node.title}
            </p>
          ) : (
            <Skeleton className="mt-2 h-3 w-28" />
          )}
          <Skeleton className="mt-2 h-3 w-full" />
          {node.kind === 'feature' ? <Skeleton className="mt-1.5 h-3 w-2/3" /> : null}
        </div>
      ))}
    </div>
  )
}

function BuildBoardSkeleton() {
  return (
    <div
      data-testid="build-skeleton-board"
      className="flex h-full min-h-0 gap-4 overflow-x-auto p-5 sm:p-6"
    >
      {['To do', 'In progress', 'In review', 'Done'].map((column) => (
        <div key={column} className="flex w-[240px] shrink-0 flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-foreground-secondary">{column}</span>
            <Skeleton className="h-3 w-6" />
          </div>
          {[0, 1, 2].map((card) => (
            <div key={card} className="rounded-[9px] border border-border bg-surface p-3">
              <Skeleton className="h-3 w-12" />
              <Skeleton className="mt-2 h-3 w-full" />
              <Skeleton className="mt-1.5 h-3 w-4/5" />
              <div className="mt-3 flex gap-2">
                <Skeleton className="h-5 w-14" />
                <Skeleton className="h-5 w-16" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function BuildProvisionalPhases({ provisional }: { provisional: BuildProvisionalDocument }) {
  const phases = [...provisional.phases].sort((left, right) => left.order - right.order)
  const tasks = [...provisional.tasks].sort((left, right) => left.order - right.order)
  return (
    <div
      data-testid="build-provisional-phases"
      className="task-phases-scroll min-h-0 min-w-0 flex-1 overflow-auto px-4 pb-6 pt-4 lg:px-6"
    >
      <div className="w-full min-w-0">
        <div className="flex items-center gap-2 pb-1">
          <h2 className="text-[15px] font-semibold text-foreground">Build plan</h2>
          <span className="text-[12px] text-foreground-muted">
            {phases.length} phases · {tasks.length} implementation tasks
          </span>
        </div>
        <ol className="relative mt-2">
          {phases.map((phase, index) => {
            const phaseTasks = tasks.filter((task) => task.phaseId === phase.id)
            return (
              <li key={phase.id} className="relative pb-5 last:pb-0">
                {index < phases.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-[13px] top-8 w-px bg-border-subtle"
                  />
                ) : null}
                <div className="relative flex items-start gap-2.5">
                  <span className="flex size-[27px] shrink-0 items-center justify-center rounded-full border border-border bg-surface text-[11px] font-semibold tabular-nums text-foreground-muted">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-5 break-words text-foreground">
                      {phase.title}
                    </span>
                    {phase.description ? (
                      <p className="mt-0.5 text-[12px] leading-[18px] text-foreground-secondary">
                        {phase.description}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-[12px] text-foreground-muted">
                    {phaseTasks.length} {phaseTasks.length === 1 ? 'task' : 'tasks'}
                  </span>
                </div>
                {phaseTasks.length > 0 ? (
                  <ul className="@container ml-[37px] mt-1.5 min-w-0">
                    {phaseTasks.map((task) => (
                      <li
                        key={task.id}
                        className="flex min-h-[40px] min-w-0 items-center gap-2.5 border-b border-border-subtle py-1.5 pr-1 last:border-b-0"
                      >
                        <span className="hidden w-[52px] shrink-0 text-[12px] tabular-nums text-foreground-muted @[560px]:block">
                          {task.displayId}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                          {task.title}
                        </span>
                        <TaskPriorityIndicator
                          priority={task.priority}
                          showLabel
                          className="shrink-0"
                        />
                        {task.prerequisiteTaskIds.length > 0 ? (
                          <span className="hidden shrink-0 text-[12px] text-foreground-muted @[900px]:block">
                            {task.prerequisiteTaskIds.length}{' '}
                            {task.prerequisiteTaskIds.length === 1 ? 'dependency' : 'dependencies'}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}

export function BuildGenerationView({
  project,
  operation,
  view,
}: {
  project: ProjectRecord
  operation: GenerationTargetOperation
  view: TaskViewId
}) {
  const navigate = useNavigate()
  const hasDesign = (project.designGenerationResult?.screens.length ?? 0) > 0
  const backTarget = hasDesign ? 'design' : 'ac'
  const back = () =>
    void navigate({
      to: backTarget === 'design' ? '/projects/$projectId/design' : '/projects/$projectId/ac',
      params: { projectId: project.id },
    })

  if (isInterrupted(operation)) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <GenerationFailurePanel
          operation={operation}
          title="Couldn't generate the build plan"
          description="Your Spec, acceptance criteria, and design are unchanged. Try again."
          backLabel={hasDesign ? 'Back to design' : 'Back to acceptance criteria'}
          onBack={back}
        />
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <GenerationAnnouncement operation={operation} />
      <div className="min-h-0 flex-1 overflow-hidden bg-surface">
        {view === 'canvas' ? (
          <BuildMapSkeleton project={project} />
        ) : view === 'kanban' ? (
          <BuildBoardSkeleton />
        ) : operation.progress?.tasks?.provisional ? (
          <div className="flex h-full min-h-0 flex-col overflow-hidden">
            <BuildProvisionalPhases provisional={operation.progress.tasks.provisional} />
          </div>
        ) : (
          <BuildPhasesSkeleton phases={operation.progress?.tasks?.phases} />
        )}
      </div>
    </div>
  )
}
