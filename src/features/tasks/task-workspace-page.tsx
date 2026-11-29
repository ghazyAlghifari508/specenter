import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle, ListChecks, X } from 'lucide-react'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  getExportAvailability,
  getImplementationReadiness,
} from './domain/implementation-readiness'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import {
  useProjectQuery,
  useSaveTaskWorkspaceMutation,
} from '@/features/projects/hooks/use-projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { TaskAssistantPanel } from './components/task-assistant-panel'
const TaskCanvas = lazy(() =>
  import('./components/task-canvas').then((module) => ({ default: module.TaskCanvas })),
)
import { DependencyWarningDialog } from './components/dependency-warning-dialog'
import { TaskEditorDialog } from './components/task-editor-dialog'
import { TaskInspector, type RequirementReference } from './components/task-inspector'
import { TaskKanbanView } from './components/task-kanban-view'
import { TaskListView } from './components/task-list-view'
import { TaskSplitDialog } from './components/task-split-dialog'
import { PrerequisiteDialog } from './components/prerequisite-dialog'
import { ProposalReviewDialog } from './components/proposal-review-dialog'
import { TaskWorkspaceToolbar } from './components/task-workspace-toolbar'
import {
  deleteTask,
  markRequirementsChanged,
  syncTaskSourceRevisions,
} from './domain/task-commands'
import { collectDependencyIssues } from './domain/dependency-validation'
import { useTaskWorkspaceStore } from './store/task-workspace-store'

export interface TaskWorkspacePageProps {
  projectId: string
  initialView?: 'canvas' | 'list' | 'kanban'
}

