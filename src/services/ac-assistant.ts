import type { AcProposal, AcWorkspaceState, CriterionCondition } from '@/schemas/ac'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectAssistantMessage, ScopeProposal } from '@/schemas/project-assistant'

export type AcAssistantOutcome = 'ready' | 'failed' | 'insufficient-usage' | 'offline'

export type AcAssistantErrorCode =
  | 'failed'
  | 'insufficient-usage'
  | 'offline'
  | 'cancelled'
  | 'validation'

export class AcAssistantError extends Error {
  readonly code: AcAssistantErrorCode
  readonly canUpgrade: boolean

  constructor(code: AcAssistantErrorCode, message: string, canUpgrade = false) {
    super(message)
    this.name = 'AcAssistantError'
    this.code = code
    this.canUpgrade = canUpgrade
  }
}

export type AcQuickAction = 'edge-cases' | 'clarity' | 'validation'
export type AcContextualAction = 'clarity' | 'concise' | 'expand' | 'rewrite' | 'custom'

export interface SelectedAcContext {
  projectId: string
  artifactId: string
  criterionId: string | null
  moduleTitle: string
  title: string
  givenText: string
  whenText: string
  thenText: string
  additionalConditions: CriterionCondition[]
  featureId: string | null
  sourceRequirementIds: string[]
  baseRevision: string
}

export interface AcAssistantRequest {
  project: ProjectRecord
  workspace: AcWorkspaceState
  projectId: string
  artifactId: string
  baseAcRevision: string
  sourcePrdRevision: string
  sourceFeatureRevision: string
  instruction: string
  selectedCriterionIds?: string[]
  selectedFeatureIds?: string[]
  quickAction?: AcQuickAction
  contextualAction?: AcContextualAction
  selectedContext?: SelectedAcContext | null
  planTier?: 'free' | 'pro' | 'max' | string | null
  signal?: AbortSignal
  delayMs?: number
  simulateOutcome?: AcAssistantOutcome
  conversationHistory?: readonly ProjectAssistantMessage[]
  conversationId?: string
  messageId?: string
}

export type AcAssistantResponse =
  | {
      kind: 'informational'
      assistantMessage: string
      scopeProposal?: ScopeProposal
    }
  | {
      kind: 'proposal'
      assistantMessage: string
      proposal: AcProposal
      scopeProposal?: ScopeProposal
    }

export interface AcAssistantService {
  sendInstruction: (request: AcAssistantRequest) => Promise<AcAssistantResponse>
}
