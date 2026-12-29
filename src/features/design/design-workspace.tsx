import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
import { RestoreArtifactVersionDialog } from '@/components/layout/main-workspace/restore-artifact-version-dialog'
import { VersionHistoryPanel } from '@/components/layout/main-workspace/version-history-panel'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ProjectContextPanel } from '@/features/prd/context/project-context-panel'
import {
  ProjectAssistantBoundary,
  useProjectAssistant,
} from '@/features/project-assistant/project-assistant-provider'
import { ProjectAssistantWorkspacePanel } from '@/features/project-assistant/components/project-assistant-workspace-panel'
import { useWorkspaceImplementationActions } from '@/features/project-handoff/hooks/use-workspace-implementation'
import {
  resolveArtifactAvailability,
  resolveDesignApplicability,
  type ProjectArtifactId,
} from '@/features/projects/domain/artifact-availability'
import {
  useProjectQuery,
  useSaveAcWorkspaceMutation,
  useUpdateDesignContentMutation,
  useUpdateDesignLayoutMutation,
} from '@/features/projects/hooks/use-projects'
import type {
  DesignContentCommitInput,
  DesignContentCommitResult,
} from './components/design-canvas'
import { DesignSurface } from './components/design-surface'
import { resolveDesignArtifactScreens } from './domain/artifact-content'
import { designDraftId } from './domain/generation/draft-artifact'
import type { DesignEditElementInfo } from './domain/editing-bridge'
import type { DesignElementTarget } from './domain/content-editing'
import type { DesignScreen, ProjectDesignArtifact } from '@/schemas/design'
import type { SelectedProjectAssistantContext } from '@/schemas/project-assistant'
import { GenerationStateScreen } from '@/components/brand'
import { useSessionStore } from '@/stores/session'
import type { ProjectService } from '@/services/projects'
import { serverProjectService } from '@/services/project-client'
import type { TaskGenerationService } from '@/services/task-generation'
import type { AcWorkspaceState } from '@/schemas/ac'
import type { ProjectRecord } from '@/schemas/project'
import {
  artifactIsOpenable,
  GenerationWorkflowBoundary,
  useGenerationWorkflow,
} from '@/features/generation/generation-workflow'
import { recoverGenerationOperations } from '@/features/generation/generation-manager'
import {
  createAcWorkspaceFromGeneration,
  createEmptyWorkspace,
  normalizeAcWorkspace,
} from '@/features/ac/domain/criteria'

export interface DesignWorkspacePageProps {
  projectId: string
  projectService?: ProjectService
  initialScreenId?: string
  taskGenerationService?: TaskGenerationService
  taskGenerationDelayMs?: number
}

/**
 * Design workspace (R38.34): the canonical Design artifact presented as a
 * functional HTML Design Canvas — committed screens rendered as live,
 * isolated frames with pan/zoom/drag, device switching, Preview, and
 * read-only Code inspection. Initial generation is owned by the AC
 * workspace controller; this page presents the artifact, persists layout
 * state through the project record, and runs "Generate build plan" in place via
 * the shared task-generation controller (no trip through the AC tab).
 */
export function DesignWorkspacePage(props: DesignWorkspacePageProps) {
  return (
    <ProjectAssistantBoundary projectId={props.projectId}>
      <GenerationWorkflowBoundary
        projectId={props.projectId}
        overrides={{
          projectService: props.projectService,
          taskGenerationService: props.taskGenerationService,
          taskGenerationDelayMs: props.taskGenerationDelayMs,
        }}
      >
        <DesignWorkspacePageContent key={props.projectId} {...props} />
      </GenerationWorkflowBoundary>
    </ProjectAssistantBoundary>
  )
}

