import '@tanstack/react-start/server-only'
import type { Queue } from 'pg-boss'
import { z } from 'zod'
import { AiOperationIdSchema } from '@/schemas/ai'

/** Single P06 durable execution queue; no speculative per-artifact queues. */
export const AI_OPERATION_QUEUE = 'ai-operation-execute'

/**
 * Queue defaults chosen for the durable worker foundation:
 * - retryLimit 0: retries are coordinated inside the operation attempt budget,
 *   so pg-boss never multiplies provider attempts.
 * - expireInSeconds 480: above the longest operation deadline (420s Design
 *   generation, which spends its budget across a manifest call and bounded
 *   per-screen HTML calls) plus claim/finalization overhead.
 * - retention/deleteAfter keep completed job metadata for a bounded period.
 */
export const AI_OPERATION_QUEUE_EXPIRATION_SECONDS = 480

export const AI_OPERATION_QUEUE_OPTIONS: Omit<Queue, 'name'> = {
  policy: 'standard',
  retryLimit: 0,
  expireInSeconds: AI_OPERATION_QUEUE_EXPIRATION_SECONDS,
  retentionSeconds: 7 * 24 * 60 * 60,
  deleteAfterSeconds: 24 * 60 * 60,
}

/**
 * Minimal durable job payload. Executable input and canonical context live on
 * the server-owned operation row and canonical project data, never in the job.
 */
export const AiOperationQueuePayloadSchema = z
  .object({
    operationId: AiOperationIdSchema,
  })
  .strict()
export type AiOperationQueuePayload = z.infer<typeof AiOperationQueuePayloadSchema>
