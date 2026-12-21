import '@tanstack/react-start/server-only'
import {
  DesignGenerationExecutableInputSchema,
  RecoverWorkspaceGenerationInputSchema,
  StartDesignGenerationInputSchema,
  type RecoverWorkspaceGenerationResult,
  type StartDesignGenerationInput,
  type StartDurableTechStackRecommendationResult,
} from '@/schemas/ai'
import { resolveDesignApplicability } from '@/features/projects/domain/artifact-availability'
import { createServerLogger } from '@/server/logger'
import {
  loadAcDocument,
  loadDesignArtifact,
  loadDesignDirection,
  loadSpecDocument,
} from '@/server/projects/workspace-records'
import { persistDesignDirection } from '@/server/projects/design-store'
import { enqueueAiOperation } from './queue'
import {
  findRecoverableDurableOperation,
  registerAndEnqueueDurableOperation,
  type DurableEnqueue,
} from './durable-operations'
import { resolveAuthorizedWorkspaceProject, sha256Fingerprint } from './context'
import {
  resolveCanonicalDesignDirection,
  resolveDesignGenerationSource,
  type DesignGenerationSource,
} from './design-generation'
import { AiOperationError, summarizeAiError, toAiFailure } from './errors'
import { resolveAiRuntime, type AiExecutionOverrides } from './runtime'
import { authenticateAiInput } from './transport-helpers'
import type { AuthorizedAiProjectContext } from './context'

const log = createServerLogger({ name: 'ai-design-operations' })

const DESIGN_OPERATION_TYPE = 'design.generate-screens' as const

interface DesignRegistrationSource {
  context: AuthorizedAiProjectContext
  source: DesignGenerationSource
}

/**
 * Resolves the canonical Design source and persists the resolved Design
 * Direction (selected or honest deterministic default) before capture.
 */
async function resolveDesignRegistrationSource(
  accountId: string,
  projectId: string,
): Promise<DesignRegistrationSource> {
  const context = await resolveAuthorizedWorkspaceProject(accountId, projectId)
  const spec = await loadSpecDocument(projectId)
  if (!spec) {
    throw new AiOperationError('invalid', 'A committed Spec is required.', { retryable: false })
  }
  const ac = await loadAcDocument(projectId)
  if (!ac) {
    throw new AiOperationError('invalid', 'Committed acceptance criteria are required.', {
      retryable: false,
    })
  }
  const directionRow = await loadDesignDirection(projectId)
  const direction = resolveCanonicalDesignDirection(context.row, directionRow?.direction ?? null)
  const persisted = await persistDesignDirection({
    ownerId: accountId,
    projectId,
    direction,
  })
  if (!persisted.ok) {
    throw new AiOperationError('unavailable', 'The Design Direction could not be resolved.', {
      retryable: false,
    })
  }
  const source = resolveDesignGenerationSource({ context, spec, ac, direction })
  return { context, source }
}

function executableInputFor(
  projectId: string,
  context: AuthorizedAiProjectContext,
  source: DesignGenerationSource,
  options: { instruction?: string; expectedDesignWriteRevision?: number },
) {
  return DesignGenerationExecutableInputSchema.parse({
    projectId,
    expectedProjectRevision: context.row.revision,
    expectedSpecDocumentId: source.spec.id,
    expectedSpecDocumentRevision: source.spec.documentRevision,
    expectedSpecMeaningfulRevision: source.spec.meaningfulRevision,
    expectedSpecWriteRevision: source.spec.writeRevision,
    expectedAcDocumentId: source.ac.id,
    expectedAcRevision: source.ac.revision,
    expectedAcWriteRevision: source.ac.writeRevision,
    expectedAcSourcePrdRevision: source.ac.sourcePrdRevision ?? '',
    expectedAcSourceMeaningfulPrdRevision: source.ac.sourceMeaningfulPrdRevision ?? '',
    expectedFeatureHierarchyRevision: source.canvas.hierarchyRevision,
    expectedWireframeRevision: source.wireframe?.revision ?? null,
    designDirectionId: source.direction.id,
    designDirectionRevision: source.directionRevision,
    ...(options.expectedDesignWriteRevision !== undefined
      ? { expectedDesignWriteRevision: options.expectedDesignWriteRevision }
      : {}),
    ...(options.instruction ? { instruction: options.instruction } : {}),
  })
}

/**
 * Registers one durable Design generation operation bound to the authenticated
 * account and exact canonical Spec/AC/Feature/Wireframe/Direction revisions,
 * then enqueues the minimal job through the existing queue.
 */
