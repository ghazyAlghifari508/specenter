import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  ProjectAssistantBoundary,
  useProjectAssistant,
} from '@/features/project-assistant/project-assistant-provider'
import { ProjectAssistantWorkspacePanel } from '@/features/project-assistant/components/project-assistant-workspace-panel'
import { AlertTriangle, ListChecks, X } from 'lucide-react'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import { ArtifactHistoryActions } from '@/components/layout/main-workspace/artifact-history-actions'
import { ArtifactVersionDiff } from '@/components/layout/main-workspace/artifact-version-diff'
import { RestoreArtifactVersionDialog } from '@/components/layout/main-workspace/restore-artifact-version-dialog'
import { VersionHistoryPanel } from '@/components/layout/main-workspace/version-history-panel'
import { useToast } from '@/components/ui/toast'
import { useBillingQuery } from '@/features/billing/hooks/use-billing'
import { hasActivePaidEntitlement } from '@/features/billing/domain/billing-schema'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
import { Button } from '@/components/ui/button'
import {
  getExportAvailability,
  getImplementationReadiness,
} from './domain/implementation-readiness'
import { buildImplementationPrompt } from '@/features/project-handoff/domain/implementation-prompt'
import { ImplementationPromptDialog } from '@/features/project-handoff/components/implementation-prompt-dialog'
import { PricingModal } from '@/features/billing/components/pricing-modal'
import {
  downloadPreparedProjectArchive,
  prepareProjectArchive,
} from '@/features/project-export/domain/file-generation'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import {
  useProjectQuery,
  useSaveTaskWorkspaceMutation,
} from '@/features/projects/hooks/use-projects'
import { resolveArtifactAvailability } from '@/features/projects/domain/artifact-availability'
import { useMockSessionStore } from '@/stores/mock-session'
import type { TaskVersion } from '@/schemas/task'
import {
  computeTaskPlanDiff,
  getTaskRestoreProgressImpact,
  restoreTaskVersion as restoreTaskPlan,
} from './domain/task-history'
import { TaskHistoryPreview } from './components/task-history-preview'
const TaskCanvas = lazy(() =>
  import('./components/task-canvas').then((module) => ({ default: module.TaskCanvas })),
)
import { DependencyWarningDialog } from './components/dependency-warning-dialog'
import { TaskInspector, type RequirementReference } from './components/task-inspector'
import { TaskKanbanView } from './components/task-kanban-view'
import { TaskListView } from './components/task-list-view'
import { ProposalReviewDialog } from './components/proposal-review-dialog'
import { TaskPhaseNavigation } from './components/task-phase-navigation'
import { TaskWorkspaceToolbar } from './components/task-workspace-toolbar'
import { markRequirementsChanged, syncTaskSourceRevisions } from './domain/task-commands'
import { collectDependencyIssues } from './domain/dependency-validation'
import { useTaskWorkspaceStore } from './store/task-workspace-store'

