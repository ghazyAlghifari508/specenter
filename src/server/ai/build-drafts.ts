import '@tanstack/react-start/server-only'
import type { BuildProvisionalDocument } from '@/features/tasks/domain/generation/provisional-plan'
import { BuildGenerationExecutableInputSchema } from '@/schemas/ai'
import { recoverableOperationProgress } from './operation-progress'
import { getOperationById } from './operations-store'

export interface RetainedBuildDraft {
  document: BuildProvisionalDocument
  /** User instruction of the generation the draft came from. */
  instruction?: string
  requestFingerprint: string | null
}

/**
 * Validated draft of a failed or cancelled Build generation. A foreign, missing
 * or still running operation is indistinguishable from one without a draft.
 */
export async function loadRetainedBuildDraft(input: {
  accountId: string
  projectId: string | null
  operationId: string
}): Promise<RetainedBuildDraft | null> {
  const operation = await getOperationById(input.operationId)
  if (
    !operation ||
    operation.accountId !== input.accountId ||
    operation.projectId !== input.projectId ||
    operation.operationType !== 'build.generate-plan' ||
    (operation.status !== 'failed' && operation.status !== 'cancelled')
  ) {
    return null
  }
  const document = recoverableOperationProgress(operation.operationType, operation.progress)?.build
  if (!document) return null
  const executable = BuildGenerationExecutableInputSchema.safeParse(operation.executableInput)
  return {
    document,
    ...(executable.success && executable.data.instruction
      ? { instruction: executable.data.instruction }
      : {}),
    requestFingerprint: operation.requestFingerprint,
  }
}
