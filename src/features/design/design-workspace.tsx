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
import { useMockSessionStore } from '@/stores/mock-session'
import type { ProjectDesignArtifact } from '@/schemas/design'
import type { ProjectService } from '@/services/projects'

export interface DesignWorkspacePageProps {
  projectId: string
  projectService?: ProjectService
}

/**
 * Design workspace (R38.33 foundation): the canonical Design artifact made
 * visible as a neutral screen collection plus its read-only Design
 * Direction. No canvas, dragging, frame editing, or HTML rendering —
 * isolated-frame rendering arrives in R38.34. Generation itself is owned by
 * the AC workspace controller; this page only presents the committed
 * artifact and hands "Generate tasks" back to that controller.
 */
export function DesignWorkspacePage(props: DesignWorkspacePageProps) {
  return (
    <ProjectAssistantBoundary projectId={props.projectId}>
      <DesignWorkspacePageContent key={props.projectId} {...props} />
    </ProjectAssistantBoundary>
  )
}

function DesignWorkspacePageContent({ projectId, projectService }: DesignWorkspacePageProps) {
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
    >
      {projectQuery.isLoading && !project ? (
        <div className="flex h-full items-center justify-center">
          <p className="text-[13px] text-foreground-secondary">Loading design…</p>
        </div>
      ) : artifact && hasScreens ? (
        <DesignArtifactView artifact={artifact} />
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

function DesignArtifactView({ artifact }: { artifact: ProjectDesignArtifact }) {
  const direction = artifact.designDirection
  const palette = [
    ['Primary', direction.colorPalette.primary],
    ['Background', direction.colorPalette.background],
    ['Surface', direction.colorPalette.surface],
    ['On surface', direction.colorPalette.onSurface],
  ] as const
  const tokenEntries = Object.entries(direction.tokens)

  return (
    <section aria-label="Design" className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[860px] px-5 py-6 sm:px-6">
        <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground">Design</h1>
        <p className="mt-1 text-[12px] text-foreground-secondary">
          From Spec version {artifact.sourceReferences.specificationVersionId} · Acceptance Criteria
          version {artifact.sourceReferences.acceptanceCriteriaVersionId}
        </p>

        <section
          aria-label="Design direction"
          className="mt-5 rounded-[8px] border border-border bg-background p-4"
        >
          <h2 className="text-[14px] font-semibold text-foreground">Design direction</h2>
          <dl className="mt-3 space-y-2 text-[13px]">
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-foreground-secondary">Preset</dt>
              <dd className="font-medium text-foreground">{direction.designSystemPreset}</dd>
              <dd className="text-foreground-secondary">
                ({direction.source === 'selected' ? 'Selected direction' : 'Default direction'})
              </dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-foreground-secondary">Typography</dt>
              <dd className="text-foreground">
                {direction.typography.primary}
                <span className="text-foreground-secondary">
                  {' '}
                  · fallback {direction.typography.fallback}
                </span>
              </dd>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <dt className="text-foreground-secondary">Palette</dt>
              {palette.map(([label, value]) => (
                <dd key={label} className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block size-3.5 rounded-full border border-border"
                    style={{ backgroundColor: value }}
                  />
                  <span className="text-foreground">
                    {label} <span className="text-foreground-secondary">{value}</span>
                  </span>
                </dd>
              ))}
            </div>
            {tokenEntries.length > 0 ? (
              <div className="flex flex-wrap gap-x-2">
                <dt className="text-foreground-secondary">Tokens</dt>
                <dd className="text-foreground">
                  {tokenEntries.map(([name, value]) => `${name}: ${value}`).join(' · ')}
                </dd>
              </div>
            ) : null}
          </dl>
          {direction.guidelines.length > 0 ? (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-foreground-secondary">
              {direction.guidelines.map((guideline) => (
                <li key={guideline}>{guideline}</li>
              ))}
            </ul>
          ) : null}
        </section>

        <h2 className="mt-7 text-[15px] font-semibold text-foreground">Application screens</h2>
        <ul className="mt-3 space-y-2.5">
          {artifact.screens.map((screen) => (
            <li
              key={screen.id}
              className="flex items-start justify-between gap-4 rounded-[8px] border border-border bg-background p-4"
            >
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-foreground">{screen.name}</p>
                {screen.description ? (
                  <p className="mt-1 text-[13px] text-foreground-secondary">{screen.description}</p>
                ) : null}
                <p className="mt-1.5 text-[12px] text-foreground-secondary">
                  {screen.screenType} · {screen.viewport.width}×{screen.viewport.height}
                </p>
              </div>
              <p className="shrink-0 whitespace-nowrap text-[12px] text-foreground-secondary">
                {screen.featureIds.length} features · {screen.acceptanceCriterionIds.length}{' '}
                criteria
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
