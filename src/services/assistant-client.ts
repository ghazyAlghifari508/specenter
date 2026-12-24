import type { WorkspaceAssistInput, WorkspaceAssistResultPayload } from '@/schemas/ai'
import type { SelectedProjectAssistantContext } from '@/schemas/project-assistant'
import { assistWorkspaceFn } from '@/services/ai-functions'
import {
  AcAssistantError,
  type AcAssistantRequest,
  type AcAssistantResponse,
  type AcAssistantService,
} from '@/services/ac-assistant'
import {
  DesignAssistantError,
  type DesignAssistantRequest,
  type DesignAssistantResponse,
  type DesignAssistantService,
} from '@/services/design-assistant'
import {
  PrdAssistantError,
  type PrdAssistantRequest,
  type PrdAssistantResponse,
  type PrdAssistantService,
} from '@/services/prd-assistant'
import type {
  TaskAssistantFailure,
  TaskAssistantRequest,
  TaskAssistantResponse,
  TaskAssistantService,
} from '@/services/task-assistant'

type AssistOutcome =
  | { ok: true; operationId: string; result: WorkspaceAssistResultPayload }
  | { ok: false; reason: string; message: string }

function historyOf(
  messages: readonly { role: 'user' | 'assistant'; content: string }[] | undefined,
): WorkspaceAssistInput['conversationHistory'] {
  return (messages ?? []).slice(-20).map((message) => ({
    role: message.role,
    content: message.content.slice(0, 4_000),
  }))
}

async function callAssist(
  input: Omit<WorkspaceAssistInput, 'conversationId' | 'messageId'> & {
    conversationId?: string
    messageId?: string
  },
  signal?: AbortSignal,
): Promise<AssistOutcome> {
  if (signal?.aborted) return { ok: false, reason: 'cancelled', message: 'Operation cancelled.' }
  try {
    const response = await assistWorkspaceFn({
      data: {
        ...input,
        instruction: input.instruction.slice(0, 2_000),
        conversationId: input.conversationId ?? globalThis.crypto.randomUUID(),
        messageId: input.messageId ?? globalThis.crypto.randomUUID(),
      },
      ...(signal ? { signal } : {}),
    })
    if (!response.ok) {
      return { ok: false, reason: response.reason, message: response.message }
    }
    return response
  } catch (error) {
    if (signal?.aborted) return { ok: false, reason: 'cancelled', message: 'Operation cancelled.' }
    if (error instanceof TypeError) {
      return {
        ok: false,
        reason: 'network',
        message: "Connection lost. Try again when you're back online.",
      }
    }
    return {
      ok: false,
      reason: 'unavailable',
      message: error instanceof Error ? error.message : 'The assistant is unavailable.',
    }
  }
}

function isCancelled(reason: string): boolean {
  return reason === 'cancelled'
}

function isOffline(reason: string): boolean {
  return reason === 'network' || reason === 'timeout'
}

function isValidation(reason: string): boolean {
  return (
    reason === 'invalid' || reason === 'stale' || reason === 'conflict' || reason === 'not-found'
  )
}

function toPrdError(outcome: Extract<AssistOutcome, { ok: false }>): PrdAssistantError {
  if (isCancelled(outcome.reason)) return new PrdAssistantError('cancelled', outcome.message)
  if (isOffline(outcome.reason)) return new PrdAssistantError('offline', outcome.message)
  if (isValidation(outcome.reason)) return new PrdAssistantError('validation', outcome.message)
  return new PrdAssistantError('failed', outcome.message)
}

function toAcError(outcome: Extract<AssistOutcome, { ok: false }>): AcAssistantError {
  if (isCancelled(outcome.reason)) return new AcAssistantError('cancelled', outcome.message)
  if (isOffline(outcome.reason)) return new AcAssistantError('offline', outcome.message)
  if (isValidation(outcome.reason)) return new AcAssistantError('validation', outcome.message)
  return new AcAssistantError('failed', outcome.message)
}

function toDesignError(outcome: Extract<AssistOutcome, { ok: false }>): DesignAssistantError {
  if (isCancelled(outcome.reason)) return new DesignAssistantError('cancelled', outcome.message)
  if (isOffline(outcome.reason)) return new DesignAssistantError('offline', outcome.message)
  if (isValidation(outcome.reason)) return new DesignAssistantError('validation', outcome.message)
  return new DesignAssistantError('failed', outcome.message)
}

function toTaskFailure(outcome: Extract<AssistOutcome, { ok: false }>): TaskAssistantFailure {
  const code = isCancelled(outcome.reason)
    ? 'cancelled'
    : isOffline(outcome.reason)
      ? 'offline'
      : isValidation(outcome.reason)
        ? 'validation'
        : 'failed'
  return { code, message: outcome.message }
}

function mapPrdResponse(result: WorkspaceAssistResultPayload): PrdAssistantResponse {
  const scope = result.proposal?.target === 'scope' ? result.proposal.proposal : undefined
  if (result.proposal?.target === 'prd') {
    return {
      kind: 'proposal',
      assistantMessage: result.assistantMessage,
      proposal: result.proposal.proposal,
      ...(scope ? { scopeProposal: scope } : {}),
    }
  }
  return {
    kind: 'informational',
    assistantMessage: result.assistantMessage,
    ...(scope ? { scopeProposal: scope } : {}),
  }
}

