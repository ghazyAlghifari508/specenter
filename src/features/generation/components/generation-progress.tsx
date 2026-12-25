import { useNavigate } from '@tanstack/react-router'
import { FileText, LoaderCircle } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { DocumentBannerArtwork } from '@/components/ui/document-banner-artwork'
import { Skeleton } from '@/components/ui/loading'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
import { AdaptiveGridBackground } from '@/features/feature-canvas/components/adaptive-grid-background'
import {
  NODE_DIMENSIONS_BY_KIND,
  measureCapabilityNodeDimensions,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { CanvasZoomControls } from '@/features/feature-canvas/components/canvas-zoom-controls'
import { FloatingTools } from '@/features/feature-canvas/components/floating-tools'
import { DocumentHeaderBanner } from '@/features/prd/components/document-header-banner'
import { DocumentViewport } from '@/features/prd/components/document-viewport'
import { PrdDocumentFrame } from '@/features/prd/components/prd-document-frame'
import { PrdTableOfContents } from '@/features/prd/components/table-of-contents'
import { PrdEditor } from '@/features/prd/editor/prd-editor'
import { initializePrdWorkspaceFromProject } from '@/features/prd/domain/document-seed'
import { computeContentRevision, extractTocHeadings } from '@/features/prd/domain/document-identity'
import { buildProvisionalSpecDocument } from '@/features/prd/domain/generation/provisional-document'
import { CanvasInlineError } from '@/features/feature-canvas/components/canvas-inline-error'
import { projectLegacySpecContent } from '@/features/prd/domain/legacy-projection'
import {
  createAcWorkspaceFromGeneration,
  groupCriteriaByModule,
} from '@/features/ac/domain/criteria'
import { AcDocumentBlocks } from '@/features/ac/components/ac-rich-content'
import type { ProjectRecord } from '@/schemas/project'
import type { TaskViewId } from '@/schemas/task'
import { deriveDesignSkeletonFrames, type GenerationTargetOperation } from '../generation-manager'
import { TaskPriorityIndicator } from '@/features/tasks/components/task-priority-indicator'
import { DesignCanvas } from '@/features/design/components/design-canvas'
import { resolveDesignDirection } from '@/features/design/domain/design-generation'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { BuildProvisionalDocument } from '@/features/tasks/domain/generation/provisional-plan'
import { resolveGenerationFailureAction } from '../domain/generation-failure'
import { useGenerationWorkflow } from '../generation-workflow'

function statusCopy(operation: GenerationTargetOperation): string {
  if (operation.status === 'saving') {
    if (operation.target === 'prd') return 'Saving Spec...'
    if (operation.target === 'ac') return 'Saving acceptance criteria...'
    if (operation.target === 'design') return 'Saving design...'
    return 'Saving build plan...'
  }
  if (operation.status === 'preparing') {
    if (operation.target === 'prd') return 'Preparing Spec generation...'
    if (operation.target === 'ac') return 'Preparing acceptance criteria generation...'
    if (operation.target === 'design') return 'Preparing design generation...'
    return 'Preparing build plan generation...'
  }
  if (operation.target === 'prd') return 'Writing specification'
  if (operation.target === 'ac') return 'Generating acceptance criteria'
  if (operation.target === 'design') return 'Generating design'
  return 'Generating build plan'
}

function isActive(operation: GenerationTargetOperation): boolean {
  return (
    operation.status === 'preparing' ||
    operation.status === 'generating' ||
    operation.status === 'saving'
  )
}

function GenerationStatusStrip({
  operation,
  className,
}: {
  operation: GenerationTargetOperation
  className?: string
}) {
  const workflow = useGenerationWorkflow(operation.projectId)
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="generation-in-place-status"
      className={
        className ??
        'flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2 text-[12px] text-foreground'
      }
    >
      <div className="flex min-w-0 items-center gap-2">
        <LoaderCircle
          className="size-3.5 shrink-0 text-accent motion-safe:animate-spin"
          aria-hidden="true"
        />
        <span className="truncate font-medium">{statusCopy(operation)}</span>
      </div>
      <button
        type="button"
        onClick={() => workflow.cancel(operation.target)}
        className="shrink-0 text-[12px] font-medium text-foreground-secondary underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-accent"
      >
        Cancel
      </button>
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
}: {
  operation: GenerationTargetOperation
  title: string
  description: string
  backLabel: string
  onBack: () => void
}) {
  const navigate = useNavigate()
  const workflow = useGenerationWorkflow(operation.projectId)
  const action = resolveGenerationFailureAction(operation.failureKind)
  const isInsufficient = action.kind === 'upgrade'
  const isSourceConflict = action.kind === 'review-scope'
  const isPrecondition = action.kind === 'open-stage'
  const isWireframeConfirmation = action.kind === 'confirm-wireframe-skip'

  const reviewScope = () =>
    void navigate({
      to: '/projects/$projectId/features',
      params: { projectId: operation.projectId },
    })

  const primaryLabel = action.label
  const primaryAction =
    action.kind === 'upgrade'
      ? null
      : action.kind === 'review-scope'
        ? reviewScope
        : action.kind === 'open-stage'
          ? onBack
          : action.kind === 'confirm-wireframe-skip'
            ? () => void workflow.startSpecGenerationWithoutWireframe()
            : () => void workflow.retry(operation.target)
  const secondaryLabel = isSourceConflict ? null : backLabel
  const message = isInsufficient
    ? operation.canUpgrade
      ? 'Not enough AI usage'
      : 'Usage limit reached'
    : title

  return (
    <div
      data-testid="generation-in-place-error"
      className="mx-auto w-full max-w-[760px] px-5 py-6 sm:px-8"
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
            actionLabel={primaryLabel ?? 'Retry'}
            onAction={primaryAction ?? undefined}
            showActionIcon={!isSourceConflict && !isPrecondition && !isWireframeConfirmation}
          />
        )}
      </div>
      <p className="mt-2 px-0.5 text-[12px] leading-[18px] text-foreground-secondary">
        {operation.error ?? description}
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

