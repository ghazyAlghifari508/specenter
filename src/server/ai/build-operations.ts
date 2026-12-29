import '@tanstack/react-start/server-only'
import {
  RecoverWorkspaceGenerationInputSchema,
  StartBuildGenerationInputSchema,
  type BuildFeatureRetry,
  type BuildGenerationExecutableInput,
  type RecoverWorkspaceGenerationResult,
  type StartBuildGenerationInput,
  type StartDurableTechStackRecommendationResult,
} from '@/schemas/ai'
import { unfinishedBuildUnits } from '@/features/tasks/domain/generation/provisional-plan'
import { createServerLogger } from '@/server/logger'
import {
  loadAcDocument,
  loadDesignArtifact,
  loadDesignDirection,
  loadSpecDocument,
  loadTaskArtifact,
} from '@/server/projects/workspace-records'
import { enqueueAiOperation } from './queue'
import {
  findRecoverableDurableOperation,
  findRecoverableWorkspaceGeneration,
  registerAndEnqueueDurableOperation,
  type DurableEnqueue,
} from './durable-operations'
import { resolveAuthorizedWorkspaceProject, sha256Fingerprint } from './context'
import { loadRetainedBuildDraft } from './build-drafts'
import {
  buildExecutableInput,
  resolveBuildGenerationSource,
  resolveBuildUnits,
} from './build-generation'
import { AiOperationError, summarizeAiError, toAiFailure } from './errors'
import { resolveAiRuntime, type AiExecutionOverrides } from './runtime'
import { authenticateAiInput } from './transport-helpers'

const log = createServerLogger({ name: 'ai-build-operations' })

const BUILD_OPERATION_TYPE = 'build.generate-plan' as const

/**
 * Identity of the Build source being generated. The user instruction and a
 * feature retry shape one run, not the source: leaving them out lets recovery
 * find that run after a reload, and keeps one active operation per source.
 */
function buildRequestFingerprint({
  instruction: _instruction,
  retry: _retry,
  ...sourceInput
}: BuildGenerationExecutableInput): string {
  return sha256Fingerprint({
    operationType: BUILD_OPERATION_TYPE,
    executionMode: 'worker',
    executableInput: sourceInput,
  })
}

interface BuildRegistrationSource {
  context: Awaited<ReturnType<typeof resolveAuthorizedWorkspaceProject>>
  source: ReturnType<typeof resolveBuildGenerationSource>
}

/**
 * Resolves the canonical Build source chain (committed Spec, AC, Feature
 * Canvas, accepted Tech Stack and applicable Design) from PostgreSQL.
 */
async function resolveBuildRegistrationSource(
  accountId: string,
  projectId: string,
): Promise<BuildRegistrationSource> {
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
  const designArtifact = await loadDesignArtifact(projectId)
  const designDirection = await loadDesignDirection(projectId)
  const source = resolveBuildGenerationSource({
    context,
    spec,
    ac,
    designArtifact,
    designDirection,
  })
  return { context, source }
}

/**
 * Checks that the referenced draft belongs to this owner and exact source, and
 * that every requested feature is one of its unfinished features.
 */
async function resolveFeatureRetry(input: {
  accountId: string
  projectId: string
  retry: BuildFeatureRetry
  fingerprint: string
}): Promise<{ instruction?: string }> {
  const draft = await loadRetainedBuildDraft({
    accountId: input.accountId,
    projectId: input.projectId,
    operationId: input.retry.operationId,
  })
  if (!draft) {
    throw new AiOperationError('invalid', 'The Build draft is not available.', {
      retryable: false,
    })
  }
  if (draft.requestFingerprint !== input.fingerprint) {
    throw new AiOperationError('stale', 'The Build draft was created from an earlier source.', {
      retryable: false,
    })
  }
  const unfinished = new Set(unfinishedBuildUnits(draft.document).map((unit) => unit.featureId))
  if (!input.retry.featureIds.every((featureId) => unfinished.has(featureId))) {
    throw new AiOperationError('invalid', 'Only unfinished features can be retried.', {
      retryable: false,
    })
  }
  return draft.instruction ? { instruction: draft.instruction } : {}
}

/**
 * Registers one durable Build plan generation operation bound to the
 * authenticated account and exact canonical source revisions, then enqueues
 * the minimal job through the existing queue.
 */
