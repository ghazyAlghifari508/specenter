import { useEffect, useMemo } from 'react'
import type {
  ProjectAssistantArtifactTarget,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'
import { cancelGeneration } from '@/features/generation/generation-manager'
import { useStoppableGenerationTarget } from '@/features/generation/generation-workflow'
import type { ProjectRecord } from '@/schemas/project'
import {
  buildSelectionActions,
  generateContextualShortcuts,
  type ContextualShortcut,
} from '@/features/project-assistant/domain/contextual-shortcuts'
import { getProjectAssistantProposalViews } from '@/features/project-assistant/domain/proposals'
import {
  useProjectAssistant,
  type ProjectAssistantSubmitOptions,
} from '@/features/project-assistant/project-assistant-provider'
import { ProjectAssistantPanel } from './project-assistant-panel'

/**
 * Recomputes suggestions only when an artifact or the selection changes. The
 * project record itself changes with every saved assistant message.
 */
function useContextualShortcuts(
  project: ProjectRecord | null,
  target: ProjectAssistantArtifactTarget,
  selectedContext: SelectedProjectAssistantContext | null,
): ContextualShortcut[] {
  const id = project?.id
  const name = project?.name ?? ''
  const {
    featureCanvasState,
    prdWorkspaceState,
    acWorkspaceState,
    acceptanceCriteriaGenerationResult,
    designGenerationResult,
    taskWorkspaceState,
    taskGenerationResult,
    techStackDraft,
  } = project ?? {}
  return useMemo(
    () =>
      generateContextualShortcuts({
        target,
        selectedContext,
        project: id
          ? {
              id,
              name,
              featureCanvasState,
              prdWorkspaceState,
              acWorkspaceState,
              acceptanceCriteriaGenerationResult,
              designGenerationResult,
              taskWorkspaceState,
              taskGenerationResult,
              techStackDraft,
            }
          : null,
      }),
    [
      acWorkspaceState,
      acceptanceCriteriaGenerationResult,
      designGenerationResult,
      featureCanvasState,
      id,
      name,
      prdWorkspaceState,
      selectedContext,
      target,
      taskGenerationResult,
      taskWorkspaceState,
      techStackDraft,
    ],
  )
}

export interface ProjectAssistantWorkspacePanelProps {
  artifactTarget: ProjectAssistantArtifactTarget
  selectedContext: SelectedProjectAssistantContext | null
  contextLabel?: string | null
  onClearContext: () => void
  onTargetChange?: (target: ProjectAssistantArtifactTarget) => void
  onReviewProposal: (proposalId: string) => void
  onNavigateArtifact: (target: ProjectAssistantArtifactTarget) => void
}

export function ProjectAssistantWorkspacePanel({
  artifactTarget,
  selectedContext,
  contextLabel,
  onClearContext,
  onTargetChange,
  onReviewProposal,
  onNavigateArtifact,
}: ProjectAssistantWorkspacePanelProps) {
  const assistant = useProjectAssistant()
  const { setAssistantVisible } = assistant
  useEffect(() => {
    setAssistantVisible(true)
    return () => setAssistantVisible(false)
  }, [setAssistantVisible])
  const proposalViews = useMemo(
    () => (assistant.project ? getProjectAssistantProposalViews(assistant.project) : {}),
    [assistant.project],
  )
  const projectId = assistant.project?.id
  const generatingArtifact = useStoppableGenerationTarget(projectId ?? '', artifactTarget)
  const matchingContext = selectedContext?.target === assistant.target ? selectedContext : null
  const matchingContextLabel = matchingContext ? contextLabel : null
  const selectionActions = useMemo(() => buildSelectionActions(matchingContext), [matchingContext])
  const shortcuts = useContextualShortcuts(assistant.project, assistant.target, matchingContext)

  function handleReviewProposal(proposalId: string, target: ProjectAssistantArtifactTarget) {
    if (target === artifactTarget) {
      onReviewProposal(proposalId)
      return
    }
    assistant.requestProposalReview(proposalId, target)
    onNavigateArtifact(target)
  }

  function handleOpenArtifact(target: ProjectAssistantArtifactTarget) {
    if (target === artifactTarget) return
    onNavigateArtifact(target)
  }

  function submit(message: string, options: ProjectAssistantSubmitOptions) {
    void assistant.submit(message, options)
  }

  return (
    <ProjectAssistantPanel
      conversation={assistant.conversation}
      conversations={assistant.state?.conversations ?? []}
      target={assistant.target}
      availableTargets={assistant.availableTargets}
      draft={assistant.draft}
      isGenerating={assistant.isGenerating}
      generatingArtifact={generatingArtifact}
      onStopArtifact={(target) => {
        if (projectId) cancelGeneration(projectId, target)
      }}
      error={assistant.error}
      proposalViews={proposalViews}
      selectedContext={matchingContext}
      projectId={projectId}
      projectName={assistant.project?.name ?? ''}
      onOpenArtifact={handleOpenArtifact}
      contextLabel={matchingContextLabel}
      contextualActions={selectionActions}
      shortcuts={shortcuts}
      onDraftChange={assistant.setDraft}
      onTargetChange={(target) => {
        assistant.setTarget(target)
        onTargetChange?.(target)
      }}
      onSubmit={submit}
      onClose={() => assistant.setAssistantOpen(false)}
      onNewConversation={() => void assistant.createConversation()}
      onSelectConversation={(conversationId) => void assistant.selectConversation(conversationId)}
      onStop={assistant.stop}
      onRetry={() => void assistant.retryLastRequest()}
      onDismissError={assistant.dismissError}
      onApplyProposal={(proposalId) => void assistant.applyProposal(proposalId)}
      onDiscardProposal={(proposalId) => void assistant.discardProposal(proposalId)}
      onReviewProposal={handleReviewProposal}
      onClearContext={onClearContext}
    />
  )
}