function mapAcResponse(result: WorkspaceAssistResultPayload): AcAssistantResponse {
  const scope = result.proposal?.target === 'scope' ? result.proposal.proposal : undefined
  if (result.proposal?.target === 'ac') {
    return {
      kind: 'proposal',
      assistantMessage: result.assistantMessage,
      proposal: result.proposal.proposal,
      ...(scope ? { scopeProposal: scope } : {}),
    }
  }
  return {
    kind: 'informational',
    assistantMessage: result.assistantMessage,
    ...(scope ? { scopeProposal: scope } : {}),
  }
}

function mapDesignResponse(result: WorkspaceAssistResultPayload): DesignAssistantResponse {
  const scope = result.proposal?.target === 'scope' ? result.proposal.proposal : undefined
  if (result.proposal?.target === 'design') {
    return {
      kind: 'proposal',
      assistantMessage: result.assistantMessage,
      proposal: result.proposal.proposal,
      ...(scope ? { scopeProposal: scope } : {}),
    }
  }
  return {
    kind: 'informational',
    assistantMessage: result.assistantMessage,
    proposal: null,
    ...(scope ? { scopeProposal: scope } : {}),
  }
}

export const serverPrdAssistantService: PrdAssistantService = {
  async sendInstruction(request: PrdAssistantRequest): Promise<PrdAssistantResponse> {
    const outcome = await callAssist(
      {
        projectId: request.project.id,
        target: 'prd',
        instruction: request.instruction,
        baseRevision: request.document.documentRevision,
        selectedContext: request.selectedContext
          ? { target: 'prd', context: request.selectedContext }
          : null,
        ...(request.quickAction ? { quickAction: request.quickAction } : {}),
        ...(request.contextualAction ? { contextualAction: request.contextualAction } : {}),
        conversationHistory: historyOf(request.conversationHistory),
        ...(request.conversationId ? { conversationId: request.conversationId } : {}),
        ...(request.messageId ? { messageId: request.messageId } : {}),
      },
      request.signal,
    )
    if (!outcome.ok) throw toPrdError(outcome)
    return mapPrdResponse(outcome.result)
  },
}

export const serverAcAssistantService: AcAssistantService = {
  async sendInstruction(request: AcAssistantRequest): Promise<AcAssistantResponse> {
    const selectedContext: SelectedProjectAssistantContext | null = request.selectedContext
      ? { target: 'ac', context: request.selectedContext }
      : null
    const outcome = await callAssist(
      {
        projectId: request.projectId,
        target: 'ac',
        instruction: request.instruction,
        baseRevision: request.baseAcRevision,
        selectedContext,
        ...(request.quickAction ? { quickAction: request.quickAction } : {}),
        ...(request.contextualAction ? { contextualAction: request.contextualAction } : {}),
        conversationHistory: historyOf(request.conversationHistory),
        ...(request.conversationId ? { conversationId: request.conversationId } : {}),
        ...(request.messageId ? { messageId: request.messageId } : {}),
      },
      request.signal,
    )
    if (!outcome.ok) throw toAcError(outcome)
    return mapAcResponse(outcome.result)
  },
}

export const serverDesignAssistantService: DesignAssistantService = {
  async sendInstruction(request: DesignAssistantRequest): Promise<DesignAssistantResponse> {
    const selectedContext: SelectedProjectAssistantContext = request.context
      ? { target: 'design', context: request.context }
      : {
          target: 'design',
          context: {
            projectId: request.projectId,
            artifactId: request.artifactId,
            versionId: request.versionId,
            sourceRevision: request.versionId,
            screenId: request.screenId,
            screenName: request.screenName,
            scope: request.scope,
            elementId: request.elementId ?? null,
            elementLabel: request.elementLabel ?? null,
            ...(request.elementPath ? { elementPath: [...request.elementPath] } : {}),
            elementTag: request.elementTag ?? null,
            elementSignature: request.elementSignature ?? null,
          },
        }
    const outcome = await callAssist(
      {
        projectId: request.projectId,
        target: 'design',
        instruction: request.instruction,
        baseRevision: request.versionId,
        selectedContext,
        conversationHistory: historyOf(request.conversationHistory),
        ...(request.conversationId ? { conversationId: request.conversationId } : {}),
        ...(request.messageId ? { messageId: request.messageId } : {}),
      },
      request.signal,
    )
    if (!outcome.ok) throw toDesignError(outcome)
    return mapDesignResponse(outcome.result)
  },
}

export const serverTaskAssistantService: TaskAssistantService = {
  async askTask(request: TaskAssistantRequest): Promise<TaskAssistantResponse> {
    const selectedContext: SelectedProjectAssistantContext = {
      target: 'tasks',
      context: {
        projectId: request.projectId,
        selectedTaskIds: [...(request.selectedTaskIds ?? [])],
      },
    }
    const outcome = await callAssist(
      {
        projectId: request.projectId,
        target: 'tasks',
        instruction: request.instruction,
        baseRevision: request.basePlanRevision,
        selectedContext,
        conversationHistory: historyOf(request.conversationHistory),
        ...(request.conversationId ? { conversationId: request.conversationId } : {}),
        ...(request.messageId ? { messageId: request.messageId } : {}),
      },
      request.signal,
    )
    if (!outcome.ok) {
      return { content: '', proposal: null, limited: false, failure: toTaskFailure(outcome) }
    }
    const result = outcome.result
    const scope = result.proposal?.target === 'scope' ? result.proposal.proposal : undefined
    if (result.proposal?.target === 'tasks') {
      return {
        content: result.assistantMessage,
        proposal: result.proposal.proposal,
        limited: false,
        ...(scope ? { scopeProposal: scope } : {}),
      }
    }
    return {
      content: result.assistantMessage,
      proposal: null,
      limited: false,
      ...(scope ? { scopeProposal: scope } : {}),
    }
  },
}
