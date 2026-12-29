import '@tanstack/react-start/server-only'
import {
  AcGenerationExecutableInputSchema,
  RecoverWorkspaceGenerationInputSchema,
  StartAcGenerationInputSchema,
  type AcGenerationExecutableInput,
  type RecoverWorkspaceGenerationResult,
  type StartAcGenerationInput,
  type StartDurableTechStackRecommendationResult,
} from '@/schemas/ai'
import { createServerLogger } from '@/server/logger'
import { loadAcDocument, loadSpecDocument } from '@/server/projects/workspace-records'
import { enqueueAiOperation } from './queue'
import {
  findRecoverableDurableOperation,
  findRecoverableWorkspaceGeneration,
  registerAndEnqueueDurableOperation,
  type DurableEnqueue,
} from './durable-operations'
import {
  parseStoredFeatureCanvas,
  resolveAuthorizedWorkspaceProject,
  sha256Fingerprint,
} from './context'
import { resolveAcGenerationSource } from './ac-generation'
import { AiOperationError, summarizeAiError, toAiFailure } from './errors'
import { resolveAiRuntime, type AiExecutionOverrides } from './runtime'
import { authenticateAiInput } from './transport-helpers'

const log = createServerLogger({ name: 'ai-ac-operations' })

const AC_OPERATION_TYPE = 'ac.generate-criteria' as const

/**
 * Request identity covers the canonical sources only. Recovery cannot know the
 * instruction a generation was started with, so including it would make every
 * in-flight or partially drafted operation unrecoverable after a reload.
 */
export function acRequestFingerprint({
  instruction: _instruction,
  ...sourceInput
}: AcGenerationExecutableInput): string {
  return sha256Fingerprint({
    operationType: AC_OPERATION_TYPE,
    executionMode: 'worker',
    executableInput: sourceInput,
  })
}

async function resolveAcSource(accountId: string, projectId: string) {
  const context = await resolveAuthorizedWorkspaceProject(accountId, projectId)
  const spec = await loadSpecDocument(projectId)
  if (!spec) {
    throw new AiOperationError('invalid', 'A committed Spec is required.', { retryable: false })
  }
  const canvas = parseStoredFeatureCanvas(context.row)
  if (!canvas) {
    throw new AiOperationError('invalid', 'The Feature Canvas is required.', { retryable: false })
  }
  const source = resolveAcGenerationSource(context, spec, canvas)
  return { context, spec, source }
}

/**
 * Registers one durable AC generation operation bound to the authenticated
 * account, canonical Spec document revisions and feature source revision.
 */
export async function startAcGenerationForAccount(
  accountId: string,
  data: StartAcGenerationInput,
  overrides?: AiExecutionOverrides,
  enqueue: DurableEnqueue = enqueueAiOperation,
): Promise<StartDurableTechStackRecommendationResult> {
  const { operationId, projectId, expectedPrdRevision, expectedMeaningfulPrdRevision } = data
  try {
    const { spec, source } = await resolveAcSource(accountId, projectId)
    if (
      spec.documentRevision !== expectedPrdRevision ||
      spec.meaningfulRevision !== expectedMeaningfulPrdRevision ||
      spec.writeRevision !== data.expectedPrdWriteRevision
    ) {
      throw new AiOperationError('stale', 'The Spec changed before AC generation started.', {
        retryable: false,
      })
    }
    const existingAc = await loadAcDocument(projectId)
    if (existingAc) {
      throw new AiOperationError(
        'conflict',
        'This project already has acceptance criteria. Review them instead of regenerating.',
        { retryable: false },
      )
    }
    const executableInput = AcGenerationExecutableInputSchema.parse({
      projectId,
      expectedPrdDocumentId: spec.id,
      expectedPrdRevision: spec.documentRevision,
      expectedMeaningfulPrdRevision: spec.meaningfulRevision,
      expectedPrdWriteRevision: spec.writeRevision,
      expectedFeatureRevision: source.canvas.hierarchyRevision,
      ...(data.instruction ? { instruction: data.instruction } : {}),
    })
    const requestFingerprint = acRequestFingerprint(executableInput)
    const sameSource = await findRecoverableDurableOperation({
      accountId,
      projectId,
      operationType: AC_OPERATION_TYPE,
      fingerprint: requestFingerprint,
    })
    return await registerAndEnqueueDurableOperation({
      operationId: sameSource?.id ?? operationId,
      accountId,
      projectId,
      operationType: AC_OPERATION_TYPE,
      requestFingerprint,
      runtime: resolveAiRuntime(overrides),
      executableInput,
      sourceRevisions: {
        prdDocumentId: spec.id,
        prdRevision: spec.documentRevision,
        meaningfulPrdRevision: spec.meaningfulRevision,
        prdWriteRevision: String(spec.writeRevision),
        featureRevision: source.canvas.hierarchyRevision,
      },
      enqueue,
    })
  } catch (error) {
    if (!(error instanceof AiOperationError)) {
      log.error({ operationId, error: summarizeAiError(error) }, 'Failed to start AC generation')
    }
    return toAiFailure(error, operationId)
  }
}

export async function startAcGenerationOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<StartDurableTechStackRecommendationResult> {
  const authenticated = await authenticateAiInput(input, request, StartAcGenerationInputSchema)
  if (!authenticated.ok) return authenticated
  return startAcGenerationForAccount(authenticated.accountId, authenticated.data, overrides)
}

export async function recoverAcGenerationOperation(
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
    const { spec, source } = await resolveAcSource(accountId, data.projectId)
    const existingAc = await loadAcDocument(data.projectId)
    const executableInput = AcGenerationExecutableInputSchema.parse({
      projectId: data.projectId,
      expectedPrdDocumentId: spec.id,
      expectedPrdRevision: spec.documentRevision,
      expectedMeaningfulPrdRevision: spec.meaningfulRevision,
      expectedPrdWriteRevision: spec.writeRevision,
      expectedFeatureRevision: source.canvas.hierarchyRevision,
      ...(existingAc ? { expectedAcWriteRevision: existingAc.writeRevision } : {}),
    })
    const fingerprint = acRequestFingerprint(executableInput)
    return await findRecoverableWorkspaceGeneration({
      accountId,
      projectId: data.projectId,
      operationType: AC_OPERATION_TYPE,
      fingerprint,
    })
  } catch (error) {
    return toAiFailure(error)
  }
}