function DesignWorkspacePageContent({
  projectId,
  projectService = serverProjectService,
  initialScreenId,
}: DesignWorkspacePageProps) {
  const navigate = useNavigate()
  const user = useSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data
  const generation = useGenerationWorkflow(projectId)
  const featureTitles = useMemo(
    () =>
      new Map(
        (project?.featureCanvasState?.nodes ?? []).map((node) => [node.id, node.title] as const),
      ),
    [project?.featureCanvasState?.nodes],
  )

  const assistant = useProjectAssistant()
  const { activateArtifact, assistantOpen, setAssistantOpen } = assistant
  useEffect(() => {
    void activateArtifact('design')
  }, [activateArtifact])

  useEffect(() => {
    if (project) void recoverGenerationOperations(project)
  }, [project])

  const updateDesignLayout = useUpdateDesignLayoutMutation(ownerId, projectService)
  const updateDesignContent = useUpdateDesignContentMutation(ownerId, projectService)
  const implementationActions = useWorkspaceImplementationActions(project)
  const saveAcMutation = useSaveAcWorkspaceMutation(ownerId, projectService)
  const getTaskSnapshot = useCallback((): AcWorkspaceState => {
    if (!project) return createEmptyWorkspace(projectId)
    if (project.acWorkspaceState) {
      return normalizeAcWorkspace(project.acWorkspaceState, project.id)
    }
    if (project.acceptanceCriteriaGenerationResult) {
      return createAcWorkspaceFromGeneration(
        project.id,
        project.acceptanceCriteriaGenerationResult,
        undefined,
        project.featureCanvasState?.nodes ?? [],
      )
    }
    return createEmptyWorkspace(project.id)
  }, [project, projectId])
  const persistTaskSnapshot = useCallback(
    async (snapshot: AcWorkspaceState): Promise<ProjectRecord | null> => {
      if (!project) return null
      try {
        return await saveAcMutation.mutateAsync({
          projectId: project.id,
          acWorkspaceState: snapshot,
          expectedWriteRevision: project.acWriteRevision ?? 0,
        })
      } catch {
        return null
      }
    },
    [project, saveAcMutation],
  )
  const [activePanel, setActivePanel] = useState<WorkspacePanelId>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [proposalError, setProposalError] = useState<string | null>(null)
  const [historyVersionId, setHistoryVersionId] = useState<string | null>(null)
  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [isRestoring, setIsRestoring] = useState(false)
  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null)

  const artifact = project?.designGenerationResult ?? null
  const historyEntries = artifact?.history ?? []
  const selectedHistoryEntry = historyVersionId
    ? (historyEntries.find((entry) => entry.id === historyVersionId) ?? null)
    : null
  const reviewProposal =
    reviewProposalId && artifact
      ? ((artifact.proposals ?? []).find((proposal) => proposal.id === reviewProposalId) ?? null)
      : null
  const displayedArtifact = useMemo<ProjectDesignArtifact | null>(() => {
    if (!artifact) return null
    if (selectedHistoryEntry) {
      return {
        id: artifact.id,
        projectId: artifact.projectId,
        versionId: selectedHistoryEntry.versionId,
        sourceReferences: selectedHistoryEntry.sourceReferences,
        designDirection: selectedHistoryEntry.designDirection,
        screens: selectedHistoryEntry.screens,
        canvasState: artifact.canvasState,
        createdAt: selectedHistoryEntry.createdAt,
        updatedAt: selectedHistoryEntry.createdAt,
      }
    }
    if (reviewProposal && reviewProposal.status === 'ready') {
      const proposedById = new Map(
        reviewProposal.proposedScreens.map((screen) => [screen.id, screen.html]),
      )
      return {
        ...artifact,
        screens: artifact.screens.map((screen) => {
          const html = proposedById.get(screen.id)
          return html !== undefined ? { ...screen, html } : screen
        }),
      }
    }
    return artifact
  }, [artifact, selectedHistoryEntry, reviewProposal])
  const previewReadOnly =
    selectedHistoryEntry !== null || (reviewProposal?.status === 'ready' && reviewProposal !== null)
  const activeHistoryVersionId = selectedHistoryEntry ? historyVersionId : null

  const startBuildGeneration = async () => {
    if (!project || generation.isActive('tasks')) return
    if (artifactAvailability.tasks) {
      navigateToArtifact('tasks')
      return
    }
    const snapshot = getTaskSnapshot()
    const activeDocument = project.prdWorkspaceState?.document ?? null
    const check = generation.checkTaskGenerationPreconditions({
      project,
      workspace: snapshot,
      document: activeDocument,
    })
    if (!check.ok) {
      if (check.kind === 'drift') {
        void navigate({ to: '/projects/$projectId/ac', params: { projectId } })
        return
      }
      setActionError(check.message)
      return
    }
    if (!activeDocument) {
      setActionError('A confirmed Spec is required before generating tasks.')
      return
    }
    setActionError(null)
    const savedProject = await persistTaskSnapshot(normalizeAcWorkspace(snapshot, project.id))
    if (!savedProject) {
      setActionError(
        'Acceptance criteria could not be saved before task generation. Retry the save, then try again.',
      )
      return
    }
    const started = generation.startTaskGeneration({
      project: savedProject,
      workspace: savedProject.acWorkspaceState ?? snapshot,
      document: activeDocument,
    })
    if (!started.ok) {
      setActionError(started.error ?? "Couldn't start build plan generation.")
      return
    }
    await navigate({ to: '/projects/$projectId/tasks', params: { projectId } })
  }
  const visiblePanel: WorkspacePanelId = assistantOpen ? 'ai' : activePanel

  const artifactAvailability = resolveArtifactAvailability(project)
  const designNotApplicable = project
    ? resolveDesignApplicability(project) === 'not-applicable'
    : false
  const hasScreens = (artifact?.screens.length ?? 0) > 0

  function navigateToArtifact(artifactId: ProjectArtifactId) {
    void navigate({
      to:
        artifactId === 'prd'
          ? '/projects/$projectId/prd'
          : artifactId === 'ac'
            ? '/projects/$projectId/ac'
            : artifactId === 'design'
              ? '/projects/$projectId/design'
              : '/projects/$projectId/tasks',
      params: { projectId },
    })
  }

  function togglePanel(panel: Exclude<WorkspacePanelId, null>) {
    if (panel === 'ai') {
      setActivePanel(null)
      setAssistantOpen(!assistantOpen)
      return
    }
    setAssistantOpen(false)
    setActivePanel((current) => (current === panel ? null : panel))
  }

  async function handleCommitContent(
    input: DesignContentCommitInput,
  ): Promise<DesignContentCommitResult> {
    if (!project) return { ok: false, error: 'Project no longer exists.' }
    try {
      const updated = await updateDesignContent.mutateAsync({
        projectId: project.id,
        baseVersionId: input.baseVersionId,
        screens: input.screens,
        title: input.title,
        source: input.source,
        ...(input.proposalId ? { proposalId: input.proposalId } : {}),
        ...(project.designWriteRevision !== undefined
          ? { expectedWriteRevision: project.designWriteRevision }
          : {}),
      })
      const nextArtifact = updated.designGenerationResult
      if (!nextArtifact) {
        return { ok: false, error: "Design couldn't be saved." }
      }
      return { ok: true, versionId: nextArtifact.versionId }
    } catch (cause) {
      return {
        ok: false,
        error: cause instanceof Error ? cause.message : "Couldn't save the design change.",
      }
    }
  }

  /**
   * The version a selected frame belongs to. A frame of the draft is bound to
   * the draft; the assistant moves it to the accepted design.
   */
  function contextSource(): { id: string; versionId: string } | null {
    if (!designPending) return artifact
    const id = designDraftId(projectId)
    return { id, versionId: id }
  }

  function attachFrameContext(screen: DesignScreen) {
    const source = contextSource()
    if (!project || !source) return
    if (designPending && !screen.html) {
      // Nothing to talk about yet; only the previous selection ends.
      handleFrameSelectionChange(screen)
      return
    }
    const context: SelectedProjectAssistantContext = {
      target: 'design',
      context: {
        projectId: project.id,
        artifactId: source.id,
        versionId: source.versionId,
        sourceRevision: source.versionId,
        screenId: screen.id,
        screenName: screen.name,
        scope: 'frame',
      },
    }
    assistant.setSelectedContext(context)
    setAssistantOpen(true)
  }

  function attachElementContext(screen: DesignScreen, element: DesignEditElementInfo) {
    const source = contextSource()
    if (!project || !source) return
    const context: SelectedProjectAssistantContext = {
      target: 'design',
      context: {
        projectId: project.id,
        artifactId: source.id,
        versionId: source.versionId,
        sourceRevision: source.versionId,
        screenId: screen.id,
        screenName: screen.name,
        scope: 'element',
        elementId: element.elementId,
        elementKind: element.kind,
        elementLabel: element.label,
        elementPath: element.path,
        elementTag: element.tag,
        elementSignature: element.signature,
      },
    }
    assistant.setSelectedContext(context)
    setAssistantOpen(true)
  }

  function sameSelectedElement(
    context: Extract<SelectedProjectAssistantContext, { target: 'design' }>['context'],
    screen: DesignScreen,
    element: DesignEditElementInfo,
  ): boolean {
    if (context.screenId !== screen.id) return false
    if (context.scope !== 'element') return false
    if (context.elementId && element.elementId) return context.elementId === element.elementId
    return (
      context.elementSignature === element.signature && (context.elementTag ?? '') === element.tag
    )
  }

  function handleFrameSelectionChange(screen: DesignScreen | null) {
    const current = assistant.selectedContext
    if (!current || current.target !== 'design') return
    if (!screen || current.context.screenId !== screen.id) {
      assistant.clearSelectedContext()
    }
  }

  function handleElementSelectionChange(screen: DesignScreen, element: DesignEditElementInfo) {
    const current = assistant.selectedContext
    if (!current || current.target !== 'design') return
    if (!sameSelectedElement(current.context, screen, element)) {
      assistant.clearSelectedContext()
    }
  }

  function handleElementSelectionCleared() {
    const current = assistant.selectedContext
    if (current?.target === 'design' && current.context.scope === 'element') {
      assistant.clearSelectedContext()
    }
  }

  function handleElementDeleted(screen: DesignScreen, target: DesignElementTarget) {
    const current = assistant.selectedContext
    if (!current || current.target !== 'design' || current.context.scope !== 'element') return
    if (current.context.screenId !== screen.id) return
    if (
      (target.elementId && current.context.elementId === target.elementId) ||
      (!target.elementId &&
        current.context.elementSignature === target.signature &&
        current.context.elementTag === target.tag)
    ) {
      assistant.clearSelectedContext()
    }
  }

  function handleCanvasDeselect() {
    if (assistant.selectedContext?.target === 'design') {
      assistant.clearSelectedContext()
    }
  }

  async function handleRestoreVersion() {
    if (!project || !artifact || !selectedHistoryEntry || isRestoring) return
    setIsRestoring(true)
    setRestoreError(null)
    try {
      const historicalArtifact: ProjectDesignArtifact = {
        ...artifact,
        versionId: selectedHistoryEntry.versionId,
        sourceReferences: selectedHistoryEntry.sourceReferences,
        designDirection: selectedHistoryEntry.designDirection,
        screens: selectedHistoryEntry.screens,
        createdAt: selectedHistoryEntry.createdAt,
        updatedAt: selectedHistoryEntry.createdAt,
      }
      const currentScreenIds = new Set(artifact.screens.map((screen) => screen.id))
      const restoredScreens = resolveDesignArtifactScreens(historicalArtifact)
        .filter((screen) => currentScreenIds.has(screen.id))
        .map((screen) => ({ id: screen.id, html: screen.html ?? '' }))
      if (restoredScreens.length === 0) {
        throw new Error('No screens from this version can be restored.')
      }
      const updated = await updateDesignContent.mutateAsync({
        projectId: project.id,
        baseVersionId: artifact.versionId,
        versionId: selectedHistoryEntry.id,
        screens: restoredScreens,
        title: `Restore ${selectedHistoryEntry.title}`,
        source: 'restored',
        ...(project.designWriteRevision !== undefined
          ? { expectedWriteRevision: project.designWriteRevision }
          : {}),
      })
      if (!updated.designGenerationResult) {
        throw new Error("Design couldn't be restored.")
      }
      setRestoreDialogOpen(false)
      setHistoryVersionId(null)
    } catch (cause) {
      setRestoreError(cause instanceof Error ? cause.message : "Couldn't restore this version.")
    } finally {
      setIsRestoring(false)
    }
  }

  async function handleApplyReviewProposal(proposalId: string) {
    setProposalError(null)
    try {
      await assistant.applyProposal(proposalId)
      setReviewProposalId(null)
    } catch (cause) {
      setProposalError(
        cause instanceof Error ? cause.message : "Couldn't apply the design proposal.",
      )
    }
  }

  async function handleDiscardReviewProposal(proposalId: string) {
    setProposalError(null)
    try {
      await assistant.discardProposal(proposalId)
      setReviewProposalId(null)
    } catch (cause) {
      setProposalError(
        cause instanceof Error ? cause.message : "Couldn't discard the design proposal.",
      )
    }
  }

  if (!project && !projectQuery.isLoading) {
    return (
      <main className="flex h-screen flex-col items-center justify-center gap-3 bg-background px-5 text-center">
        <AlertTriangle className="size-5 text-warning" aria-hidden="true" />
        <h1 className="text-[18px] font-semibold text-foreground">Project unavailable</h1>
        <p className="max-w-[460px] text-[12px] text-foreground-secondary">
          The project may have been deleted or you may no longer have access to it. Return to your
          projects to continue.
        </p>
        <Button size="sm" onClick={() => void navigate({ to: '/app' })}>
          Back to projects
        </Button>
      </main>
    )
  }

  // The draft stays on screen until the changes made on it are saved as well.
  const designOperation = generation.operations.design
  const designSaving =
    designOperation?.status === 'saving' || designOperation?.failureKind === 'save-failed'
  const designPending = Boolean(designOperation) && (!hasScreens || designSaving)

  return (
    <>
      <WorkspaceLayout
        projectName={project?.name ?? 'Project'}
        activeArtifact="design"
        hasAc={artifactAvailability.ac}
        acNeedsReview={Boolean(project?.downstreamArtifactStatus?.acNeedsReview)}
        hasDesign={artifactIsOpenable('design', artifactAvailability.design, generation.operations)}
        designNotApplicable={designNotApplicable}
        hasTasks={artifactIsOpenable('tasks', artifactAvailability.tasks, generation.operations)}
        tasksNeedsReview={Boolean(project?.downstreamArtifactStatus?.tasksNeedsReview)}
        saveState="saved"
        activePanel={visiblePanel}
        canvasSurface
        primaryActionDisabled={
          generation.isActive('design') || generation.isActive('tasks') || previewReadOnly
        }
        implementationEntitled={implementationActions.implementationEntitled}
        implementationAccessLoading={implementationActions.implementationAccessLoading}
        implementationTriggerRef={implementationActions.implementationTriggerRef}
        exportPending={implementationActions.exportPending}
        onImplementWithAI={implementationActions.openImplementationPrompt}
        secondaryPanelContent={
          visiblePanel === 'ai' ? (
            <ProjectAssistantWorkspacePanel
              artifactTarget="design"
              selectedContext={assistant.selectedContext}
              onClearContext={() => assistant.clearSelectedContext()}
              onReviewProposal={(proposalId) => setReviewProposalId(proposalId)}
              onNavigateArtifact={navigateToArtifact}
            />
          ) : visiblePanel === 'history' ? (
            <VersionHistoryPanel
              artifact="design"
              versions={historyEntries.map((entry) => ({
                id: entry.id,
                title: entry.title,
                createdAt: entry.createdAt,
              }))}
              selectedVersionId={activeHistoryVersionId}
              onSelectCurrent={() => setHistoryVersionId(null)}
              onSelectVersion={(versionId) => {
                setHistoryVersionId(versionId)
                if (assistant.selectedContext?.target === 'design') {
                  assistant.clearSelectedContext()
                }
              }}
              onClose={() => setActivePanel(null)}
            />
          ) : visiblePanel === 'context' && project ? (
            <ProjectContextPanel
              project={project}
              onOpenFeatureCanvas={() =>
                void navigate({
                  to: '/projects/$projectId/features',
                  params: { projectId },
                  search: { returnTo: 'design' },
                })
              }
              onClose={() => setActivePanel(null)}
            />
          ) : null
        }
        onTogglePanel={togglePanel}
        onClosePanel={() => {
          setActivePanel(null)
          setAssistantOpen(false)
        }}
        onSelectArtifact={(target) => {
          const openable = artifactAvailability[target] || Boolean(generation.operations[target])
          if (!openable) return
          navigateToArtifact(target)
        }}
        onNavigateFeatureCanvas={() =>
          void navigate({
            to: '/projects/$projectId/workspace/features',
            params: { projectId },
            search: { from: 'design' },
          })
        }
        onNavigateTechStack={() =>
          void navigate({
            to: '/projects/$projectId/workspace/tech-stack',
            params: { projectId },
            search: { from: 'design' },
          })
        }
        onNavigateDiscovery={() =>
          void navigate({
            to: '/projects/$projectId/workspace/discovery',
            params: { projectId },
            search: { from: 'design' },
          })
        }
        onBackToProjects={() => void navigate({ to: '/app' })}
        onOpenExport={implementationActions.exportProjectZip}
        onPrimaryAction={() => void startBuildGeneration()}
      >
        <div className="flex h-full min-h-0 flex-col">
          {actionError ? (
            <div
              role="alert"
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-danger/35 bg-danger-soft/25 px-4 py-2 text-[12px] text-foreground"
            >
              <span>{actionError}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void startBuildGeneration()}
                  className="rounded-[6px] border border-border px-2 py-1 text-[11px] font-medium text-foreground hover:bg-surface-hover"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  className="rounded-[6px] px-2 py-1 text-[11px] font-medium text-foreground-secondary hover:text-foreground"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : null}
          {proposalError ? (
            <div
              role="alert"
              className="flex shrink-0 items-center justify-between gap-2 border-b border-danger/35 bg-danger-soft/25 px-4 py-2 text-[12px] text-foreground"
            >
              <span>{proposalError}</span>
              <button
                type="button"
                onClick={() => setProposalError(null)}
                className="rounded-[6px] px-2 py-1 text-[11px] font-medium text-foreground-secondary hover:text-foreground"
              >
                Dismiss
              </button>
            </div>
          ) : null}
          {project?.designNeedsReview ? (
            <div
              role="status"
              data-testid="design-source-review-banner"
              className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-4 py-2 text-[12px] text-foreground-secondary"
            >
              <AlertTriangle className="size-3.5 shrink-0 text-warning" aria-hidden="true" />
              <span>
                The Spec, acceptance criteria, scope or design direction changed after this design
                was generated. The existing design is preserved; review the sources before
                regenerating or editing.
              </span>
            </div>
          ) : null}
          {selectedHistoryEntry && artifact ? (
            <div
              role="status"
              data-testid="design-history-preview-banner"
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-accent/40 bg-accent-soft/30 px-4 py-2 text-[12px] text-foreground"
            >
              <span>
                Viewing {selectedHistoryEntry.title} — read-only preview. Edits apply only to the
                current version.
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setHistoryVersionId(null)}
                >
                  Return to current
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setRestoreError(null)
                    setRestoreDialogOpen(true)
                  }}
                >
                  Restore
                </Button>
              </div>
            </div>
          ) : null}
          {reviewProposal && !selectedHistoryEntry ? (
            <div
              role="status"
              data-testid="design-proposal-review"
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2 text-[12px] text-foreground"
            >
              <div className="min-w-0">
                <span className="font-medium">
                  {reviewProposal.status === 'ready'
                    ? 'Reviewing proposed design changes'
                    : `Design proposal (${reviewProposal.status})`}
                </span>
                <span className="text-foreground-secondary">{reviewProposal.assistantSummary}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {reviewProposal.status === 'ready' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={assistant.isGenerating}
                    onClick={() => void handleApplyReviewProposal(reviewProposal.id)}
                  >
                    Apply
                  </Button>
                ) : null}
                {reviewProposal.status === 'ready' || reviewProposal.status === 'apply-failed' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={assistant.isGenerating}
                    onClick={() => void handleDiscardReviewProposal(reviewProposal.id)}
                  >
                    Discard
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setReviewProposalId(null)}
                >
                  Close
                </Button>
              </div>
            </div>
          ) : null}
          <div className="min-h-0 flex-1 overflow-hidden">
            {projectQuery.isLoading && !project ? (
              <GenerationStateScreen label="Loading design" className="h-full" />
            ) : project && (hasScreens || designPending) ? (
              <DesignSurface
                project={project}
                artifact={designPending ? null : displayedArtifact}
                readOnly={previewReadOnly}
                initialScreenId={initialScreenId}
                featureTitles={featureTitles}
                onPersistLayout={
                  previewReadOnly
                    ? () => undefined
                    : (patch) =>
                        updateDesignLayout.mutate({
                          projectId,
                          ...patch,
                          ...(project?.designLayoutRevision !== undefined
                            ? { expectedLayoutRevision: project.designLayoutRevision }
                            : {}),
                        })
                }
                onCommitContent={previewReadOnly ? undefined : handleCommitContent}
                onAttachFrameContext={previewReadOnly ? undefined : attachFrameContext}
                onFrameSelectionChange={previewReadOnly ? undefined : handleFrameSelectionChange}
                onAttachElementContext={previewReadOnly ? undefined : attachElementContext}
                onElementSelectionChange={
                  previewReadOnly ? undefined : handleElementSelectionChange
                }
                onElementSelectionCleared={
                  previewReadOnly ? undefined : handleElementSelectionCleared
                }
                onElementDeleted={previewReadOnly ? undefined : handleElementDeleted}
                onCanvasDeselect={previewReadOnly ? undefined : handleCanvasDeselect}
              />
            ) : (
              <div className="flex h-full items-center justify-center p-6">
                <EmptyState
                  size="full"
                  title="No designs yet"
                  description="Generate application screens from your specification and acceptance criteria."
                />
              </div>
            )}
          </div>
        </div>
      </WorkspaceLayout>
      <RestoreArtifactVersionDialog
        open={restoreDialogOpen}
        versionTitle={selectedHistoryEntry?.title ?? ''}
        artifactName="design"
        isRestoring={isRestoring}
        errorMessage={restoreError}
        consequence="This creates a new current Design version. Existing history entries stay available, and Spec, Acceptance Criteria, and Build tasks are not modified."
        onOpenChange={(open) => {
          if (!isRestoring) setRestoreDialogOpen(open)
        }}
        onConfirm={() => void handleRestoreVersion()}
      />
      {implementationActions.dialogs}
    </>
  )
}