function DocumentSkeleton({ label }: { label: string }) {
  return (
    <div
      data-testid="document-generation-skeleton"
      className="mx-auto w-full max-w-[800px] px-5 py-10 sm:px-8"
      aria-label={label}
    >
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-3 h-4 w-40" />
      <div className="mt-10 space-y-3">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <div className="mt-8 space-y-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-10/12" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  )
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

  const preview = useMemo(() => {
    if (!isActive(operation)) return null
    // Real streamed sections take precedence over the legacy handoff preview.
    const provisional = operation.progress?.prd?.provisional
    if (provisional) {
      const built = buildProvisionalSpecDocument(provisional)
      if (built) {
        return {
          content: built.content,
          documentId: `provisional_${operation.operationId}`,
          documentRevision: computeContentRevision(built.content),
          headings: built.headings,
          provisional: true,
        }
      }
    }
    const handoff = operation.progress?.prd?.handoff
    if (!handoff) return null
    const seeded = initializePrdWorkspaceFromProject({
      ...project,
      planningStage: 'workspace',
      initialPrdHandoff: handoff,
    })
    if (!seeded.ok) return null
    const content = seeded.state.document.content
    const projected = projectLegacySpecContent(content)
    return {
      content,
      documentId: seeded.state.document.id,
      documentRevision: seeded.state.document.documentRevision,
      headings: extractTocHeadings(projected),
      provisional: true,
    }
  }, [isActive(operation), operation, project])

  const backToScope = () =>
    void navigate({ to: '/projects/$projectId/features', params: { projectId: project.id } })

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {isActive(operation) ? <GenerationStatusStrip operation={operation} /> : null}
      {operation.status === 'failed' || operation.status === 'cancelled' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <GenerationFailurePanel
            operation={operation}
            title="Couldn't generate the Spec"
            description="Your scope is unchanged. Try again or return to Scope."
            backLabel="Back to Scope"
            onBack={backToScope}
          />
        </div>
      ) : preview ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 border-b border-border bg-surface-subtle px-5 py-1.5 text-[12px] leading-[18px] text-foreground-muted">
            Provisional preview · saved only after validation
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <PrdEditor
              projectId={project.id}
              projectName={project.name}
              documentId={preview.documentId}
              documentRevision={preview.documentRevision}
              initialContent={preview.content}
              scrollToSectionRequest={scrollRequest}
              onActiveSectionChange={setActiveSectionId}
              showSelectionToolbar={false}
              tocContent={
                <PrdTableOfContents
                  headings={preview.headings}
                  activeSectionId={activeSectionId}
                  onSelectSection={(sectionId) =>
                    setScrollRequest((previous) => ({
                      sectionId,
                      nonce: (previous?.nonce ?? 0) + 1,
                    }))
                  }
                />
              }
            />
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <DocumentSkeleton label="Generating the Spec document" />
        </div>
      )}
    </div>
  )
}

