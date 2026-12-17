import type {
  ProjectAssistantArtifactTarget,
  ProjectAssistantConversation,
  ProjectAssistantGenerationMessageKind,
  ProjectAssistantMessage,
  ProjectAssistantState,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'
import { SelectedPrdContextSchema } from '@/schemas/prd'
import { ProjectAssistantStateSchema } from '@/schemas/project-assistant'
import {
  deriveConversationTitleFromMessages,
  isGenericConversationTitle,
  NEW_CHAT_TITLE,
  resolveConversationTitle,
} from './conversation-title'

export interface LegacyAssistantMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  proposalId?: string | null
  selectedContext?: string | object | null
  selectedTaskIds?: string[]
}

export interface LegacyAssistantConversation {
  id: string
  projectId?: string
  title?: string
  createdAt: string
  updatedAt: string
  messages: LegacyAssistantMessage[]
}

export interface LegacyProjectAssistantConversations {
  prd: readonly LegacyAssistantConversation[]
  ac: readonly LegacyAssistantConversation[]
  tasks: readonly LegacyAssistantConversation[]
  activeConversationIds?: Partial<Record<ProjectAssistantArtifactTarget, string>>
}

export interface ArtifactCommandRange {
  start: number
  end: number
  query: string
}

export interface LockedAssistantRequest {
  requestId: string
  projectId: string
  conversationId: string
  target: ProjectAssistantArtifactTarget
  message: string
  baseRevision: string
}

export function migrateProjectAssistantConversations(
  projectId: string,
  legacy: LegacyProjectAssistantConversations,
  preferredTarget: ProjectAssistantArtifactTarget,
): ProjectAssistantState {
  const targets = ['prd', 'ac', 'tasks'] as const
  const conversations: ProjectAssistantConversation[] = []
  const usedIds = new Set<string>()

  for (const target of targets) {
    for (const legacyConversation of legacy[target]) {
      let id = legacyConversation.id
      if (usedIds.has(id)) {
        id = `${target}_${id}`
      }
      usedIds.add(id)
      const messages: ProjectAssistantMessage[] = legacyConversation.messages.map((message) => {
        const context = getLegacyMessageContext(projectId, target, message)
        return {
          id: message.id,
          role: message.role,
          content: message.content,
          createdAt: message.createdAt,
          target,
          ...(message.proposalId === undefined ? {} : { proposalId: message.proposalId }),
          ...(context ? { context } : {}),
          ...(target === 'ac' && typeof message.selectedContext === 'string'
            ? { contextLabel: message.selectedContext }
            : {}),
        }
      })
      conversations.push({
        id,
        projectId,
        title: resolveConversationTitle({
          title: legacyConversation.title ?? NEW_CHAT_TITLE,
          messages,
        }),
        originTarget: target,
        messages,
        createdAt: legacyConversation.createdAt,
        updatedAt: legacyConversation.updatedAt,
      })
    }
  }

  const preferredConversationId = legacy.activeConversationIds?.[preferredTarget]
  const activeConversation =
    conversations.find((conversation) => conversation.id === preferredConversationId) ??
    [...conversations]
      .filter((conversation) => conversation.originTarget === preferredTarget)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0] ??
    [...conversations].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0]

  if (!activeConversation) {
    const createdAt = new Date().toISOString()
    const id = `projectconv_${projectId}_1`
    conversations.push({
      id,
      projectId,
      title: NEW_CHAT_TITLE,
      originTarget: preferredTarget,
      messages: [],
      createdAt,
      updatedAt: createdAt,
    })
  }

  const state = {
    projectId,
    conversations,
    activeConversationId: activeConversation?.id ?? conversations[0]!.id,
  }
  return ProjectAssistantStateSchema.parse(state)
}

export function findArtifactCommand(value: string, caret: number): ArtifactCommandRange | null {
  const position = Math.max(0, Math.min(caret, value.length))
  const start = value.lastIndexOf('@', position - 1)
  if (start < 0 || (start > 0 && !/\s/.test(value[start - 1]!))) {
    return null
  }

  const afterAt = start + 1
  const remaining = value.slice(afterAt)
  const separatorOffset = remaining.search(/\s/)
  const end = separatorOffset < 0 ? value.length : afterAt + separatorOffset
  if (position > end) {
    return null
  }

  const query = value.slice(afterAt, position)
  if (!/^[a-z]*$/i.test(query)) {
    return null
  }
  return { start, end, query }
}

