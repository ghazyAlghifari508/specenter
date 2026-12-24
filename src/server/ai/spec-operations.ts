import '@tanstack/react-start/server-only'
import {
  RecoverWorkspaceGenerationInputSchema,
  SpecGenerationExecutableInputSchema,
  StartSpecGenerationInputSchema,
  type AiOperationFailure,
  type RecoverWorkspaceGenerationResult,
  type SpecGenerationExecutableInput,
  type StartDurableTechStackRecommendationResult,
  type StartSpecGenerationInput,
} from '@/schemas/ai'
import { enqueueAiOperation } from './queue'
import {
  findRecoverableDurableOperation,
  registerAndEnqueueDurableOperation,
  type DurableEnqueue,
} from './durable-operations'
import {
  parseStoredFeatureCanvas,
  resolveAuthorizedSpecProject,
  sha256Fingerprint,
  type AuthorizedAiProjectContext,
} from './context'
import { recordWireframeSkipDecision } from '@/server/projects/planning-artifacts'
import {
  resolveSpecGenerationSource,
  specStaleError,
  type SpecGenerationSource,
} from './spec-generation'
import { AiOperationError, safeFailureMessage, summarizeAiError, toAiFailure } from './errors'
import { resolveIdempotentOperationId } from './operation-identity'
import { resolveAiRuntime, type AiExecutionOverrides } from './runtime'
import { authenticateAiInput } from './transport-helpers'
import { createServerLogger } from '@/server/logger'
import { loadSpecDocument } from '@/server/projects/workspace-records'

const log = createServerLogger({ name: 'ai-spec-operations' })

const SPEC_OPERATION_TYPE = 'spec.generate-document' as const

type SpecSourceInput = Omit<SpecGenerationExecutableInput, 'instruction'>

/**
 * The source-only portion of the executable input. Both registration and
 * recovery derive the same fingerprint from this shape, so an instruction
 * never makes an in-flight operation unrecoverable and a retried registration
 * converges on the same operation identity.
 */
function buildSpecSourceInput(
  source: SpecGenerationSource,
  existingDocument: { writeRevision: number } | null,
): SpecSourceInput {
  return {
    ...source.revision,
    ...(existingDocument ? { expectedPrdWriteRevision: existingDocument.writeRevision } : {}),
  }
}

function specRequestFingerprint(sourceInput: SpecSourceInput): string {
  return sha256Fingerprint({
    operationType: SPEC_OPERATION_TYPE,
    executionMode: 'worker',
    sourceInput,
  })
}

/**
 * Registers one durable Spec generation operation bound to the authenticated
 * account and canonical project source revisions, then enqueues the minimal job.
 *
 * The server is the sole source authority: the browser cannot supply a source
 * revision. A cached canvas snapshot is a derived view and must never make a
 * valid canonical source look stale. Genuine source changes remain protected
 * by the captured executable input checked at execution and acceptance.
 */
export async function startSpecGenerationForAccount(
  accountId: string,
  data: StartSpecGenerationInput,
  overrides?: AiExecutionOverrides,
  enqueue: DurableEnqueue = enqueueAiOperation,
): Promise<StartDurableTechStackRecommendationResult> {
  const { projectId } = data
  try {
    let context: AuthorizedAiProjectContext = await resolveAuthorizedSpecProject(
      accountId,
      projectId,
    )
    let source: SpecGenerationSource
    try {
      // Project/canvas write revisions advance for layout, viewport and other
      // equivalent saves. Eligibility is defined by the meaningful planning
      // revisions resolved below, not by those counters.
      source = resolveSpecGenerationSource(context)
    } catch (error) {
      if (
        error instanceof AiOperationError &&
        error.reason === 'wireframe-decision-required' &&
        data.confirmWithoutWireframe === true
      ) {
        // Persist the explicit skipped decision for the current hierarchy
        // revision, then re-resolve from the canonical row. The decision is
        // recorded before operation registration and never touches the canvas.
        const canvas = parseStoredFeatureCanvas(context.row)
        if (!canvas) throw error
        const recorded = await recordWireframeSkipDecision({
          ownerId: accountId,
          projectId,
          hierarchyRevision: canvas.hierarchyRevision,
        })
        if (!recorded.ok) throw error
        context = await resolveAuthorizedSpecProject(accountId, projectId)
        source = resolveSpecGenerationSource(context)
      } else {
        throw error
      }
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
      throw specStaleError('The Spec document no longer exists.', ['prdWriteRevision'])
    }

    const sourceInput = buildSpecSourceInput(source, existingDocument)
    const executableInput = SpecGenerationExecutableInputSchema.parse({
      ...sourceInput,
      ...(data.instruction ? { instruction: data.instruction } : {}),
    })
    const requestFingerprint = specRequestFingerprint(sourceInput)
    const operationId = await resolveIdempotentOperationId({
      accountId,
      projectId,
      operationType: SPEC_OPERATION_TYPE,
      requestFingerprint,
    })
    return await registerAndEnqueueDurableOperation({
      operationId,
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
        wireframeDecision: source.revision.expectedWireframeDecision,
        ...(existingDocument ? { prdWriteRevision: String(existingDocument.writeRevision) } : {}),
      },
      enqueue,
    })
  } catch (error) {
    if (!(error instanceof AiOperationError)) {
      log.error({ projectId, error: summarizeAiError(error) }, 'Failed to start Spec generation')
    } else if (error.detail) {
      log.warn(
        { projectId, reason: error.reason, detail: error.detail },
        'Spec generation registration rejected',
      )
    }
    return toAiFailure(error)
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
    const sourceInput = buildSpecSourceInput(source, existingDocument)
    const fingerprint = specRequestFingerprint(sourceInput)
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
