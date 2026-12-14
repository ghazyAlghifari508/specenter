import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { GenerationStateScreen } from '@/components/brand'
import {
  ProjectAssistantBoundary,
  useProjectAssistant,
} from '@/features/project-assistant/project-assistant-provider'
import { ProjectAssistantWorkspacePanel } from '@/features/project-assistant/components/project-assistant-workspace-panel'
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
import { ImplementationPromptDialog } from '@/features/project-handoff/components/implementation-prompt-dialog'
import { buildPhaseImplementationPrompt } from '@/features/project-handoff/domain/implementation-prompt'
import { downloadBytes } from '@/features/project-export/domain/file-generation'
import { preparePhaseArchive } from '@/features/project-export/domain/phase-export'
import type { ProjectRecord } from '@/schemas/project'
import { buildPhaseContext } from './domain/phase-context'
import { buildRequirementCoverage, type CoverageSourceTarget } from './domain/requirement-coverage'
import { RequirementCoverageDialog } from './components/requirement-coverage-dialog'
import {
  useProjectQuery,
  useSaveTaskWorkspaceMutation,
} from '@/features/projects/hooks/use-projects'
import {
  resolveArtifactAvailability,
  resolveDesignApplicability,
} from '@/features/projects/domain/artifact-availability'
import { useMockSessionStore } from '@/stores/mock-session'
import {
  normalizeTaskViewId,
  type TaskVersion,
  type TaskViewId,
  type TaskWorkspaceState,
} from '@/schemas/task'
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
import { TaskPhasesView } from './components/task-phases-view'
import { ProposalReviewDialog } from './components/proposal-review-dialog'
import { TaskWorkspaceToolbar } from './components/task-workspace-toolbar'
import { markRequirementsChanged, syncTaskSourceRevisions } from './domain/task-commands'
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
  // R39.5: coverage derives read-only from the committed project record.
  const coverageModel = useMemo(
    () => (project ? buildRequirementCoverage(project) : null),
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
  const [coverageOpen, setCoverageOpen] = useState(false)
  const [phaseActionPendingId, setPhaseActionPendingId] = useState<string | null>(null)
  const [phasePromptState, setPhasePromptState] = useState<{
    open: boolean
    prompt: string | null
    error: string | null
    preparing: boolean
    phaseId: string | null
    phaseTitle: string | null
  }>({ open: false, prompt: null, error: null, preparing: false, phaseId: null, phaseTitle: null })
  const phaseActionInFlightRef = useRef(false)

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
    // R39.1 §18: legacy `list` requests resolve to Phases; an explicit valid
    // Map/Board intent is preserved, and the view is never reset on re-render.
    const targetView = normalizeTaskViewId(initialView)
    if (workspace.activeView !== targetView) {
      setActiveView(targetView)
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

  function navigateCoverageTarget(target: CoverageSourceTarget) {
    setCoverageOpen(false)
    if (target.artifact === 'spec') {
      void navigate({
        to: '/projects/$projectId/prd',
        params: { projectId },
        search: { section: target.sectionId },
      })
      return
    }
    if (target.artifact === 'ac') {
      void navigate({
        to: '/projects/$projectId/ac',
        params: { projectId },
        search: { criterion: target.criterionId },
      })
      return
    }
    if (target.artifact === 'design') {
      void navigate({
        to: '/projects/$projectId/design',
        params: { projectId },
        search: { screen: target.screenId },
      })
      return
    }
    if (target.artifact === 'build') {
      selectTask(target.taskId)
      return
    }
    void navigate({
      to: '/projects/$projectId/features',
      params: { projectId },
      search: { returnTo: 'tasks', view: workspace?.activeView },
    })
  }

  // R39.5 (§24): phase copy/export always build from one coherent committed
  // snapshot. Unsaved workspace edits are flushed first (mirroring the
  // full-project export page); on failure nothing is prepared from a stale mix.
  async function resolveCoherentPhaseSource(): Promise<{
    sourceProject: ProjectRecord
    sourceWorkspace: TaskWorkspaceState
  } | null> {
    if (!project || !workspace) {
      toast.add({ title: 'Build plan is not ready yet.', timeout: 4000 })
      return null
    }
    if (saveStatus === 'dirty' || saveStatus === 'saving' || saveStatus === 'error') {
      try {
        markSaving()
        const updated = await saveMutation.mutateAsync({
          projectId,
          taskWorkspaceState: workspace,
          acknowledgeReview: !workspace.tasks.some((task) => task.reviewState.required),
          expectedUpdatedAt: project.updatedAt,
        })
        markSaved(updated.updatedAt)
        return {
          sourceProject: updated,
          sourceWorkspace: updated.taskWorkspaceState ?? workspace,
        }
      } catch {
        markSaveError(
          'Could not save the current build plan. Retry before preparing the phase package.',
        )
        toast.add({
          title: 'Could not save the current build plan.',
          description: 'Retry saving before copying or exporting a phase package.',
          timeout: 5000,
        })
        return null
      }
    }
    const refreshed = await refetchProject()
    const sourceProject = refreshed.data ?? project
    return { sourceProject, sourceWorkspace: sourceProject.taskWorkspaceState ?? workspace }
  }

  async function handleCopyPhaseInstructions(phaseId: string) {
    if (phaseActionInFlightRef.current) return
    phaseActionInFlightRef.current = true
    setPhaseActionPendingId(phaseId)
    setPhasePromptState({
      open: true,
      prompt: null,
      error: null,
      preparing: true,
      phaseId,
      phaseTitle: null,
    })
    try {
      const source = await resolveCoherentPhaseSource()
      if (!source) {
        setPhasePromptState((current) => ({
          ...current,
          preparing: false,
          error:
            'Could not prepare phase instructions because the current build plan could not be saved.',
        }))
        return
      }
      const context = buildPhaseContext(source.sourceProject, source.sourceWorkspace, phaseId)
      if (!context) {
        setPhasePromptState((current) => ({
          ...current,
          preparing: false,
          error: 'This phase is no longer available in the saved build plan.',
        }))
        return
      }
      const prompt = buildPhaseImplementationPrompt(source.sourceProject.name, context)
      setPhasePromptState({
        open: true,
        prompt,
        error: null,
        preparing: false,
        phaseId,
        phaseTitle: `Phase ${String(context.phase.order).padStart(2, '0')} — ${context.phase.title}`,
      })
    } finally {
      phaseActionInFlightRef.current = false
      setPhaseActionPendingId(null)
    }
  }

  async function handleExportPhase(phaseId: string) {
    if (phaseActionInFlightRef.current) return
    phaseActionInFlightRef.current = true
    setPhaseActionPendingId(phaseId)
    try {
      const source = await resolveCoherentPhaseSource()
      if (!source) return
      const prepared = preparePhaseArchive(source.sourceProject, source.sourceWorkspace, phaseId)
      downloadBytes(prepared.snapshot.filename, prepared.zipBytes, 'application/zip')
      toast.add({
        title: 'Phase export downloaded.',
        description: prepared.snapshot.filename,
        timeout: 5000,
      })
    } catch {
      toast.add({
        title: 'Could not export this phase.',
        description:
          'The phase package could not be prepared. Retry or export the full project instead.',
        timeout: 5000,
      })
    } finally {
      phaseActionInFlightRef.current = false
      setPhaseActionPendingId(null)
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
  const designNotApplicable = project
    ? resolveDesignApplicability(project) === 'not-applicable'
    : false
  const implementationActions = useWorkspaceImplementationActions(project, {
    tasks: workspace?.tasks,
    onExportUnavailable: () => navigateToArtifact('prd'),
  })
  const graphIssues = workspace ? collectDependencyIssues(workspace.tasks, projectId) : []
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
    const restored = restoreTaskPlan(workspace, version)
    if (!restored) {
      setRestoreError('This build plan cannot be restored because its dependencies are invalid.')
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
        markSaveError('Could not save the current build plan. Retry saving before restoring.')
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
      hasDesign={artifactAvailability.design}
      designNotApplicable={designNotApplicable}
      hasTasks={artifactAvailability.tasks}
      tasksNeedsReview={Boolean(project?.downstreamArtifactStatus?.tasksNeedsReview)}
      saveState={saveStatus === 'dirty' ? 'saving' : saveStatus}
      activePanel={visiblePanel}
      canvasSurface
      implementationEntitled={implementationActions.implementationEntitled}
      implementationAccessLoading={implementationActions.implementationAccessLoading}
      implementationTriggerRef={implementationActions.implementationTriggerRef}
      exportPending={implementationActions.exportPending}
      showProjectContext={false}
      onImplementWithAI={implementationActions.openImplementationPrompt}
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
      onOpenExport={implementationActions.exportProjectZip}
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
            <TaskWorkspaceToolbar
              coverageSummary={
                coverageModel && coverageModel.status !== 'unavailable'
                  ? {
                      fullyLinked: coverageModel.summary.fullyLinkedCount,
                      total: coverageModel.summary.totalFeatures,
                    }
                  : null
              }
              onOpenCoverage={() => setCoverageOpen(true)}
            />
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
                <TaskCanvas hierarchyNodes={project?.featureCanvasState?.nodes ?? []} />
              </Suspense>
            ) : null}
            {workspace.activeView === 'phases' ? (
              <TaskPhasesView
                hierarchyNodes={project?.featureCanvasState?.nodes ?? []}
                onCopyPhaseInstructions={(phaseId) => void handleCopyPhaseInstructions(phaseId)}
                onExportPhase={(phaseId) => void handleExportPhase(phaseId)}
                phaseActionsPendingId={phaseActionPendingId}
              />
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
      <RequirementCoverageDialog
        open={coverageOpen}
        model={coverageModel}
        onOpenChange={setCoverageOpen}
        onNavigate={navigateCoverageTarget}
      />
      <ImplementationPromptDialog
        open={phasePromptState.open}
        prompt={phasePromptState.prompt}
        preparationError={phasePromptState.error}
        preparing={phasePromptState.preparing}
        title={phasePromptState.phaseTitle ?? 'Phase instructions'}
        onOpenChange={(open) =>
          setPhasePromptState((current) => ({
            ...current,
            open,
            preparing: open ? current.preparing : false,
          }))
        }
        onRetry={() => {
          if (phasePromptState.phaseId) {
            void handleCopyPhaseInstructions(phasePromptState.phaseId)
          }
        }}
      />
      {implementationActions.dialogs}
    </WorkspaceLayout>
  )
}