export function appendProjectAssistantMessage(
  state: ProjectAssistantState,
  conversationId: string,
  message: ProjectAssistantMessage,
): ProjectAssistantState {
  return {
    ...state,
    conversations: state.conversations.map((conversation) => {
      if (conversation.id !== conversationId) return conversation
      const title =
        message.role === 'user' && isGenericConversationTitle(conversation.title)
          ? (deriveConversationTitleFromMessages([...conversation.messages, message]) ??
            conversation.title)
          : conversation.title
      return {
        ...conversation,
        title,
        messages: [...conversation.messages, message],
        updatedAt: message.createdAt,
      }
    }),
  }
}

export function upsertProjectAssistantMessage(
  state: ProjectAssistantState,
  conversationId: string,
  message: ProjectAssistantMessage,
): ProjectAssistantState {
  const conversation = state.conversations.find((item) => item.id === conversationId)
  if (!conversation) return state
  const index = conversation.messages.findIndex((item) => item.id === message.id)
  if (index < 0) {
    return appendProjectAssistantMessage(state, conversationId, message)
  }
  const existing = conversation.messages[index]
  if (!existing) return state
  const nextMessage: ProjectAssistantMessage = {
    ...message,
    createdAt: existing.createdAt,
    ...(message.target === undefined && existing.target ? { target: existing.target } : {}),
  }
  const messages = [...conversation.messages]
  messages[index] = nextMessage
  return {
    ...state,
    conversations: state.conversations.map((item) =>
      item.id === conversationId ? { ...item, messages, updatedAt: message.createdAt } : item,
    ),
  }
}

export function createProjectAssistantConversation(
  state: ProjectAssistantState,
  target: ProjectAssistantArtifactTarget,
  createdAt = new Date().toISOString(),
): ProjectAssistantState {
  const id = `projectconv_${state.projectId}_${Date.parse(createdAt)}_${state.conversations.length + 1}`
  const conversation: ProjectAssistantConversation = {
    id,
    projectId: state.projectId,
    title: NEW_CHAT_TITLE,
    originTarget: target,
    messages: [],
    createdAt,
    updatedAt: createdAt,
  }
  return {
    ...state,
    conversations: [...state.conversations, conversation],
    activeConversationId: id,
  }
}

export function consumeArtifactCommand(value: string, command: ArtifactCommandRange): string {
  const before = value.slice(0, command.start)
  const after = value.slice(command.end)
  if (/\s$/.test(before) && /^\s/.test(after)) {
    return `${before.replace(/\s+$/, ' ')}${after.replace(/^\s+/, '')}`.trim()
  }
  return `${before}${after}`.replace(/[ \t]{2,}/g, ' ').trim()
}

export function createLockedAssistantRequest<T extends LockedAssistantRequest>(
  request: T,
): Readonly<T> {
  return Object.freeze({ ...request })
}

/**
 * Resolves the structured generation message kind. Legacy persisted generation
 * messages (`generationOperationId` / `generationPhase`) map to their new
 * equivalents without relying on message text.
 */
export function resolveProjectAssistantGenerationKind(
  message: ProjectAssistantMessage,
): ProjectAssistantGenerationMessageKind | null {
  if (message.generation) return message.generation.kind
  if (message.generationOperationId) {
    return message.generationPhase === 'complete' ? 'completion' : 'preparation'
  }
  return null
}

export interface ProjectAssistantProposalCandidate {
  id: string
  target: ProjectAssistantArtifactTarget
}

export function findProjectAssistantProposal(
  proposalId: string,
  proposals: Record<ProjectAssistantArtifactTarget, readonly ProjectAssistantProposalCandidate[]>,
): { target: ProjectAssistantArtifactTarget; proposal: ProjectAssistantProposalCandidate } | null {
  for (const target of ['prd', 'ac', 'tasks'] as const) {
    const proposal = proposals[target].find(
      (candidate) => candidate.id === proposalId && candidate.target === target,
    )
    if (proposal) {
      return { target, proposal }
    }
  }
  return null
}

function getLegacyMessageContext(
  projectId: string,
  target: ProjectAssistantArtifactTarget,
  message: LegacyAssistantMessage,
): SelectedProjectAssistantContext | null {
  if (target === 'prd' && message.selectedContext && typeof message.selectedContext === 'object') {
    const parsed = SelectedPrdContextSchema.safeParse(message.selectedContext)
    return parsed.success ? { target: 'prd', context: parsed.data } : null
  }
  if (target === 'tasks' && message.selectedTaskIds?.length) {
    return {
      target: 'tasks',
      context: { projectId, selectedTaskIds: message.selectedTaskIds },
    }
  }
  return null
}