export function AcGenerationView({
  project,
  operation,
}: {
  project: ProjectRecord
  operation: GenerationTargetOperation
}) {
  const navigate = useNavigate()
  const [activeSectionId, setActiveSectionId] = useState<string | null>('ac-scope')
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const partial = operation.progress?.ac?.result

  const workspace = useMemo(() => {
    if (!partial || !isActive(operation)) return null
    return createAcWorkspaceFromGeneration(
      project.id,
      partial,
      undefined,
      project.featureCanvasState?.nodes ?? [],
    )
  }, [isActive(operation), operation, partial, project])

  const groups = useMemo(
    () =>
      workspace
        ? groupCriteriaByModule(workspace.criteria, project.featureCanvasState?.nodes ?? [])
        : [],
    [project.featureCanvasState?.nodes, workspace],
  )
  const headings = useMemo(() => {
    const result = [
      {
        sectionId: 'ac-scope',
        level: 2,
        text: 'Scope',
        index: 0,
      },
    ]
    groups.forEach((group, groupIndex) => {
      result.push({
        sectionId: `gen-ac-group-${group.id}`,
        level: 2,
        text: `${groupIndex + 1}. ${group.title}`,
        index: result.length,
      })
      for (const criterion of group.criteria) {
        result.push({
          sectionId: `gen-ac-${criterion.id}`,
          level: 3,
          text: `${criterion.displayId || criterion.id} ${criterion.title}`,
          index: result.length,
        })
      }
    })
    return result
  }, [groups])

  const backToSpec = () =>
    void navigate({ to: '/projects/$projectId/prd', params: { projectId: project.id } })

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {isActive(operation) ? <GenerationStatusStrip operation={operation} /> : null}
      {operation.status === 'failed' || operation.status === 'cancelled' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <GenerationFailurePanel
            operation={operation}
            title="Couldn't generate acceptance criteria"
            description="Your Spec is saved. Try again or return to your document."
            backLabel="Back to Spec"
            onBack={backToSpec}
          />
        </div>
      ) : workspace && groups.length > 0 ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 border-b border-border bg-surface-subtle px-5 py-1.5 text-[12px] leading-[18px] text-foreground-muted">
            Provisional preview · {workspace.criteria.length}{' '}
            {workspace.criteria.length === 1 ? 'validated criterion' : 'validated criteria'} · saved
            only after validation
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <DocumentViewport
              scrollRef={scrollRef}
              scrollTestId="ac-generation-scroll-region"
              banner={
                <DocumentHeaderBanner
                  testId="ac-header-banner"
                  projectName={project.name}
                  subtitle="Acceptance Criteria"
                  artwork={<DocumentBannerArtwork className="h-full w-full" />}
                  className="mb-10"
                />
              }
              tocContent={
                <PrdTableOfContents
                  headings={headings}
                  activeSectionId={activeSectionId}
                  onSelectSection={(sectionId) => {
                    setActiveSectionId(sectionId)
                    globalThis.document
                      .getElementById(sectionId)
                      ?.scrollIntoView({ block: 'start' })
                  }}
                />
              }
            >
              <PrdDocumentFrame>
                <article className="prd-document-body">
                  <section id="ac-scope">
                    <h2>Scope</h2>
                    {workspace.document?.scope && workspace.document.scope.length > 0 ? (
                      <AcDocumentBlocks blocks={workspace.document.scope} className="mt-2" />
                    ) : (
                      <Skeleton className="mt-2 h-4 w-3/4" />
                    )}
                  </section>
                  {groups.map((group, groupIndex) => (
                    <section key={group.id} id={`gen-ac-group-${group.id}`}>
                      <h2>
                        {groupIndex + 1}. {group.title}
                      </h2>
                      {group.criteria.map((criterion) => (
                        <section key={criterion.id} id={`gen-ac-${criterion.id}`}>
                          <h3>
                            {criterion.displayId || criterion.id} {criterion.title}
                          </h3>
                          {criterion.criterionKind === 'rule' && criterion.statement ? (
                            <p className="mt-2">{criterion.statement}</p>
                          ) : (
                            <div className="mt-2">
                              <p>
                                <strong className="font-medium text-foreground">Given</strong>{' '}
                                {criterion.givenText}
                              </p>
                              <p>
                                <strong className="font-medium text-foreground">When</strong>{' '}
                                {criterion.whenText}
                              </p>
                              <p>
                                <strong className="font-medium text-foreground">Then</strong>{' '}
                                {criterion.thenText}
                              </p>
                            </div>
                          )}
                        </section>
                      ))}
                    </section>
                  ))}
                </article>
              </PrdDocumentFrame>
            </DocumentViewport>
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <DocumentSkeleton label="Generating acceptance criteria" />
        </div>
      )}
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

  if (operation.status === 'failed' || operation.status === 'cancelled') {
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
        <GenerationStatusStrip operation={operation} />
        <div className="shrink-0 border-b border-border bg-surface-subtle px-5 py-1.5 text-[12px] leading-[18px] text-foreground-muted">
          Provisional preview · {provisional.screens.length} of {provisional.totalScreens} validated{' '}
          {provisional.totalScreens === 1 ? 'screen' : 'screens'} · saved only after validation
        </div>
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

      <div className="pointer-events-none absolute top-3 left-1/2 z-20 -translate-x-1/2">
        <div className="pointer-events-auto">
          <GenerationStatusStrip
            operation={operation}
            className="flex items-center gap-3 rounded-[9px] border border-border bg-surface/95 px-3 py-1.5 text-[12px] text-foreground shadow-[var(--shadow-composer)] backdrop-blur-sm"
          />
        </div>
      </div>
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
      hierarchy
        .filter((node) => node.kind === 'feature')
        .map((node) => [node.id, node.parentId]),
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
        const parent = feature?.parentId && moduleIds.has(feature.parentId) ? feature.parentId : null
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

  if (operation.status === 'failed' || operation.status === 'cancelled') {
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
      <GenerationStatusStrip operation={operation} />
      <div className="min-h-0 flex-1 overflow-hidden bg-surface">
        {view === 'canvas' ? (
          <BuildMapSkeleton project={project} />
        ) : view === 'kanban' ? (
          <BuildBoardSkeleton />
        ) : operation.progress?.tasks?.provisional ? (
          <div className="flex h-full min-h-0 flex-col overflow-hidden">
            <div className="shrink-0 border-b border-border bg-surface-subtle px-5 py-1.5 text-[12px] leading-[18px] text-foreground-muted">
              Provisional preview · {operation.progress.tasks.provisional.tasks.length} validated{' '}
              {operation.progress.tasks.provisional.tasks.length === 1 ? 'task' : 'tasks'} · saved
              only after validation
            </div>
            <BuildProvisionalPhases provisional={operation.progress.tasks.provisional} />
          </div>
        ) : (
          <BuildPhasesSkeleton phases={operation.progress?.tasks?.phases} />
        )}
      </div>
    </div>
  )
}
