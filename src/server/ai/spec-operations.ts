import '@tanstack/react-start/server-only'
import {
  RecoverWorkspaceGenerationInputSchema,
  StartSpecGenerationInputSchema,
  type AiOperationFailure,
  type RecoverWorkspaceGenerationResult,
  type StartDurableTechStackRecommendationResult,
  type StartSpecGenerationInput,
} from '@/schemas/ai'
import { enqueueAiOperation } from './queue'
import {
  findRecoverableDurableOperation,
  registerAndEnqueueDurableOperation,
  type DurableEnqueue,
} from './durable-operations'
import { resolveAuthorizedSpecProject, sha256Fingerprint } from './context'
import { resolveSpecGenerationSource } from './spec-generation'
import { AiOperationError, safeFailureMessage, summarizeAiError, toAiFailure } from './errors'
import { resolveAiRuntime, type AiExecutionOverrides } from './runtime'
import { authenticateAiInput } from './transport-helpers'
import { createServerLogger } from '@/server/logger'
import { loadSpecDocument } from '@/server/projects/workspace-records'
import { SpecGenerationExecutableInputSchema } from '@/schemas/ai'

const log = createServerLogger({ name: 'ai-spec-operations' })

const SPEC_OPERATION_TYPE = 'spec.generate-document' as const

/**
 * Registers one durable Spec generation operation bound to the authenticated
 * account and canonical project source revisions, then enqueues the minimal job.
 */
export async function startSpecGenerationForAccount(
  accountId: string,
  data: StartSpecGenerationInput,
  overrides?: AiExecutionOverrides,
  enqueue: DurableEnqueue = enqueueAiOperation,
): Promise<StartDurableTechStackRecommendationResult> {
  const { operationId, projectId, expectedProjectRevision, expectedHierarchyRevision } = data
  try {
    const context = await resolveAuthorizedSpecProject(accountId, projectId)
    if (context.row.revision !== expectedProjectRevision) {
      throw new AiOperationError('stale', 'The project changed before Spec generation started.', {
        retryable: false,
      })
    }
    const source = resolveSpecGenerationSource(context)
    if (source.revision.expectedHierarchyRevision !== expectedHierarchyRevision) {
      throw new AiOperationError('stale', 'The project scope changed before Spec generation.', {
        retryable: false,
      })
    }
    const existingDocument = await loadSpecDocument(projectId)
    if (existingDocument) {
      if (
        data.expectedPrdWriteRevision === undefined ||
        data.expectedPrdWriteRevision !== existingDocument.writeRevision
      ) {
        throw new AiOperationError('conflict', 'This project already has a Spec document.', {
          retryable: false,
        })
      }
    } else if (data.expectedPrdWriteRevision !== undefined) {
      throw new AiOperationError('stale', 'The Spec document no longer exists.', {
        retryable: false,
      })
    }

    const executableInput = SpecGenerationExecutableInputSchema.parse({
      ...source.revision,
      ...(existingDocument ? { expectedPrdWriteRevision: existingDocument.writeRevision } : {}),
      ...(data.instruction ? { instruction: data.instruction } : {}),
    })
    const requestFingerprint = sha256Fingerprint({
      operationType: SPEC_OPERATION_TYPE,
      executionMode: 'worker',
      executableInput,
    })
    const sameSource = await findRecoverableDurableOperation({
      accountId,
      projectId,
      operationType: SPEC_OPERATION_TYPE,
      fingerprint: requestFingerprint,
    })
    return await registerAndEnqueueDurableOperation({
      operationId: sameSource?.id ?? operationId,
      accountId,
      projectId,
      operationType: SPEC_OPERATION_TYPE,
      requestFingerprint,
      runtime: resolveAiRuntime(overrides),
      executableInput,
      sourceRevisions: {
        projectRevision: String(source.revision.expectedProjectRevision),
        discoveryRevision: source.revision.expectedDiscoveryRevision,
        stackRevision: source.revision.expectedStackRevision,
        hierarchyRevision: source.revision.expectedHierarchyRevision,
        canvasWriteRevision: String(source.revision.expectedCanvasWriteRevision),
        handoffFingerprint: source.revision.expectedHandoffFingerprint,
        ...(source.revision.expectedWireframeRevision
          ? { wireframeRevision: source.revision.expectedWireframeRevision }
          : {}),
        ...(existingDocument ? { prdWriteRevision: String(existingDocument.writeRevision) } : {}),
      },
      enqueue,
    })
  } catch (error) {
    if (!(error instanceof AiOperationError)) {
      log.error({ operationId, error: summarizeAiError(error) }, 'Failed to start Spec generation')
    }
    return toAiFailure(error, operationId)
  }
}

export async function startSpecGenerationOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<StartDurableTechStackRecommendationResult> {
  const authenticated = await authenticateAiInput(input, request, StartSpecGenerationInputSchema)
  if (!authenticated.ok) return authenticated
  return startSpecGenerationForAccount(authenticated.accountId, authenticated.data, overrides)
}

/**
 * Owner-scoped recovery lookup for the exact current source fingerprint. It
 * never starts a new operation and never accepts a stale successful result.
 */
export async function recoverSpecGenerationOperation(
  input: unknown,
  request?: Request,
): Promise<RecoverWorkspaceGenerationResult> {
  const authenticated = await authenticateAiInput(
    input,
    request,
    RecoverWorkspaceGenerationInputSchema,
  )
  if (!authenticated.ok) return authenticated
  const { accountId, data } = authenticated
  try {
    const context = await resolveAuthorizedSpecProject(accountId, data.projectId)
    const source = resolveSpecGenerationSource(context)
    const existingDocument = await loadSpecDocument(data.projectId)
    const executableInput = SpecGenerationExecutableInputSchema.parse({
      ...source.revision,
      ...(existingDocument ? { expectedPrdWriteRevision: existingDocument.writeRevision } : {}),
    })
    const fingerprint = sha256Fingerprint({
      operationType: SPEC_OPERATION_TYPE,
      executionMode: 'worker',
      executableInput,
    })
    const operation = await findRecoverableDurableOperation({
      accountId,
      projectId: data.projectId,
      operationType: SPEC_OPERATION_TYPE,
      fingerprint,
    })
    return { ok: true, operationId: operation?.id ?? null }
  } catch (error) {
    return toAiFailure(error) as AiOperationFailure
  }
}

export function specOperationFailure(reason: 'conflict' | 'stale'): AiOperationFailure {
  return { ok: false, reason, message: safeFailureMessage(reason) }
}
