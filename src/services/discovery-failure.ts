import type { AiOperationFailure } from '@/schemas/ai'
import { DiscoveryAnalysisError, type AnalysisOutcome } from '@/services/discovery'

/**
 * Maps a safe AI operation failure onto the Discovery surface outcome. Shared
 * by the server-function and streaming transports so both report identical
 * cancellation, network and generic failure distinctions.
 */
export function toDiscoveryAnalysisError(failure: AiOperationFailure): DiscoveryAnalysisError {
  if (failure.reason === 'cancelled') {
    return new DiscoveryAnalysisError('cancelled', 'AI request cancelled.')
  }
  if (failure.reason === 'network') {
    return new DiscoveryAnalysisError('network-interrupted', failure.message)
  }
  const code: Exclude<AnalysisOutcome, 'success'> = 'failed'
  return new DiscoveryAnalysisError(code, failure.message)
}
