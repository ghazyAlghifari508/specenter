import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { GenerationStateScreen } from '@/components/brand'
import {
  ProjectAssistantBoundary,
  useProjectAssistant,
} from '@/features/project-assistant/project-assistant-provider'
import { ProjectAssistantWorkspacePanel } from '@/features/project-assistant/components/project-assistant-workspace-panel'
import {
  useGenerationOperation,
  useGenerationWorkflow,
} from '@/features/generation/generation-workflow'
import {
  getBuildDraftChanges,
  isActiveGenerationStatus,
  recoverGenerationOperations,
  retryBuildFeature,
  saveBuildDraftChanges,
} from '@/features/generation/generation-manager'
import { GenerationAnnouncement } from '@/features/generation/components/generation-progress'
import { AlertTriangle, X } from 'lucide-react'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import { ArtifactHistoryActions } from '@/components/layout/main-workspace/artifact-history-actions'
import { ArtifactVersionDiff } from '@/components/layout/main-workspace/artifact-version-diff'
import { RestoreArtifactVersionDialog } from '@/components/layout/main-workspace/restore-artifact-version-dialog'
import { VersionHistoryPanel } from '@/components/layout/main-workspace/version-history-panel'
import { useToast } from '@/components/ui/toast'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useWorkspaceImplementationActions } from '@/features/project-handoff/hooks/use-workspace-implementation'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { getCommittedCriteria } from '@/features/tasks/domain/task-criteria'
import {
  useApplyBuildProposalMutation,
  useMutateBuildPlanMutation,
  useMutateBuildProgressMutation,
  useProjectQuery,
  useRestoreBuildVersionMutation,
  useSaveBuildLayoutMutation,
} from '@/features/projects/hooks/use-projects'
import { writeDeferredBuildState, extractDeferredBuildState } from '@/services/project-artifacts'
import {
  applyBuildDraftChanges,
  EMPTY_BUILD_DRAFT_CHANGES,
  recordBuildDraftChanges,
} from './domain/generation/draft-workspace'
import { detectBuildPersistenceActions, listUnsavedBuildActions } from './domain/build-persistence'
import { shouldDeferExternalWorkspaceSync } from './domain/workspace-sync'
import {
  resolveArtifactAvailability,
  resolveDesignApplicability,
} from '@/features/projects/domain/artifact-availability'
import { useSessionStore } from '@/stores/session'
import type { ProjectRecord } from '@/schemas/project'
import {
  normalizeTaskViewId,
  type TaskVersion,
  type TaskViewId,
  type TaskWorkspaceState,
} from '@/schemas/task'
import { computeTaskPlanDiff, getTaskRestoreProgressImpact } from './domain/task-history'
import { TaskHistoryPreview } from './components/task-history-preview'
const TaskCanvas = lazy(() =>
  import('./components/task-canvas').then((module) => ({ default: module.TaskCanvas })),
)
import { DependencyWarningDialog } from './components/dependency-warning-dialog'
import { TaskInspector, type RequirementReference } from './components/task-inspector'
import { TaskKanbanView } from './components/task-kanban-view'
import { TaskPhasesView } from './components/task-phases-view'
import { ProposalReviewDialog } from './components/proposal-review-dialog'
import { TaskWorkspaceToolbar } from './components/task-workspace-toolbar'
import { collectDependencyIssues } from './domain/dependency-validation'
import { useTaskWorkspaceStore } from './store/task-workspace-store'

export interface TaskWorkspacePageProps {
  projectId: string
  initialView?: TaskViewId
}

export function TaskWorkspacePage(props: TaskWorkspacePageProps) {
  return (
    <ProjectAssistantBoundary projectId={props.projectId}>
      <TaskWorkspacePageContent key={props.projectId} {...props} />
    </ProjectAssistantBoundary>
  )
}