export function TaskWorkspacePage({ projectId, initialView }: TaskWorkspacePageProps) {
  const navigate = useNavigate()
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId)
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
  const setAssistantOpen = useTaskWorkspaceStore((state) => state.setAssistantOpen)
  const reviewProposal = useTaskWorkspaceStore((state) => state.reviewProposal)
  const proposalReviewId = useTaskWorkspaceStore((state) => state.proposalReviewId)
  const retryCli = useTaskWorkspaceStore((state) => state.retryCli)
  const dismissCliNotice = useTaskWorkspaceStore((state) => state.dismissCliNotice)
  const cliNotice = workspace?.cli.incomingNotice ?? null

  const [activePanel, setActivePanel] = useState<WorkspacePanelId>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorTaskId, setEditorTaskId] = useState<string | null>(null)
  const [prerequisiteTaskId, setPrerequisiteTaskId] = useState<string | null>(null)
  const [splitTaskId, setSplitTaskId] = useState<string | null>(null)
  const [deleteTaskId, setDeleteTaskId] = useState<string | null>(null)
  const initializedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!project) {
      return
    }
    const key = `${projectId}:${project.taskWorkspaceState?.source.generationOperationId ?? project.taskGenerationResult?.operationId ?? project.taskWorkspaceState?.updatedAt ?? 'none'}`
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
    if (!workspace || !project || saveStatus !== 'dirty') {
      return
    }
    const timer = setTimeout(() => {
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

  const openEditor = useCallback((taskId: string | null) => {
    setEditorTaskId(taskId)
    setEditorOpen(true)
  }, [])

  function startManualPlan() {
    initialize(
      projectId,
      initializeTaskWorkspace(projectId, {
        operationId: `manual_${projectId}_${Date.now()}`,
        projectId,
        sourcePrdRevision: '',
        sourceAcRevision: '',
        sourceFeatureRevision: '',
        sourceStackRevision: '',
        generatedAt: new Date().toISOString(),
        tasks: [],
      }),
    )
    openEditor(null)
  }

  function openSplit(taskId: string) {
    setSplitTaskId(taskId)
  }

  function openEditWithAI(taskId: string) {
    selectTask(taskId)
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
      setAssistantOpen(true)
      return
    }
    setActivePanel((current) => (current === panel ? null : panel))
  }

  const readiness = getImplementationReadiness(project, workspace?.tasks ?? [])
  const exportAvailability = getExportAvailability(project)
  const hasTasks = Boolean(project?.taskWorkspaceState ?? project?.taskGenerationResult)
  const deleteTarget = workspace?.tasks.find((task) => task.id === deleteTaskId) ?? null
  const deleteDependents =
    workspace && deleteTaskId
      ? workspace.tasks.filter((task) => task.prerequisiteTaskIds.includes(deleteTaskId))
      : []
  const graphIssues = workspace ? collectDependencyIssues(workspace.tasks, projectId) : []

  return (
    <WorkspaceLayout
      projectName={project?.name ?? 'Project'}
      activeArtifact="tasks"
      hasAc={Boolean(
        project?.acceptanceCriteriaGenerationResult ||
        (project?.acWorkspaceState?.criteria.length ?? 0) > 0,
      )}
      acNeedsReview={Boolean(project?.downstreamArtifactStatus?.acNeedsReview)}
      hasTasks={hasTasks}
      tasksNeedsReview={Boolean(project?.downstreamArtifactStatus?.tasksNeedsReview)}
      saveState={saveStatus === 'dirty' ? 'saving' : saveStatus}
      activePanel={activePanel}
      tocOpen={false}
      implementationAvailable={readiness.available}
      implementationReasons={readiness.reasons}
      onImplementWithAI={() =>
        void navigate({ to: '/projects/$projectId/implement', params: { projectId } })
      }
      primaryActionDisabled={true}
      secondaryPanelContent={
        activePanel === 'history' ? (
          <HistoryPanel />
        ) : activePanel === 'context' ? (
          <ContextPanel />
        ) : null
      }
      onTogglePanel={togglePanel}
      onClosePanel={() => setActivePanel(null)}
      onToggleToc={() => undefined}
      onCloseToc={() => undefined}
      onSelectArtifact={navigateToArtifact}
      onNavigateFeatureCanvas={() => navigateToArtifact('prd')}
      onNavigateTechStack={() =>
        void navigate({ to: '/projects/$projectId/tech-stack', params: { projectId } })
      }
      onNavigateDiscovery={() =>
        void navigate({ to: '/projects/$projectId/discovery', params: { projectId } })
      }
      onBackToProjects={() => void navigate({ to: '/app' })}
      onOpenExport={() =>
        exportAvailability.available
          ? void navigate({ to: '/projects/$projectId/export', params: { projectId } })
          : navigateToArtifact('prd')
      }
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
      {!hasTasks && (!workspace || storeProjectId !== projectId) ? (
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
            <Button variant="secondary" size="sm" onClick={startManualPlan}>
              Add task manually
            </Button>
          </div>
        </div>
      ) : !workspace ? (
        <div className="flex h-full items-center justify-center text-[13px] text-foreground-secondary">
          Loading task workspace…
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <TaskWorkspaceToolbar
              onAddTask={() => openEditor(null)}
              onSimulateCli={(scenario) => void retryCli(scenario)}
            />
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
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/30 bg-danger-subtle px-4 py-1.5 text-[11px] text-danger-text">
                <span>
                  CLI synchronization failed. Current Kanban progress is preserved.
                  {workspace.cli.failureMessage ? ` ${workspace.cli.failureMessage}` : ''}
                </span>
                <button
                  type="button"
                  className="underline"
                  onClick={() =>
                    navigate({ to: '/projects/$projectId/implement', params: { projectId } })
                  }
                >
                  Reconnect CLI
                </button>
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
                    Loading dependency canvas…
                  </div>
                }
              >
                <TaskCanvas
                  onEditTask={openEditor}
                  onEditWithAI={openEditWithAI}
                  onPrerequisites={setPrerequisiteTaskId}
                  onSplitTask={openSplit}
                  onDeleteTask={setDeleteTaskId}
                  onAddTask={() => openEditor(null)}
                />
              </Suspense>
            ) : null}
            {workspace.activeView === 'list' ? (
              <TaskListView
                onEditTask={openEditor}
                onPrerequisites={setPrerequisiteTaskId}
                onSplitTask={openSplit}
                onDeleteTask={setDeleteTaskId}
              />
            ) : null}
            {workspace.activeView === 'kanban' ? (
              <TaskKanbanView
                onEditTask={openEditor}
                onEditWithAI={openEditWithAI}
                onPrerequisites={setPrerequisiteTaskId}
                onSplitTask={openSplit}
                onDeleteTask={setDeleteTaskId}
              />
            ) : null}
          </div>

          {workspace.selectedTaskId ? (
            <TaskInspector
              onEdit={openEditor}
              onEditWithAI={openEditWithAI}
              onPrerequisites={setPrerequisiteTaskId}
              onSplit={openSplit}
              onDelete={setDeleteTaskId}
              onNavigateRequirement={navigateRequirement}
              onClose={() => selectTask(null)}
            />
          ) : null}
          <TaskAssistantPanel onReviewProposal={reviewProposal} />
        </div>
      )}

      {editorOpen ? (
        <TaskEditorDialog
          key={editorTaskId ?? 'new'}
          open
          taskId={editorTaskId}
          onOpenChange={setEditorOpen}
        />
      ) : null}
      {prerequisiteTaskId ? (
        <PrerequisiteDialog
          key={prerequisiteTaskId}
          open
          taskId={prerequisiteTaskId}
          onOpenChange={(isOpen) => !isOpen && setPrerequisiteTaskId(null)}
        />
      ) : null}
      {splitTaskId ? (
        <TaskSplitDialog
          key={splitTaskId}
          open
          taskId={splitTaskId}
          onOpenChange={(isOpen) => !isOpen && setSplitTaskId(null)}
        />
      ) : null}
      <ProposalReviewDialog
        proposalId={proposalReviewId}
        onOpenChange={(open) => !open && reviewProposal(null)}
      />
      <DependencyWarningDialog />
      <Dialog open={Boolean(deleteTaskId)} onOpenChange={(open) => !open && setDeleteTaskId(null)}>
        <DialogContent className="w-[420px]">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.displayId ?? 'task'}?</DialogTitle>
            <DialogDescription>
              This removes {deleteTarget?.displayId ?? 'the task'} and its incident dependency
              relationships.
              {deleteTarget && deleteTarget.prerequisiteTaskIds.length > 0
                ? ` Its prerequisites (${deleteTarget.prerequisiteTaskIds
                    .map((id) => workspace?.tasks.find((task) => task.id === id)?.displayId ?? id)
                    .join(', ')}) stay in the plan.`
                : ''}{' '}
              {deleteDependents.length} dependent task
              {deleteDependents.length === 1 ? '' : 's'}
              {deleteDependents.length > 0
                ? ` (${deleteDependents.map((task) => task.displayId).join(', ')})`
                : ''}{' '}
              will stay in the plan, lose this prerequisite, and be marked for review. Other tasks,
              source links, and progress are preserved.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTaskId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                if (deleteTaskId) {
                  runCommand('Delete task', (current) => deleteTask(current, deleteTaskId))
                }
                setDeleteTaskId(null)
              }}
            >
              Delete task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </WorkspaceLayout>
  )
}