export async function startBuildGenerationForAccount(
  accountId: string,
  data: StartBuildGenerationInput,
  overrides?: AiExecutionOverrides,
  enqueue: DurableEnqueue = enqueueAiOperation,
): Promise<StartDurableTechStackRecommendationResult> {
  const { operationId, projectId } = data
  try {
    await resolveAuthorizedWorkspaceProject(accountId, projectId)
    // No regenerate-all workflow exists: an existing Build artifact can only be
    // changed through its own mutations, never replaced by a new generation.
    const existingArtifact = await loadTaskArtifact(projectId)
    if (existingArtifact) {
      throw new AiOperationError('conflict', 'This project already has a Build plan.', {
        retryable: false,
      })
    }
    const { context, source } = await resolveBuildRegistrationSource(accountId, projectId)
    if (context.row.revision !== data.expectedProjectRevision) {
      throw new AiOperationError('stale', 'The project changed before Build generation started.', {
        retryable: false,
      })
    }
    if (
      source.spec.documentRevision !== data.expectedSpecDocumentRevision ||
      source.spec.meaningfulRevision !== data.expectedSpecMeaningfulRevision ||
      source.spec.writeRevision !== data.expectedSpecWriteRevision
    ) {
      throw new AiOperationError('stale', 'The Spec changed before Build generation started.', {
        retryable: false,
      })
    }
    if (
      source.ac.revision !== data.expectedAcRevision ||
      source.ac.writeRevision !== data.expectedAcWriteRevision
    ) {
      throw new AiOperationError(
        'stale',
        'Acceptance criteria changed before Build generation started.',
        { retryable: false },
      )
    }
    resolveBuildUnits(source.canvas)
    const requestFingerprint = buildRequestFingerprint(buildExecutableInput({ source, context }))
    const sameSource = await findRecoverableDurableOperation({
      accountId,
      projectId,
      operationType: BUILD_OPERATION_TYPE,
      fingerprint: requestFingerprint,
    })
    // A feature retry repeats the request the draft came from, so its original
    // instruction applies again. An operation that already runs for this source
    // is returned as is: a duplicate retry never starts a second one.
    const instruction =
      data.retry && !sameSource
        ? (
            await resolveFeatureRetry({
              accountId,
              projectId,
              retry: data.retry,
              fingerprint: requestFingerprint,
            })
          ).instruction
        : data.instruction
    const executableInput = buildExecutableInput({
      source,
      context,
      ...(instruction ? { instruction } : {}),
      ...(data.retry ? { retry: data.retry } : {}),
    })
    return await registerAndEnqueueDurableOperation({
      operationId: sameSource?.id ?? operationId,
      accountId,
      projectId,
      operationType: BUILD_OPERATION_TYPE,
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
        stackRevision: executableInput.expectedStackRevision,
        ...(executableInput.expectedDesignArtifactId
          ? {
              designArtifactId: executableInput.expectedDesignArtifactId,
              designVersionId: executableInput.expectedDesignVersionId,
              designContentRevision: executableInput.expectedDesignContentRevision,
            }
          : {}),
      },
      enqueue,
    })
  } catch (error) {
    if (!(error instanceof AiOperationError)) {
      log.error({ operationId, error: summarizeAiError(error) }, 'Failed to start Build generation')
    }
    return toAiFailure(error, operationId)
  }
}

export async function startBuildGenerationOperation(
  input: unknown,
  request?: Request,
  overrides?: AiExecutionOverrides,
): Promise<StartDurableTechStackRecommendationResult> {
  const authenticated = await authenticateAiInput(input, request, StartBuildGenerationInputSchema)
  if (!authenticated.ok) return authenticated
  return startBuildGenerationForAccount(authenticated.accountId, authenticated.data, overrides)
}

/**
 * Owner-scoped recovery lookup for the exact current source fingerprint. It
 * never starts a new operation and never accepts a stale successful result.
 */
export async function recoverBuildGenerationOperation(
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
    const { context, source } = await resolveBuildRegistrationSource(accountId, data.projectId)
    return await findRecoverableWorkspaceGeneration({
      accountId,
      projectId: data.projectId,
      operationType: BUILD_OPERATION_TYPE,
      fingerprint: buildRequestFingerprint(buildExecutableInput({ source, context })),
    })
  } catch (error) {
    return toAiFailure(error)
  }
}
