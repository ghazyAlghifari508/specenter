import type { AcceptanceCriterion } from '@/schemas/ac'
import type { DesignProposal, DesignScreen, ProjectDesignDirection } from '@/schemas/design'
import type { PrdDocument } from '@/schemas/prd'
import type { SelectedDesignContext } from '@/schemas/project-assistant'
import type { ProjectAssistantMessage, ScopeProposal } from '@/schemas/project-assistant'

export type DesignAssistantOutcome = 'failed' | 'offline' | 'insufficient-usage' | 'limited'

export type DesignAssistantErrorCode =
  | 'validation'
  | 'failed'
  | 'offline'
  | 'insufficient-usage'
  | 'cancelled'

export class DesignAssistantError extends Error {
  readonly code: DesignAssistantErrorCode
  readonly canTopUp: boolean

  constructor(code: DesignAssistantErrorCode, message: string, canTopUp = false) {
    super(message)
    this.name = 'DesignAssistantError'
    this.code = code
    this.canTopUp = canTopUp
  }
}

export interface DesignAssistantRequest {
  projectId: string
  projectName: string
  artifactId: string
  versionId: string
  screenId: string
  screenName: string
  scope: 'frame' | 'element'
  elementId?: string | null
  elementLabel?: string | null
  elementPath?: readonly number[]
  elementTag?: string | null
  elementSignature?: string | null
  screens: readonly DesignScreen[]
  instruction: string
  designDirection: ProjectDesignDirection
  sourceDocument: PrdDocument | null
  criteria: readonly AcceptanceCriterion[]
  context?: SelectedDesignContext | null
  conversationHistory?: readonly ProjectAssistantMessage[]
  planTier?: string | null
  signal?: AbortSignal
  delayMs?: number
  simulateOutcome?: DesignAssistantOutcome
  conversationId?: string
  messageId?: string
}

export interface DesignAssistantResponse {
  kind: 'proposal' | 'informational'
  assistantMessage: string
  proposal: DesignProposal | null
  limited?: boolean
  scopeProposal?: ScopeProposal
}

export interface DesignAssistantService {
  sendInstruction: (request: DesignAssistantRequest) => Promise<DesignAssistantResponse>
}
