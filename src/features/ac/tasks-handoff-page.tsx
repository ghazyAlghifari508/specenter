import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ListChecks } from 'lucide-react'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import { Button } from '@/components/ui/button'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { useMockSessionStore } from '@/stores/mock-session'

export interface TasksHandoffPageProps {
  projectId: string
}

export function TasksHandoffPage({ projectId }: TasksHandoffPageProps) {
  const navigate = useNavigate()
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId)
  const project = projectQuery.data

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

  return (
    <WorkspaceLayout
      projectName={project?.name ?? 'Project'}
      activeArtifact="tasks"
      hasAc={Boolean(project?.acceptanceCriteriaGenerationResult)}
      acNeedsReview={Boolean(project?.downstreamArtifactStatus?.acNeedsReview)}
      hasTasks={false}
      tasksNeedsReview={false}
      saveState="saved"
      activePanel={null}
      tocOpen={false}
      primaryActionDisabled={true}
      onTogglePanel={() => undefined}
      onClosePanel={() => undefined}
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
      onOpenExport={() => navigateToArtifact('ac')}
    >
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <span className="flex size-11 items-center justify-center rounded-[11px] border border-border bg-surface-elevated">
          <ListChecks className="size-5 text-foreground-muted" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-[18px] font-semibold text-foreground">Tasks workspace</h1>
        <p className="mt-1 max-w-[420px] text-[12px] text-foreground-secondary">
          Acceptance criteria are ready. Task breakdown and the task canvas belong to the next
          workspace.
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-4 gap-1.5"
          onClick={() => navigateToArtifact('ac')}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to acceptance criteria
        </Button>
      </div>
    </WorkspaceLayout>
  )
}
