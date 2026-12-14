import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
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
  useUpdateDesignLayoutMutation,
} from '@/features/projects/hooks/use-projects'
import { DesignCanvas } from './components/design-canvas'
import { GenerationState, GenerationErrorView, GenerationStateScreen } from '@/components/brand'
import { useMockSessionStore } from '@/stores/mock-session'
import type { ProjectService } from '@/services/projects'
import { mockTaskGenerationService } from '@/services/mock/task-generation'
import { mockProjectService } from '@/services/mock/projects'
import type { TaskGenerationService } from '@/services/task-generation'
import type { AcWorkspaceState } from '@/schemas/ac'
import { useTaskGeneration } from '@/features/ac/hooks/use-task-generation'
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
      <DesignWorkspacePageContent key={props.projectId} {...props} />
    </ProjectAssistantBoundary>
  )
}

function DesignWorkspacePageContent({
  projectId,
  projectService = mockProjectService,
  initialScreenId,
  taskGenerationService = mockTaskGenerationService,
  taskGenerationDelayMs,
}: DesignWorkspacePageProps) {
  const navigate = useNavigate()
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data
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

  const updateDesignLayout = useUpdateDesignLayoutMutation(ownerId, projectService)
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
    async (snapshot: AcWorkspaceState) => {
      if (!project) return false
      try {
        await saveAcMutation.mutateAsync({ projectId: project.id, acWorkspaceState: snapshot })
        return true
      } catch {
        return false
      }
    },
    [project, saveAcMutation],
  )
  const { taskGeneration, isTaskGenerationVisible, startTaskGeneration, resetTaskGeneration } =
    useTaskGeneration({
      project: project ?? null,
      ownerId,
      projectService,
      taskGenerationService,
      taskGenerationDelayMs,
      getSnapshot: getTaskSnapshot,
      persistSnapshot: persistTaskSnapshot,
      onDriftReviewRequired: () =>
        void navigate({ to: '/projects/$projectId/ac', params: { projectId } }),
      onNavigateToTasks: () =>
        navigate({ to: '/projects/$projectId/tasks', params: { projectId } }),
    })
  const [activePanel, setActivePanel] = useState<WorkspacePanelId>(null)
  const visiblePanel: WorkspacePanelId = assistantOpen ? 'ai' : activePanel

  const artifactAvailability = resolveArtifactAvailability(project)
  const designNotApplicable = project
    ? resolveDesignApplicability(project) === 'not-applicable'
    : false
  const artifact = project?.designGenerationResult ?? null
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

  const taskGenerationContent =
    taskGeneration?.phase === 'generating' ? (
      isTaskGenerationVisible ? (
        <GenerationState operation="tasks" />
      ) : undefined
    ) : taskGeneration ? (
      <GenerationErrorView
        title="Couldn't generate tasks"
        description={
          taskGeneration.failureKind === 'save-failed'
            ? 'Your acceptance criteria could not be saved. Retry the save, then try again.'
            : taskGeneration.failureKind === 'precondition'
              ? (taskGeneration.message ??
                'Review your acceptance criteria before generating tasks.')
              : 'Your acceptance criteria are saved. You can try again.'
        }
        backLabel="Back to design"
        onBack={resetTaskGeneration}
        onRetry={() => void startTaskGeneration()}
      />
    ) : undefined

  return (
    <>
      <WorkspaceLayout
        projectName={project?.name ?? 'Project'}
        activeArtifact="design"
        hasAc={artifactAvailability.ac}
        acNeedsReview={Boolean(project?.downstreamArtifactStatus?.acNeedsReview)}
        hasDesign={artifactAvailability.design}
        designNotApplicable={designNotApplicable}
        hasTasks={artifactAvailability.tasks}
        tasksNeedsReview={Boolean(project?.downstreamArtifactStatus?.tasksNeedsReview)}
        saveState="saved"
        activePanel={visiblePanel}
        canvasSurface
        generationContent={taskGenerationContent}
        implementationEntitled={implementationActions.implementationEntitled}
        implementationAccessLoading={implementationActions.implementationAccessLoading}
        implementationTriggerRef={implementationActions.implementationTriggerRef}
        exportPending={implementationActions.exportPending}
        onImplementWithAI={implementationActions.openImplementationPrompt}
        secondaryPanelContent={
          visiblePanel === 'ai' ? (
            <ProjectAssistantWorkspacePanel
              artifactTarget="design"
              selectedContext={null}
              onClearContext={() => assistant.clearSelectedContext()}
              onReviewProposal={() => undefined}
              onNavigateArtifact={navigateToArtifact}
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
          if (!artifactAvailability[target]) return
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
        onPrimaryAction={() => void startTaskGeneration()}
      >
        {projectQuery.isLoading && !project ? (
          <GenerationStateScreen label="Loading design" className="h-full" />
        ) : artifact && hasScreens ? (
          <DesignCanvas
            artifact={artifact}
            initialScreenId={initialScreenId}
            featureTitles={featureTitles}
            onPersistLayout={(patch) => updateDesignLayout.mutate({ projectId, ...patch })}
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
      </WorkspaceLayout>
      {implementationActions.dialogs}
    </>
  )
}
