import type { PrdDocument, PrdProposal, SelectedPrdContext } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectAssistantMessage, ScopeProposal } from '@/schemas/project-assistant'

export type PrdAssistantOutcome = 'ready' | 'failed' | 'insufficient-usage' | 'offline'

export type PrdAssistantErrorCode =
  | 'failed'
  | 'insufficient-usage'
  | 'offline'
  | 'cancelled'
  | 'validation'

export class PrdAssistantError extends Error {
  readonly code: PrdAssistantErrorCode
  readonly canUpgrade: boolean

  constructor(code: PrdAssistantErrorCode, message: string, canUpgrade = false) {
    super(message)
    this.name = 'PrdAssistantError'
    this.code = code
    this.canUpgrade = canUpgrade
  }
}

export type PrdQuickAction = 'review' | 'missing' | 'improve' | 'scope'
export type PrdContextualAction = 'clarity' | 'concise' | 'expand' | 'rewrite' | 'custom'

export interface PrdAssistantRequest {
  project: ProjectRecord
  document: PrdDocument
  instruction: string
  quickAction?: PrdQuickAction
  contextualAction?: PrdContextualAction
  selectedContext?: SelectedPrdContext | null
  planTier?: 'free' | 'pro' | 'max' | string | null
  signal?: AbortSignal
  delayMs?: number
  simulateOutcome?: PrdAssistantOutcome
  conversationHistory?: readonly ProjectAssistantMessage[]
  conversationId?: string
  messageId?: string
}

export type PrdAssistantResponse =
  | {
      kind: 'informational'
      assistantMessage: string
      scopeProposal?: ScopeProposal
    }
  | {
      kind: 'proposal'
      assistantMessage: string
      proposal: PrdProposal
      scopeProposal?: ScopeProposal
    }

export interface PrdAssistantService {
  sendInstruction: (request: PrdAssistantRequest) => Promise<PrdAssistantResponse>
}
