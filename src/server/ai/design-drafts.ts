import '@tanstack/react-start/server-only'
import type { DesignProvisionalDocument } from '@/features/design/domain/generation/provisional-design'
import { DesignGenerationExecutableInputSchema } from '@/schemas/ai'
import { recoverableOperationProgress } from './operation-progress'
import { getOperationById } from './operations-store'

export interface RetainedDesignDraft {
  document: DesignProvisionalDocument
  /** User instruction of the generation the draft came from. */
  instruction?: string
  requestFingerprint: string | null
}

/**
 * Validated draft of a failed or cancelled Design generation. A foreign, missing
 * or still running operation is indistinguishable from one without a draft.
 */
export async function loadRetainedDesignDraft(input: {
  accountId: string
  projectId: string | null
  operationId: string
}): Promise<RetainedDesignDraft | null> {
  const operation = await getOperationById(input.operationId)
  if (
    !operation ||
    operation.accountId !== input.accountId ||
    operation.projectId !== input.projectId ||
    operation.operationType !== 'design.generate-screens' ||
    (operation.status !== 'failed' && operation.status !== 'cancelled')
  ) {
    return null
  }
  const document = recoverableOperationProgress(operation.operationType, operation.progress)?.design
  if (!document?.frames?.length) return null
  const executable = DesignGenerationExecutableInputSchema.safeParse(operation.executableInput)
  return {
    document,
    ...(executable.success && executable.data.instruction
      ? { instruction: executable.data.instruction }
      : {}),
    requestFingerprint: operation.requestFingerprint,
  }
}
