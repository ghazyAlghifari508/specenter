import { useEffect, useState } from 'react'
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
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import {
  useSaveDesignGenerationResultMutation,
  useUpdateDesignLayoutMutation,
} from '@/features/projects/hooks/use-projects'
import { DesignCanvas } from './components/design-canvas'
import { GenerationStateScreen } from '@/components/brand'
import { useMockSessionStore } from '@/stores/mock-session'
import type { ProjectService } from '@/services/projects'
import { mockDesignGenerationService } from '@/services/mock/design-generation'

export interface DesignWorkspacePageProps {
  projectId: string
  projectService?: ProjectService
  initialScreenId?: string
}

/**
 * Design workspace (R38.34): the canonical Design artifact presented as a
 * functional HTML Design Canvas — committed screens rendered as live,
 * isolated frames with pan/zoom/drag, device switching, Preview, and
 * read-only Code inspection. Initial generation is owned by the AC
 * workspace controller; this page presents the artifact, persists layout
 * state through the project record, owns explicit Regenerate Design
 * (R38.36.1 §8), and hands "Generate tasks" back to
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
  projectService,
  initialScreenId,
}: DesignWorkspacePageProps) {
  const navigate = useNavigate()
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data

  const assistant = useProjectAssistant()
  const { activateArtifact, assistantOpen, setAssistantOpen } = assistant
  useEffect(() => {
    void activateArtifact('design')
  }, [activateArtifact])

  const updateDesignLayout = useUpdateDesignLayoutMutation(ownerId, projectService)
  const saveDesignMutation = useSaveDesignGenerationResultMutation(ownerId, projectService)
  const [regenerating, setRegenerating] = useState(false)
  const [regenerateError, setRegenerateError] = useState<string | null>(null)
  const implementationActions = useWorkspaceImplementationActions(project)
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

  async function handleRegenerateDesign() {
    if (!project || regenerating) return
    const sourceDocument = project.prdWorkspaceState?.document
    const acWorkspace = project.acWorkspaceState
    if (!sourceDocument || !acWorkspace) {
      setRegenerateError(
        'A confirmed Spec and acceptance criteria are required before regenerating design.',
      )
      return
    }
    setRegenerateError(null)
    setRegenerating(true)
    try {
      const result = await mockDesignGenerationService.generateDesign({
        operationId: `designgen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        project,
        document: sourceDocument,
        acWorkspace,
        regenerate: true,
      })
      await saveDesignMutation.mutateAsync({ projectId: project.id, result })
    } catch (error) {
      setRegenerateError(
        error instanceof Error
          ? error.message
          : 'Design regeneration failed. The existing design was preserved.',
      )
    } finally {
      setRegenerating(false)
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

  return (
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
      implementationAvailable={implementationActions.implementationAvailable}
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
      onPrimaryAction={() =>
        void navigate({
          to: '/projects/$projectId/ac',
          params: { projectId },
          search: { generateTasks: 'true' },
        })
      }
      generationContent={
        regenerating ? (
          <GenerationStateScreen
            operation="design"
            label="Regenerating your design"
            className="h-full"
          />
        ) : undefined
      }
    >
      {projectQuery.isLoading && !project ? (
        <GenerationStateScreen label="Loading design" className="h-full" />
      ) : artifact && hasScreens ? (
        <div className="flex h-full flex-col">
          {regenerateError ? (
            <div
              role="alert"
              className="flex items-center gap-3 border-b border-border bg-danger/10 px-4 py-2 text-sm text-foreground"
            >
              <AlertTriangle className="size-4 shrink-0 text-danger" aria-hidden="true" />
              <span className="flex-1">{regenerateError}</span>
              <Button size="sm" variant="ghost" onClick={() => setRegenerateError(null)}>
                Dismiss
              </Button>
            </div>
          ) : null}
          <div className="min-h-0 flex-1">
            <DesignCanvas
              artifact={artifact}
              initialScreenId={initialScreenId}
              onPersistLayout={(patch) => updateDesignLayout.mutate({ projectId, ...patch })}
              onRegenerate={() => void handleRegenerateDesign()}
            />
          </div>
        </div>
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
  )
}