function TaskWorkspacePageContent({ projectId, initialView }: TaskWorkspacePageProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const user = useSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, undefined, { liveProgress: true })
  const project = projectQuery.data
  const generation = useGenerationWorkflow(projectId)
  const operation = useGenerationOperation(projectId, 'tasks')
  const savePlanMutation = useMutateBuildPlanMutation(ownerId)
  const saveProgressMutation = useMutateBuildProgressMutation(ownerId)
  const saveLayoutMutation = useSaveBuildLayoutMutation(ownerId)
  const applyProposalMutation = useApplyBuildProposalMutation(ownerId)
  const restoreVersionMutation = useRestoreBuildVersionMutation(ownerId)

  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const draft = useTaskWorkspaceStore((state) => state.draft)
  const showDraft = useTaskWorkspaceStore((state) => state.showDraft)
  const storeProjectId = useTaskWorkspaceStore((state) => state.projectId)
  const saveStatus = useTaskWorkspaceStore((state) => state.saveStatus)
  const saveError = useTaskWorkspaceStore((state) => state.saveError)
  const errorMessage = useTaskWorkspaceStore((state) => state.errorMessage)
  const initialize = useTaskWorkspaceStore((state) => state.initializeProjectTasks)
  const reset = useTaskWorkspaceStore((state) => state.resetTaskStore)
  const markSaving = useTaskWorkspaceStore((state) => state.markSaving)
  const markSaved = useTaskWorkspaceStore((state) => state.markSaved)
  const markSaveError = useTaskWorkspaceStore((state) => state.markSaveError)
  const continueFromSaved = useTaskWorkspaceStore((state) => state.continueFromSaved)
  const clearError = useTaskWorkspaceStore((state) => state.clearError)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const setActiveView = useTaskWorkspaceStore((state) => state.setActiveView)
  const reviewProposal = useTaskWorkspaceStore((state) => state.reviewProposal)
  const proposalReviewId = useTaskWorkspaceStore((state) => state.proposalReviewId)
  const dismissCliNotice = useTaskWorkspaceStore((state) => state.dismissCliNotice)
  const cliNotice = workspace?.cli.incomingNotice ?? null
  // R38.36 §33: derived mismatch between the Design version this plan was
  // generated against and the current committed Design. One muted line; it
  // never blocks work, carries no warning styling, and mutates no task state.
  const currentDesignVersionId = project?.designGenerationResult?.versionId
  const designChanged = Boolean(
    workspace?.source.designRevision &&
    currentDesignVersionId &&
    workspace.source.designRevision !== currentDesignVersionId,
  )
  const designScreenNames = new Map(
    (project?.designGenerationResult?.screens ?? []).map((screen) => [screen.id, screen.name]),
  )
  // R39.2: committed AC criteria for the shared inspector's Criteria tab,
  // resolved read-only against the current project (never copied onto tasks).
  const committedCriteria = useMemo(
    () =>
      project ? getCommittedCriteria(project, project.featureCanvasState?.nodes ?? []) : undefined,
    [project],
  )
  const assistant = useProjectAssistant()
  const {
    activateArtifact,
    consumePendingReview,
    pendingReview,
    assistantOpen,
    setAssistantOpen,
    setTarget,
    setSelectedContext,
  } = assistant
  useEffect(() => {
    void activateArtifact('tasks')
  }, [activateArtifact])
  useEffect(() => {
    const proposalId = consumePendingReview('tasks')
    if (proposalId) reviewProposal(proposalId)
  }, [consumePendingReview, pendingReview, reviewProposal])
  const [activePanel, setActivePanel] = useState<WorkspacePanelId>(null)
  const [historyView, setHistoryView] = useState<{
    projectId: string
    versionId: string | null
    mode: 'preview' | 'compare'
  }>({ projectId, versionId: null, mode: 'preview' })
  const [restoreVersionId, setRestoreVersionId] = useState<string | null>(null)
  const [isRestoringVersion, setIsRestoringVersion] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const restoreInFlightRef = useRef(false)
  const initializedRef = useRef<string | null>(null)
  const lastPersistedRef = useRef<TaskWorkspaceState | null>(null)
  const deferredSnapshotRef = useRef<string | null>(null)
  const persistingRef = useRef(false)
  /** The workspace whose save failed; it waits for Retry save or another change. */
  const failedSaveRef = useRef<TaskWorkspaceState | null>(null)
  const [retryToken, setRetryToken] = useState(0)

  // Generation, interruption and the saved plan are states of one workspace, so
  // its canvas, viewport and selection carry through all of them.
  // A refetch can bring the accepted plan before the changes made on its draft are
  // part of it, so the draft stays until the operation has saved both.
  const draftOperation =
    project &&
    operation &&
    (!resolveArtifactAvailability(project).tasks || isActiveGenerationStatus(operation.status))
      ? operation
      : undefined
  const draftDocument = draftOperation?.progress?.tasks?.provisional
  const draftActive = Boolean(draftOperation && isActiveGenerationStatus(draftOperation.status))
  const isDraft = draftOperation !== undefined
  useEffect(() => {
    if (project) void recoverGenerationOperations(project)
  }, [project])
  useEffect(() => {
    if (!isDraft) return
    showDraft({
      projectId,
      document: draftDocument,
      changes: getBuildDraftChanges(projectId) ?? EMPTY_BUILD_DRAFT_CHANGES,
      active: draftActive,
    })
  }, [isDraft, draftDocument, draftActive, projectId, showDraft])
  const retryFeature = useCallback(
    (featureId: string) => void retryBuildFeature(projectId, featureId),
    [projectId],
  )

  const deferExternalSync = shouldDeferExternalWorkspaceSync({
    sameProject: storeProjectId === projectId,
    hasLocalWorkspace: workspace !== null,
    saveStatus,
  })
  useEffect(() => {
    if (!project || isDraft) {
      return
    }
    if (draft && !project.taskWorkspaceState) {
      // The draft was dismissed and nothing was saved.
      reset()
      return
    }
    const key = `${projectId}:${project.taskWorkspaceState?.source.generationOperationId ?? project.taskGenerationResult?.operationId ?? 'none'}:${project.taskWorkspaceState?.updatedAt ?? ''}`
    if (initializedRef.current === key && storeProjectId === projectId && workspace) {
      return
    }
    // A background progress refresh must never clobber unsaved local Build
    // edits. While a save is in flight or pending, defer applying the newer
    // server snapshot until the pending mutation settles.
    if (deferExternalSync && !draft) {
      return
    }
    if (storeProjectId !== projectId) {
      reset()
    }
    if (project.taskWorkspaceState) {
      const accepted = project.taskWorkspaceState
      // A change made after the draft was handed over is not in the saved plan
      // yet; it is persisted from there like any other.
      const late =
        draft && workspace && useTaskWorkspaceStore.getState().saveStatus === 'dirty'
          ? recordBuildDraftChanges(EMPTY_BUILD_DRAFT_CHANGES, workspace)
          : null
      initialize(projectId, late ? applyBuildDraftChanges(accepted, late) : accepted)
    } else if (project.taskGenerationResult) {
      initialize(projectId, initializeTaskWorkspace(projectId, project.taskGenerationResult))
    }
    // Keep the raw canonical state as the persistence baseline so a one-time
    // normalization (legacy layoutVersion / recomputed positions) is saved
    // through the narrow layout mutation instead of staying in memory only.
    lastPersistedRef.current =
      project.taskWorkspaceState ?? useTaskWorkspaceStore.getState().workspace
    initializedRef.current = key
  }, [
    project,
    projectId,
    initialize,
    reset,
    storeProjectId,
    workspace,
    deferExternalSync,
    isDraft,
    draft,
  ])

  useEffect(() => {
    if (!initialView || !workspace || storeProjectId !== projectId) {
      return
    }
    // R39.1 §18: legacy `list` requests resolve to Phases; an explicit valid
    // Map/Board intent is preserved, and the view is never reset on re-render.
    const targetView = normalizeTaskViewId(initialView)
    if (workspace.activeView !== targetView) {
      setActiveView(targetView)
    }
  }, [initialView, workspace, storeProjectId, projectId, setActiveView])

  useEffect(() => {
    if (!workspace || !project || draft) {
      return
    }
    // Deferred-only metadata (conversations, unaccepted proposals, prototype
    // CLI simulation) is browser-local; it never writes canonical Build state.
    const deferred = extractDeferredBuildState(workspace)
    const serialized = JSON.stringify(deferred)
    if (deferredSnapshotRef.current === serialized) return
    deferredSnapshotRef.current = serialized
    try {
      writeDeferredBuildState(project.ownerId, projectId, deferred)
    } catch {
      // Deferred metadata is best-effort; canonical state is unaffected.
    }
  }, [workspace, project, projectId, draft])

  useEffect(() => {
    // Changes on an unsaved plan have no canonical record yet. They are kept
    // with its generation and written once the plan is saved. The view the draft
    // is shown in is one of them: a saved plan would otherwise open in Phases and
    // take the canvas away from a user who only watched it.
    if (!draft || !isDraft || !workspace) return
    if (saveStatus !== 'dirty' && getBuildDraftChanges(projectId)?.activeView) return
    const kept = saveBuildDraftChanges(
      projectId,
      recordBuildDraftChanges(
        getBuildDraftChanges(projectId) ?? EMPTY_BUILD_DRAFT_CHANGES,
        workspace,
      ),
    )
    // Otherwise the change stays unsaved and is written to the saved plan.
    if (kept) markSaved()
  }, [draft, isDraft, workspace, saveStatus, projectId, markSaved])

  useEffect(() => {
    if (!workspace || !project || draft || storeProjectId !== projectId) return
    if (restoreInFlightRef.current || persistingRef.current) return
    if (failedSaveRef.current === workspace) return
    const previous = lastPersistedRef.current
    if (!previous) return
    const actions = detectBuildPersistenceActions(previous, workspace)
    if (actions.length === 0) {
      lastPersistedRef.current = workspace
      if (useTaskWorkspaceStore.getState().saveStatus === 'dirty') {
        markSaved()
      }
      return
    }
    const action = actions[0]!
    const snapshot = workspace
    const timer = setTimeout(() => {
      if (restoreInFlightRef.current || persistingRef.current) return
      persistingRef.current = true
      markSaving()
      void (async () => {
        try {
          let savedProject: ProjectRecord | undefined
          const expectedPlanWriteRevision = snapshot.planWriteRevision
          if (action.kind !== 'save-layout' && expectedPlanWriteRevision === undefined) {
            throw new Error('The Build plan revision is unavailable. Reload and try again.')
          }
          if (action.kind === 'save-layout') {
            const expectedLayoutRevision = snapshot.layoutRevision
            if (expectedLayoutRevision === undefined) {
              throw new Error('The Build layout revision is unavailable. Reload and try again.')
            }
            savedProject = await saveLayoutMutation.mutateAsync({
              projectId,
              positions: snapshot.positions,
              viewport: snapshot.viewport,
              viewportInitialized: snapshot.viewportInitialized ?? false,
              activeView: snapshot.activeView,
              selectedTaskId: snapshot.selectedTaskId,
              expectedLayoutRevision,
            })
          } else if (action.kind === 'acknowledge-review') {
            savedProject = await savePlanMutation.mutateAsync({
              projectId,
              mutation: {
                kind: 'acknowledge-review',
                projectId,
                taskId: action.taskId,
                expectedPlanWriteRevision: expectedPlanWriteRevision!,
              },
            })
          } else if (action.kind === 'apply-proposal') {
            const proposal = snapshot.proposals.find((item) => item.id === action.proposalId)
            if (!proposal) throw new Error('The proposal is no longer available.')
            savedProject = await applyProposalMutation.mutateAsync({
              projectId,
              proposalId: proposal.id,
              basePlanRevision: proposal.basePlanRevision,
              sourceRevisionFingerprint: proposal.sourceRevisionFingerprint,
              instruction: proposal.instruction,
              changes: proposal.changes,
              expectedPlanWriteRevision: expectedPlanWriteRevision!,
            })
          } else if (action.kind === 'set-status') {
            const expectedProgressWriteRevision = snapshot.progressWriteRevision
            if (expectedProgressWriteRevision === undefined) {
              throw new Error('The Build progress revision is unavailable. Reload and try again.')
            }
            savedProject = await saveProgressMutation.mutateAsync({
              projectId,
              mutation: {
                kind: 'set-status',
                projectId,
                taskId: action.taskId,
                status: action.status,
                // The store confirms unfinished prerequisites before it applies a status.
                acknowledgeWarning: true,
                expectedProgressWriteRevision,
              },
            })
          } else if (action.kind === 'reorder-board') {
            const expectedProgressWriteRevision = snapshot.progressWriteRevision
            if (expectedProgressWriteRevision === undefined) {
              throw new Error('The Build progress revision is unavailable. Reload and try again.')
            }
            savedProject = await saveProgressMutation.mutateAsync({
              projectId,
              mutation: {
                kind: 'reorder-board',
                projectId,
                kanbanOrder: snapshot.kanbanOrder,
                expectedProgressWriteRevision,
              },
            })
          }
          // 'unsupported-plan-change' stays local-only until a supported
          // canonical mutation exists for it (no UI creates one today).
          failedSaveRef.current = null
          const accepted = savedProject?.taskWorkspaceState
          const store = useTaskWorkspaceStore.getState()
          const current = store.projectId === projectId ? store.workspace : null
          const unsaved =
            accepted && current && (current !== snapshot || actions.length > 1)
              ? listUnsavedBuildActions(accepted, current)
              : []
          if (accepted && current && unsaved.length > 0) {
            // The user changed something during this save, or it covered only one
            // of several changes. The rest is saved next, on the new revisions.
            lastPersistedRef.current = { ...accepted, proposals: current.proposals }
            continueFromSaved(accepted)
          } else {
            lastPersistedRef.current = snapshot
            markSaved()
          }
        } catch (error) {
          failedSaveRef.current = snapshot
          markSaveError(error instanceof Error ? error.message : 'Save failed.')
        } finally {
          persistingRef.current = false
        }
      })()
    }, 500)
    return () => clearTimeout(timer)
  }, [
    workspace,
    project,
    draft,
    projectId,
    storeProjectId,
    retryToken,
    savePlanMutation,
    saveProgressMutation,
    saveLayoutMutation,
    applyProposalMutation,
    markSaving,
    markSaved,
    markSaveError,
    continueFromSaved,
  ])

  function openEditWithAI(taskId: string) {
    selectTask(taskId)
    setActivePanel(null)
    setTarget('tasks')
    setSelectedContext({
      target: 'tasks',
      context: { projectId, selectedTaskIds: [taskId] },
    })
    setAssistantOpen(true)
  }

  function navigateToArtifact(artifact: 'prd' | 'ac' | 'design' | 'tasks') {
    void navigate({
      to:
        artifact === 'prd'
          ? '/projects/$projectId/prd'
          : artifact === 'ac'
            ? '/projects/$projectId/ac'
            : artifact === 'design'
              ? '/projects/$projectId/design'
              : '/projects/$projectId/tasks',
      params: { projectId },
    })
  }

  function navigateRequirement(reference: RequirementReference) {
    if (reference.type === 'Acceptance criterion') {
      void navigate({
        to: '/projects/$projectId/ac',
        params: { projectId },
        search: { criterion: reference.id },
      })
      return
    }
    if (reference.type === 'Capability') {
      void navigate({
        to: '/projects/$projectId/features',
        params: { projectId },
        search: { returnTo: 'tasks', view: workspace?.activeView },
      })
      return
    }
    void navigate({
      to: '/projects/$projectId/prd',
      params: { projectId },
      search: { section: reference.id },
    })
  }

  function togglePanel(panel: Exclude<WorkspacePanelId, null>) {
    if (panel === 'ai') {
      setActivePanel(null)
      setAssistantOpen(!assistantOpen)
      setHistoryView({ projectId, versionId: null, mode: 'preview' })
      return
    }
    setAssistantOpen(false)
    setActivePanel((current) => (current === panel ? null : panel))
    if (panel !== 'history' || activePanel === 'history') {
      setHistoryView({ projectId, versionId: null, mode: 'preview' })
    }
  }

  // Authoritative committed-artifact availability shared with the route guards and navbar.
  const artifactAvailability = resolveArtifactAvailability(project)
  const designNotApplicable = project
    ? resolveDesignApplicability(project) === 'not-applicable'
    : false
  const implementationActions = useWorkspaceImplementationActions(project, {
    tasks: draft ? undefined : workspace?.tasks,
    onExportUnavailable: () => navigateToArtifact('prd'),
  })
  const graphIssues = workspace && !draft ? collectDependencyIssues(workspace.tasks, projectId) : []
  const visiblePanel: WorkspacePanelId = assistantOpen ? 'ai' : activePanel
  const providerTaskContext =
    assistant.selectedContext?.target === 'tasks' ? assistant.selectedContext : null
  const contextTask = providerTaskContext
    ? workspace?.tasks.find((task) => task.id === providerTaskContext.context.selectedTaskIds[0])
    : undefined
  const selectedHistoryView =
    historyView.projectId === projectId
      ? historyView
      : { projectId, versionId: null, mode: 'preview' as const }
  const historyVersion = selectedHistoryView.versionId
    ? (workspace?.versions.find((version) => version.id === selectedHistoryView.versionId) ?? null)
    : null
  const restoreVersion = restoreVersionId
    ? (workspace?.versions.find((version) => version.id === restoreVersionId) ?? null)
    : null
  const compareSections = useMemo(
    () =>
      historyVersion && selectedHistoryView.mode === 'compare' && workspace
        ? computeTaskPlanDiff(historyVersion.tasks, workspace.tasks)
        : [],
    [historyVersion, selectedHistoryView.mode, workspace],
  )
  const restoreImpact =
    workspace && restoreVersion
      ? getTaskRestoreProgressImpact(workspace, restoreVersion)
      : { resetCount: 0, removedCount: 0 }
  const restoreConsequence =
    restoreImpact.resetCount > 0 || restoreImpact.removedCount > 0
      ? `${restoreImpact.resetCount > 0 ? `${restoreImpact.resetCount} completed or active task${restoreImpact.resetCount === 1 ? '' : 's'} will return to To do for review. ` : ''}${restoreImpact.removedCount > 0 ? `${restoreImpact.removedCount} completed or active task${restoreImpact.removedCount === 1 ? '' : 's'} will leave the active plan. ` : ''}Your current plan will remain available in Version History.`
      : undefined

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

  async function confirmTaskVersionRestore(version: TaskVersion | null) {
    if (!version || !workspace || !project || restoreInFlightRef.current) return
    const expectedPlanWriteRevision = workspace.planWriteRevision
    if (expectedPlanWriteRevision === undefined) {
      setRestoreError('The Build plan revision is unavailable. Reload and try again.')
      return
    }
    restoreInFlightRef.current = true
    setIsRestoringVersion(true)
    setRestoreError(null)
    try {
      const updated = await restoreVersionMutation.mutateAsync({
        projectId,
        versionId: version.id,
        expectedPlanWriteRevision,
      })
      if (updated.taskWorkspaceState) {
        initialize(projectId, updated.taskWorkspaceState)
      }
      setHistoryView({ projectId, versionId: null, mode: 'preview' })
      setRestoreVersionId(null)
      toast.add({ title: 'Version restored.', timeout: 5000 })
    } catch {
      setRestoreError(
        "Couldn't restore this plan. Your current plan is unchanged. Check your connection and retry.",
      )
    } finally {
      restoreInFlightRef.current = false
      setIsRestoringVersion(false)
    }
  }

  return (
    <WorkspaceLayout
      projectName={project?.name ?? 'Project'}
      activeArtifact="tasks"
      hasAc={artifactAvailability.ac}
      acNeedsReview={Boolean(project?.downstreamArtifactStatus?.acNeedsReview)}
      hasDesign={artifactAvailability.design}
      designNotApplicable={designNotApplicable}
      hasTasks={artifactAvailability.tasks || isDraft}
      tasksNeedsReview={Boolean(project?.downstreamArtifactStatus?.tasksNeedsReview)}
      saveState={isDraft ? 'saved' : saveStatus === 'dirty' ? 'saving' : saveStatus}
      activePanel={visiblePanel}
      canvasSurface
      implementationEntitled={implementationActions.implementationEntitled}
      implementationAccessLoading={implementationActions.implementationAccessLoading}
      implementationTriggerRef={implementationActions.implementationTriggerRef}
      exportPending={implementationActions.exportPending}
      showProjectContext={false}
      onImplementWithAI={
        artifactAvailability.tasks ? implementationActions.openImplementationPrompt : undefined
      }
      secondaryPanelContent={
        visiblePanel === 'ai' ? (
          <ProjectAssistantWorkspacePanel
            artifactTarget="tasks"
            selectedContext={providerTaskContext}
            contextLabel={providerTaskContext ? (contextTask?.title ?? 'Selected task') : null}
            onClearContext={() => assistant.clearSelectedContext()}
            onReviewProposal={(proposalId) => {
              if (saveStatus === 'saved' && assistant.project?.taskWorkspaceState) {
                initialize(projectId, assistant.project.taskWorkspaceState)
              }
              reviewProposal(proposalId)
            }}
            onNavigateArtifact={navigateToArtifact}
          />
        ) : visiblePanel === 'history' && workspace && !draft ? (
          <VersionHistoryPanel
            versions={workspace.versions
              .filter((version) => version.planRevision !== workspace.planRevision)
              .map((version) => ({
                id: version.id,
                title: version.label,
                createdAt: version.createdAt,
              }))}
            selectedVersionId={selectedHistoryView.versionId}
            artifact="tasks"
            onSelectCurrent={() => setHistoryView({ projectId, versionId: null, mode: 'preview' })}
            onSelectVersion={(versionId) =>
              setHistoryView({ projectId, versionId, mode: 'preview' })
            }
            onClose={() => {
              setActivePanel(null)
              setHistoryView({ projectId, versionId: null, mode: 'preview' })
            }}
          />
        ) : null
      }
      onTogglePanel={togglePanel}
      onClosePanel={() => {
        setActivePanel(null)
        setAssistantOpen(false)
        setHistoryView({ projectId, versionId: null, mode: 'preview' })
      }}
      onSelectArtifact={(target) => {
        if (isDraft && !artifactAvailability[target] && !generation.hasOperation(target)) return
        navigateToArtifact(target)
      }}
      onNavigateFeatureCanvas={() =>
        void navigate({
          to: '/projects/$projectId/workspace/features',
          params: { projectId },
          search: { from: 'tasks' },
        })
      }
      onNavigateTechStack={() =>
        void navigate({
          to: '/projects/$projectId/workspace/tech-stack',
          params: { projectId },
          search: { from: 'tasks' },
        })
      }
      onNavigateDiscovery={() =>
        void navigate({
          to: '/projects/$projectId/workspace/discovery',
          params: { projectId },
          search: { from: 'tasks' },
        })
      }
      onBackToProjects={() => void navigate({ to: '/app' })}
      onOpenExport={implementationActions.exportProjectZip}
      onRetrySave={() => {
        clearError()
        failedSaveRef.current = null
        setRetryToken((token) => token + 1)
      }}
    >
      {!artifactAvailability.tasks && !isDraft && (!workspace || storeProjectId !== projectId) ? (
        <EmptyState
          className="h-full px-6"
          title="No build plan yet"
          description="Generate a build plan from confirmed acceptance criteria to open the Build workspace."
          action={
            <Button size="sm" onClick={() => navigateToArtifact('ac')}>
              Go to acceptance criteria
            </Button>
          }
        />
      ) : !workspace ? (
        <GenerationStateScreen label="Loading Build workspace" className="h-full" />
      ) : historyVersion && selectedHistoryView.mode === 'compare' ? (
        <ArtifactVersionDiff
          historicalLabel={historyVersion.label}
          sections={compareSections}
          onClose={() => setHistoryView({ ...selectedHistoryView, mode: 'preview' })}
        />
      ) : historyVersion ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ArtifactHistoryActions
            versionTitle={historyVersion.label}
            isRestoring={isRestoringVersion}
            onCompare={() => setHistoryView({ ...selectedHistoryView, mode: 'compare' })}
            onRestore={() => {
              setRestoreVersionId(historyVersion.id)
              setRestoreError(null)
            }}
          />
          <TaskHistoryPreview key={historyVersion.id} version={historyVersion} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <TaskWorkspaceToolbar />
            {designChanged ? (
              <div className="flex items-center gap-2 border-b border-border px-4 py-1.5 text-[11px] text-foreground-secondary">
                <span>Design has changed since this build plan was generated.</span>
                <button
                  type="button"
                  className="text-accent-text hover:underline"
                  onClick={() =>
                    void navigate({
                      to: '/projects/$projectId/design',
                      params: { projectId },
                      search: {},
                    })
                  }
                >
                  View design
                </button>
              </div>
            ) : null}
            {graphIssues.length > 0 ? (
              <div className="border-b border-warning/30 bg-warning-subtle px-4 py-1.5 text-[11px] text-warning-text">
                <p className="font-medium">Dependency repair required</p>
                <p>
                  {graphIssues
                    .slice(0, 3)
                    .map((issue) => issue.message)
                    .join(' ')}
                </p>
                <p className="mt-0.5 text-foreground-secondary">
                  Recommended order and AI implementation handoff are unavailable until the graph is
                  repaired.
                </p>
              </div>
            ) : null}
            {errorMessage || saveError ? (
              <div className="flex items-center justify-between gap-2 border-b border-danger/30 bg-danger-soft px-4 py-1.5 text-[11px] text-danger-text">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  {errorMessage ?? saveError}
                </span>
                <button type="button" aria-label="Dismiss error" onClick={clearError}>
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
            {workspace.cli.status === 'failed' ? (
              <div className="border-b border-danger/30 bg-danger-subtle px-4 py-1.5 text-[11px] text-danger-text">
                CLI synchronization failed. Current task progress is preserved.
                {workspace.cli.failureMessage ? ` ${workspace.cli.failureMessage}` : ''}
              </div>
            ) : null}
            {cliNotice ? (
              <div className="flex items-center justify-between gap-2 border-b border-accent/30 bg-accent-subtle px-4 py-1.5 text-[11px] text-accent-text">
                <span>
                  CLI reported {cliNotice.displayId} — {cliNotice.title} → {cliNotice.status}
                </span>
                <button type="button" aria-label="Dismiss CLI notice" onClick={dismissCliNotice}>
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
            {workspace.activeView === 'canvas' ? (
              <Suspense
                fallback={
                  <GenerationStateScreen label="Loading build map" className="min-h-0 flex-1" />
                }
              >
                <TaskCanvas
                  hierarchyNodes={project?.featureCanvasState?.nodes}
                  onRetryFeature={retryFeature}
                />
              </Suspense>
            ) : null}
            {workspace.activeView === 'phases' ? (
              <TaskPhasesView hierarchyNodes={project?.featureCanvasState?.nodes ?? []} />
            ) : null}
            {workspace.activeView === 'kanban' ? (
              <TaskKanbanView hierarchyNodes={project?.featureCanvasState?.nodes ?? []} />
            ) : null}
            {draftOperation && draftActive ? (
              <GenerationAnnouncement operation={draftOperation} project={project} />
            ) : null}
          </div>

          {workspace.selectedTaskId ? (
            <TaskInspector
              hierarchyNodes={project?.featureCanvasState?.nodes ?? []}
              requirementTitles={
                new Map(
                  project?.prdWorkspaceState?.document.sectionMappings.map((section) => [
                    section.sectionId,
                    section.headingText,
                  ]),
                )
              }
              onEditWithAI={draft ? undefined : openEditWithAI}
              onNavigateRequirement={navigateRequirement}
              acceptanceCriteria={committedCriteria}
              criteriaProjectId={projectId}
              designScreens={designScreenNames}
              onNavigateDesignScreen={(screenId) =>
                void navigate({
                  to: '/projects/$projectId/design',
                  params: { projectId },
                  search: { screen: screenId },
                })
              }
              onClose={() => selectTask(null)}
            />
          ) : null}
        </div>
      )}

      <ProposalReviewDialog
        proposalId={proposalReviewId}
        onOpenChange={(open) => !open && reviewProposal(null)}
      />
      <DependencyWarningDialog />
      <RestoreArtifactVersionDialog
        open={Boolean(restoreVersion)}
        artifactName="Build"
        versionTitle={restoreVersion?.label ?? ''}
        isRestoring={isRestoringVersion}
        errorMessage={restoreError}
        consequence={restoreConsequence}
        onOpenChange={(open) => {
          if (!open && !isRestoringVersion) {
            setRestoreVersionId(null)
            setRestoreError(null)
          }
        }}
        onConfirm={() => void confirmTaskVersionRestore(restoreVersion)}
      />
      {implementationActions.dialogs}
    </WorkspaceLayout>
  )
}
