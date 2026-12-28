import '@tanstack/react-start/server-only'
import { z } from 'zod'
import {
  GenerateFollowUpQuestionsAiInputSchema,
  RecommendAllDiscoveryAnswersAiInputSchema,
} from '@/schemas/ai'
import {
  executeGenerateFollowUpQuestionsForAccount,
  executeRecommendAllDiscoveryAnswersForAccount,
} from './discovery-operations'
import { createAiStreamResponse } from './streaming-transport'
import { authenticateAiInput } from './transport-helpers'

const DiscoveryStreamRequestSchema = z.discriminatedUnion('operation', [
  z
    .object({
      operation: z.literal('follow-up-questions'),
      input: z.unknown(),
    })
    .strict(),
  z
    .object({
      operation: z.literal('recommend-all'),
      input: z.unknown(),
    })
    .strict(),
])

function failureStatus(reason: string): number {
  if (reason === 'session') return 401
  if (reason === 'restricted') return 403
  if (reason === 'invalid') return 400
  return 500
}

function jsonFailure(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/**
 * Authenticated SSE transport for Discovery operations that expose real
 * incremental progress. Validation, authorization, prompts, structured
 * execution and persistence remain in the existing server-only operation
 * functions; this handler only forwards their validated events.
 */
export async function handleDiscoveryStreamRequest(request: Request): Promise<Response> {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return jsonFailure({ ok: false, reason: 'invalid', message: 'Invalid stream request.' }, 400)
  }
  const envelope = DiscoveryStreamRequestSchema.safeParse(raw)
  if (!envelope.success) {
    return jsonFailure({ ok: false, reason: 'invalid', message: 'Invalid stream request.' }, 400)
  }

  if (envelope.data.operation === 'follow-up-questions') {
    const authenticated = await authenticateAiInput(
      envelope.data.input,
      request,
      GenerateFollowUpQuestionsAiInputSchema,
    )
    if (!authenticated.ok) {
      return jsonFailure(authenticated, failureStatus(authenticated.reason))
    }
    return createAiStreamResponse({
      signal: request.signal,
      run: async ({ send }) => {
        // A browser disconnect must not cancel the recoverable follow-up batch
        // operation; explicit cancellation runs through operation control.
        const outcome = await executeGenerateFollowUpQuestionsForAccount(
          authenticated.accountId,
          authenticated.data,
          undefined,
          undefined,
          {
            onStage: (stage) => send('stage', { stage }),
            onQuestion: (question) => send('question', { question }),
          },
        )
        if (outcome.ok) {
          send('result', outcome)
        } else {
          send('error', outcome)
        }
      },
    })
  }

  const authenticated = await authenticateAiInput(
    envelope.data.input,
    request,
    RecommendAllDiscoveryAnswersAiInputSchema,
  )
  if (!authenticated.ok) {
    return jsonFailure(authenticated, failureStatus(authenticated.reason))
  }
  return createAiStreamResponse({
    signal: request.signal,
    run: async ({ send, signal }) => {
      const outcome = await executeRecommendAllDiscoveryAnswersForAccount(
        authenticated.accountId,
        authenticated.data,
        undefined,
        signal,
        {
          onStage: (stage) => send('stage', { stage }),
          onRecommendation: (recommendation) => send('recommendation', recommendation),
        },
      )
      if (outcome.ok) {
        send('result', outcome)
      } else {
        send('error', outcome)
      }
    },
  })
}