function HistoryPanel() {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const versions = workspace?.versions ?? []
  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-border px-3 py-3">
        <h2 className="text-[12px] font-semibold text-foreground">Version history</h2>
        <p className="text-[10px] text-foreground-muted">
          Planning snapshots, not implementation progress
        </p>
      </header>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {versions.length === 0 ? (
          <p className="text-[11px] text-foreground-muted">No versions recorded yet.</p>
        ) : (
          versions.map((version) => (
            <div key={version.id} className="rounded-[8px] border border-border bg-surface p-2.5">
              <p className="text-[11px] font-medium text-foreground">{version.label}</p>
              <p className="mt-0.5 text-[10px] text-foreground-muted">
                {version.source} · {version.tasks.length} tasks · {version.planRevision}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function ContextPanel() {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const source = workspace?.source
  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-border px-3 py-3">
        <h2 className="text-[12px] font-semibold text-foreground">Project context</h2>
        <p className="text-[10px] text-foreground-muted">Source revisions for this task plan</p>
      </header>
      <dl className="space-y-2 p-3 text-[11px]">
        <ContextRow label="PRD revision" value={source?.prdRevision ?? '—'} />
        <ContextRow label="AC revision" value={source?.acRevision ?? '—'} />
        <ContextRow label="Feature revision" value={source?.featureRevision ?? '—'} />
        <ContextRow label="Stack revision" value={source?.stackRevision ?? '—'} />
        <ContextRow label="Plan revision" value={workspace?.planRevision ?? '—'} />
        <ContextRow label="Progress revision" value={workspace?.progressRevision ?? '—'} />
        <ContextRow label="CLI status" value={workspace?.cli.status ?? 'disconnected'} />
      </dl>
    </div>
  )
}

function ContextRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-1.5">
      <dt className="text-foreground-secondary">{label}</dt>
      <dd className="truncate font-mono text-[10px] text-foreground-muted">{value}</dd>
    </div>
  )
}