export async function startDesignGenerationForAccount(
  accountId: string,
  data: StartDesignGenerationInput,
  overrides?: AiExecutionOverrides,
  enqueue: DurableEnqueue = enqueueAiOperation,
): Promise<StartDurableTechStackRecommendationResult> {
  const { operationId, projectId } = data
  try {
    // Existing artifact protection is checked before source resolution so an
    // existing Design is reported as a conflict rather than a source error.
    await resolveAuthorizedWorkspaceProject(accountId, projectId)
    const existingArtifact = await loadDesignArtifact(projectId)
    if (existingArtifact) {
      throw new AiOperationError('conflict', 'This project already has a Design artifact.', {
        retryable: false,
      })
    }
    if (data.expectedDesignWriteRevision !== undefined) {
      throw new AiOperationError('stale', 'The Design artifact no longer exists.', {
        retryable: false,
      })
    }
    const { context, source } = await resolveDesignRegistrationSource(accountId, projectId)
    if (context.row.revision !== data.expectedProjectRevision) {
      throw new AiOperationError('stale', 'The project changed before Design generation started.', {
        retryable: false,
      })
    }
    if (resolveDesignApplicability(context.row) === 'not-applicable') {
      throw new AiOperationError('invalid', 'Design is not applicable to this non-UI project.', {
        retryable: false,
      })
    }
    if (
      source.spec.documentRevision !== data.expectedSpecDocumentRevision ||
      source.spec.meaningfulRevision !== data.expectedSpecMeaningfulRevision ||
      source.spec.writeRevision !== data.expectedSpecWriteRevision
    ) {
      throw new AiOperationError('stale', 'The Spec changed before Design generation started.', {
        retryable: false,
      })
    }
    if (
      source.ac.revision !== data.expectedAcRevision ||
      source.ac.writeRevision !== data.expectedAcWriteRevision
    ) {
      throw new AiOperationError(
        'stale',
        'Acceptance criteria changed before Design generation started.',
        { retryable: false },
      )
    }
    const executableInput = executableInputFor(projectId, context, source, {
      ...(data.instruction ? { instruction: data.instruction } : {}),
    })
    const requestFingerprint = sha256Fingerprint({
      operationType: DESIGN_OPERATION_TYPE,
      executionMode: 'worker',
      executableInput,
    })
    const sameSource = await findRecoverableDurableOperation({
      accountId,
      projectId,
      operationType: DESIGN_OPERATION_TYPE,
      fingerprint: requestFingerprint,
    })
    return await registerAndEnqueueDurableOperation({
      operationId: sameSource?.id ?? operationId,
      accountId,
      projectId,
      operationType: DESIGN_OPERATION_TYPE,
      requestFingerprint,
      runtime: resolveAiRuntime(overrides),
      executableInput,
      sourceRevisions: {
        projectRevision: String(executableInput.expectedProjectRevision),
        specDocumentId: executableInput.expectedSpecDocumentId,
        specDocumentRevision: executableInput.expectedSpecDocumentRevision,
        specMeaningfulRevision: executableInput.expectedSpecMeaningfulRevision,
        specWriteRevision: String(executableInput.expectedSpecWriteRevision),
        acDocumentId: executableInput.expectedAcDocumentId,
        acRevision: executableInput.expectedAcRevision,
        acWriteRevision: String(executableInput.expectedAcWriteRevision),
        featureHierarchyRevision: executableInput.expectedFeatureHierarchyRevision,
        ...(executableInput.expectedWireframeRevision
          ? { wireframeRevision: executableInput.expectedWireframeRevision }
          : {}),
        designDirectionId: executableInput.designDirectionId,
        designDirectionRevision: executableInput.designDirectionRevision,
      },
      enqueue,
    })
  } catch (error) {
    if (!(error instanceof AiOperationError)) {
      log.error(
        { operationId, error: summarizeAiError(error) },
        'Failed to start Design generation',
      )
    }
    return toAiFailure(error, operationId)
  }
}

export async function startDesignGenerationOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<StartDurableTechStackRecommendationResult> {
  const authenticated = await authenticateAiInput(input, request, StartDesignGenerationInputSchema)
  if (!authenticated.ok) return authenticated
  return startDesignGenerationForAccount(authenticated.accountId, authenticated.data, overrides)
}

/**
 * Owner-scoped recovery lookup for the exact current source fingerprint. It
 * never starts a new operation and never accepts a stale successful result.
 */
export async function recoverDesignGenerationOperation(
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
    const { context, source } = await resolveDesignRegistrationSource(accountId, data.projectId)
    const existingArtifact = await loadDesignArtifact(data.projectId)
    const executableInput = executableInputFor(data.projectId, context, source, {
      ...(existingArtifact ? { expectedDesignWriteRevision: existingArtifact.writeRevision } : {}),
    })
    const fingerprint = sha256Fingerprint({
      operationType: DESIGN_OPERATION_TYPE,
      executionMode: 'worker',
      executableInput,
    })
    const operation = await findRecoverableDurableOperation({
      accountId,
      projectId: data.projectId,
      operationType: DESIGN_OPERATION_TYPE,
      fingerprint,
    })
    return { ok: true, operationId: operation?.id ?? null }
  } catch (error) {
    return toAiFailure(error)
  }
}