export interface TaskWorkspacePageProps {
  projectId: string
  initialView?: 'canvas' | 'list' | 'kanban'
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
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId)
  const billingQuery = useBillingQuery(user?.id)
  const refetchProject = projectQuery.refetch
  const project = projectQuery.data
  const saveMutation = useSaveTaskWorkspaceMutation(ownerId)

  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const storeProjectId = useTaskWorkspaceStore((state) => state.projectId)
  const saveStatus = useTaskWorkspaceStore((state) => state.saveStatus)
  const saveError = useTaskWorkspaceStore((state) => state.saveError)
  const errorMessage = useTaskWorkspaceStore((state) => state.errorMessage)
  const initialize = useTaskWorkspaceStore((state) => state.initializeProjectTasks)
  const reset = useTaskWorkspaceStore((state) => state.resetTaskStore)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const markSaving = useTaskWorkspaceStore((state) => state.markSaving)
  const markSaved = useTaskWorkspaceStore((state) => state.markSaved)
  const markSaveError = useTaskWorkspaceStore((state) => state.markSaveError)
  const clearError = useTaskWorkspaceStore((state) => state.clearError)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const setActiveView = useTaskWorkspaceStore((state) => state.setActiveView)
  const reviewProposal = useTaskWorkspaceStore((state) => state.reviewProposal)
  const proposalReviewId = useTaskWorkspaceStore((state) => state.proposalReviewId)
  const dismissCliNotice = useTaskWorkspaceStore((state) => state.dismissCliNotice)
  const cliNotice = workspace?.cli.incomingNotice ?? null

  const assistant = useProjectAssistant()
  const {
    activateArtifact,
    consumePendingReview,
    pendingReview,
    assistantOpen,
    setAssistantOpen,
    setTarget,
    setSelectedContext,
    setDraft,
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
  const [implementationPromptOpen, setImplementationPromptOpen] = useState(false)
  const [pricingModalOpen, setPricingModalOpen] = useState(false)
  const [implementationPromptState, setImplementationPromptState] = useState<{
    prompt: string | null
    error: string | null
  }>({ prompt: null, error: null })
  const [exportPending, setExportPending] = useState(false)
  const restoreInFlightRef = useRef(false)
  const exportInFlightRef = useRef(false)
  const implementationTriggerRef = useRef<HTMLButtonElement>(null)
  const initializedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!project) {
      return
    }
    const key = `${projectId}:${project.taskWorkspaceState?.source.generationOperationId ?? project.taskGenerationResult?.operationId ?? 'none'}:${project.taskWorkspaceState?.updatedAt ?? ''}`
    if (initializedRef.current === key && storeProjectId === projectId && workspace) {
      return
    }
    if (storeProjectId !== projectId) {
      reset()
    }
    if (project.taskWorkspaceState) {
      initialize(projectId, project.taskWorkspaceState)
    } else if (project.taskGenerationResult) {
      initialize(projectId, initializeTaskWorkspace(projectId, project.taskGenerationResult))
    }
    initializedRef.current = key
  }, [project, projectId, initialize, reset, storeProjectId, workspace])

  useEffect(() => {
    if (!initialView || !workspace || storeProjectId !== projectId) {
      return
    }
    if (workspace.activeView !== initialView) {
      setActiveView(initialView)
    }
  }, [initialView, workspace, storeProjectId, projectId, setActiveView])

  useEffect(() => {
    if (!workspace || !project) {
      return
    }
    const revisions = {
      prdRevision:
        project.prdWorkspaceState?.document.documentRevision ?? workspace.source.prdRevision,
      acRevision: project.acWorkspaceState?.revision ?? workspace.source.acRevision,
      featureRevision:
        project.featureCanvasState?.hierarchyRevision ?? workspace.source.featureRevision,
      stackRevision: project.techStackDraft?.stackRevision ?? workspace.source.stackRevision,
    }
    if (
      revisions.prdRevision !== workspace.source.prdRevision ||
      revisions.acRevision !== workspace.source.acRevision ||
      revisions.featureRevision !== workspace.source.featureRevision ||
      revisions.stackRevision !== workspace.source.stackRevision
    ) {
      runCommand('Sync source revisions', (current) => syncTaskSourceRevisions(current, revisions))
    }
  }, [project, workspace, runCommand])

  useEffect(() => {
    if (!workspace) {
      return
    }
    const status = project?.downstreamArtifactStatus
    if (!status?.tasksNeedsReview || status.affectedRequirementIds.length === 0) {
      return
    }
    const affected = new Set(status.affectedRequirementIds)
    const needsMarking = workspace.tasks.some(
      (task) =>
        !task.reviewState.required &&
        [...task.sourceRequirementIds, ...task.sourceCriterionIds, ...task.featureIds].some((id) =>
          affected.has(id),
        ),
    )
    if (!needsMarking) {
      return
    }
    runCommand('Mark requirements changed', (current) =>
      markRequirementsChanged(current, status.affectedRequirementIds),
    )
  }, [project?.downstreamArtifactStatus, workspace, runCommand])

  useEffect(() => {
    if (!workspace || !project || saveStatus !== 'dirty' || restoreInFlightRef.current) {
      return
    }
    const timer = setTimeout(() => {
      if (restoreInFlightRef.current) return
      markSaving()
      saveMutation.mutate(
        {
          projectId,
          taskWorkspaceState: workspace,
          acknowledgeReview: !workspace.tasks.some((task) => task.reviewState.required),
          expectedUpdatedAt: project.updatedAt,
        },
        {
          onSuccess: (updated) => markSaved(updated.updatedAt),
          onError: (error) => {
            const message = error instanceof Error ? error.message : 'Save failed.'
            markSaveError(message)
            if (message.includes('newer saved version')) {
              void refetchProject()
            }
          },
        },
      )
    }, 650)
    return () => clearTimeout(timer)
  }, [
    workspace,
    project,
    projectId,
    saveStatus,
    saveMutation,
    markSaving,
    markSaved,
    markSaveError,
    refetchProject,
  ])

  function openEditWithAI(taskId: string) {
    selectTask(taskId)
    setActivePanel(null)
    setTarget('tasks')
    setSelectedContext({
      target: 'tasks',
      context: { projectId, selectedTaskIds: [taskId] },
    })
    setDraft('Suggest a focused improvement for this task, with clear acceptance details.')
    setAssistantOpen(true)
  }

  function navigateToArtifact(artifact: 'prd' | 'ac' | 'tasks') {
    void navigate({
      to:
        artifact === 'prd'
          ? '/projects/$projectId/prd'
          : artifact === 'ac'
            ? '/projects/$projectId/ac'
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
    if (reference.type === 'Feature') {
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

  function prepareImplementationPrompt() {
    if (!project) {
      setImplementationPromptState({
        prompt: null,
        error: 'This project is no longer available.',
      })
      return
    }
    try {
      const prompt = buildImplementationPrompt(project.name)
      if (!prompt.trim()) {
        throw new Error('The implementation prompt is empty.')
      }
      setImplementationPromptState({ prompt, error: null })
    } catch (error) {
      setImplementationPromptState({
        prompt: null,
        error: error instanceof Error ? error.message : 'Could not prepare the prompt.',
      })
    }
  }

  function openImplementationPrompt() {
    if (!implementationEntitled) {
      setPricingModalOpen(true)
      return
    }
    if (!readiness.available || !project) {
      return
    }
    prepareImplementationPrompt()
    setImplementationPromptOpen(true)
  }

  function changeImplementationPromptOpen(open: boolean) {
    setImplementationPromptOpen(open)
    if (!open) {
      setImplementationPromptState({ prompt: null, error: null })
    }
  }

  async function exportProjectZip() {
    if (exportInFlightRef.current) {
      return
    }
    if (!project) {
      toast.add({
        type: 'error',
        title: "Couldn't export this project.",
        description: 'Project is no longer available.',
        timeout: 6000,
      })
      return
    }
    if (!getExportAvailability(project).available) {
      navigateToArtifact('prd')
      return
    }
    exportInFlightRef.current = true
    setExportPending(true)
    try {
      const prepared = await prepareProjectArchive(project)
      downloadPreparedProjectArchive(prepared)
      toast.add({ title: 'Project export download started.', timeout: 3500 })
    } catch (error) {
      toast.add({
        type: 'error',
        title: "Couldn't export this project.",
        description: error instanceof Error ? error.message : 'The archive could not be prepared.',
        timeout: 6000,
      })
    } finally {
      exportInFlightRef.current = false
      setExportPending(false)
    }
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
  const readiness = getImplementationReadiness(project, workspace?.tasks ?? [])
  const implementationEntitled = Boolean(
    billingQuery.data && hasActivePaidEntitlement(billingQuery.data.subscription),
  )
  const graphIssues = workspace ? collectDependencyIssues(workspace.tasks, projectId) : []
  const visiblePanel: WorkspacePanelId = assistantOpen ? 'ai' : activePanel
  const selectedTask = workspace?.tasks.find((task) => task.id === workspace.selectedTaskId)
  const selectedAssistantContext = selectedTask
    ? {
        target: 'tasks' as const,
        context: { projectId, selectedTaskIds: [selectedTask.id] },
      }
    : null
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
    const restored = restoreTaskPlan(workspace, version)
    if (!restored) {
      setRestoreError('This task plan cannot be restored because its dependencies are invalid.')
      return
    }

    restoreInFlightRef.current = true
    setIsRestoringVersion(true)
    setRestoreError(null)
    const hadUnsavedChanges = saveStatus === 'dirty' || saveStatus === 'saving'
    try {
      await saveMutation.mutateAsync({
        projectId,
        taskWorkspaceState: restored,
        acknowledgeReview: false,
        expectedUpdatedAt: project.updatedAt,
      })
      initialize(projectId, restored)
      setHistoryView({ projectId, versionId: null, mode: 'preview' })
      setRestoreVersionId(null)
      toast.add({ title: 'Version restored.', timeout: 5000 })
    } catch (error) {
      if (hadUnsavedChanges) {
        markSaveError('Could not save the current task plan. Retry saving before restoring.')
      }
      if (error instanceof Error && error.message.includes('newer saved version')) {
        void refetchProject()
      }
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
      hasTasks={artifactAvailability.tasks}
      tasksNeedsReview={Boolean(project?.downstreamArtifactStatus?.tasksNeedsReview)}
      saveState={saveStatus === 'dirty' ? 'saving' : saveStatus}
      activePanel={visiblePanel}
      implementationAvailable={readiness.available}
      implementationEntitled={implementationEntitled}
      implementationAccessLoading={billingQuery.isLoading}
      implementationTriggerRef={implementationTriggerRef}
      exportPending={exportPending}
      showProjectContext={false}
      onImplementWithAI={openImplementationPrompt}
      primaryActionDisabled={true}
      secondaryPanelContent={
        visiblePanel === 'ai' ? (
          <ProjectAssistantWorkspacePanel
            artifactTarget="tasks"
            selectedContext={selectedAssistantContext}
            contextLabel={selectedTask ? `${selectedTask.displayId} · ${selectedTask.title}` : null}
            contextualActions={[
              {
                label: 'Clarify',
                action: 'clarify',
                prompt: 'Clarify this task and its completion criteria.',
              },
              {
                label: 'Split',
                action: 'split',
                prompt: 'Suggest a smaller, well-scoped breakdown of this task.',
              },
              {
                label: 'Dependencies',
                action: 'dependencies',
                prompt: 'Review this task for missing dependencies.',
              },
              {
                label: 'Estimate',
                action: 'estimate',
                prompt: 'Suggest an effort estimate with a short rationale.',
              },
            ]}
            onClearContext={() => selectTask(null)}
            onReviewProposal={(proposalId) => {
              if (saveStatus === 'saved' && assistant.project?.taskWorkspaceState) {
                initialize(projectId, assistant.project.taskWorkspaceState)
              }
              reviewProposal(proposalId)
            }}
            onNavigateArtifact={navigateToArtifact}
          />
        ) : visiblePanel === 'history' && workspace ? (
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
      onSelectArtifact={navigateToArtifact}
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
      onOpenExport={() => void exportProjectZip()}
      onRetrySave={() => {
        clearError()
        if (workspace) {
          markSaving()
          saveMutation.mutate(
            {
              projectId,
              taskWorkspaceState: workspace,
              acknowledgeReview: !workspace.tasks.some((task) => task.reviewState.required),
              expectedUpdatedAt: project?.updatedAt,
            },
            {
              onSuccess: (updated) => markSaved(updated.updatedAt),
              onError: (error) => {
                const message = error instanceof Error ? error.message : 'Save failed.'
                markSaveError(message)
                if (message.includes('newer saved version')) {
                  void refetchProject()
                }
              },
            },
          )
        }
      }}
    >
      {!artifactAvailability.tasks && (!workspace || storeProjectId !== projectId) ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          <span className="flex size-11 items-center justify-center rounded-[11px] border border-border bg-surface-elevated">
            <ListChecks className="size-5 text-foreground-muted" aria-hidden="true" />
          </span>
          <h1 className="text-[18px] font-semibold text-foreground">No task artifact yet</h1>
          <p className="max-w-[420px] text-[12px] text-foreground-secondary">
            Generate tasks from confirmed acceptance criteria to open the implementation workspace.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button size="sm" onClick={() => navigateToArtifact('ac')}>
              Go to acceptance criteria
            </Button>
          </div>
        </div>
      ) : !workspace ? (
        <div className="flex h-full items-center justify-center text-[13px] text-foreground-secondary">
          Loading task workspace…
        </div>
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
            {workspace.activeView !== 'canvas' ? <TaskPhaseNavigation /> : null}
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
                  <div className="flex min-h-0 flex-1 items-center justify-center text-[12px] text-foreground-muted">
                    Loading task board…
                  </div>
                }
              >
                <TaskCanvas hierarchyNodes={project?.featureCanvasState?.nodes ?? []} />
              </Suspense>
            ) : null}
            {workspace.activeView === 'list' ? (
              <TaskListView hierarchyNodes={project?.featureCanvasState?.nodes ?? []} />
            ) : null}
            {workspace.activeView === 'kanban' ? (
              <TaskKanbanView hierarchyNodes={project?.featureCanvasState?.nodes ?? []} />
            ) : null}
          </div>

          {workspace.selectedTaskId ? (
            <TaskInspector
              hierarchyNodes={project?.featureCanvasState?.nodes ?? []}
              onEditWithAI={openEditWithAI}
              onNavigateRequirement={navigateRequirement}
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
        artifactName="Tasks"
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
      <PricingModal
        open={pricingModalOpen}
        onOpenChange={setPricingModalOpen}
        title="Upgrade your plan"
        description="Unlock implementation with your AI coding agent."
      />

      <ImplementationPromptDialog
        key={projectId}
        open={implementationPromptOpen}
        prompt={implementationPromptState.prompt}
        preparationError={implementationPromptState.error}
        finalFocus={implementationTriggerRef}
        onOpenChange={changeImplementationPromptOpen}
        onRetry={prepareImplementationPrompt}
      />
    </WorkspaceLayout>
  )
}
