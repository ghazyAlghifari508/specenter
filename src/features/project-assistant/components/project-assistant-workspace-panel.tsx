import { useEffect, useMemo } from 'react'
import type {
  ProjectAssistantArtifactTarget,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'
import { cancelGeneration } from '@/features/generation/generation-manager'
import { useStoppableGenerationTarget } from '@/features/generation/generation-workflow'
import { buildSelectionActions } from '@/features/project-assistant/domain/contextual-shortcuts'
import { useWorkspaceSuggestions } from '@/features/project-assistant/use-workspace-suggestions'
import { getProjectAssistantProposalViews } from '@/features/project-assistant/domain/proposals'
import {
  useProjectAssistant,
  type ProjectAssistantSubmitOptions,
  useProjectAssistantDraft,
} from '@/features/project-assistant/project-assistant-provider'
import { ProjectAssistantPanel } from './project-assistant-panel'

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
  const draft = useProjectAssistantDraft()
  // The layout keeps a closed panel mounted, so being mounted is not being seen.
  const { assistantOpen, setAssistantVisible } = assistant
  useEffect(() => {
    setAssistantVisible(assistantOpen)
    return () => setAssistantVisible(false)
  }, [assistantOpen, setAssistantVisible])
  const proposalViews = useMemo(
    () => (assistant.project ? getProjectAssistantProposalViews(assistant.project) : {}),
    [assistant.project],
  )
  const projectId = assistant.project?.id
  const generatingArtifact = useStoppableGenerationTarget(projectId ?? '', artifactTarget)
  const matchingContext = selectedContext?.target === assistant.target ? selectedContext : null
  const matchingContextLabel = matchingContext ? contextLabel : null
  const selectionActions = useMemo(() => buildSelectionActions(matchingContext), [matchingContext])
  const suggestions = useWorkspaceSuggestions({
    project: assistant.project,
    target: assistant.target,
    selectedContext: matchingContext,
    service: assistant.suggestionService,
    // Until the open workspace has activated its artifact, the target is still
    // the previous one and asking would request suggestions nobody sees.
    paused:
      !assistantOpen ||
      assistant.activeArtifact !== artifactTarget ||
      assistant.isGenerating ||
      generatingArtifact !== null,
  })
  const messages = assistant.conversation?.messages
  // A suggestion the user already sent has served its purpose.
  const shortcuts = useMemo(() => {
    const sent = new Set(messages?.map((message) => message.content))
    return suggestions.filter((suggestion) => !sent.has(suggestion.prompt))
  }, [messages, suggestions])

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
      draft={draft}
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
