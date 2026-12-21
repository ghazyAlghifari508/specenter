import type { AcGenerationServiceResult } from '@/services/acceptance-criteria-generation'
import type { PrdGenerationResult } from '@/services/prd-generation'

/**
 * Test doubles keep the synchronous prototype result; the production adapter
 * returns a durable handle. These helpers narrow the shared service union in
 * isolated tests without weakening production behavior.
 */
export function unwrapAcResult(outcome: AcGenerationServiceResult) {
  if (outcome.mode !== 'result') {
    throw new Error('Expected a synchronous acceptance criteria result')
  }
  return outcome.result
}

export function unwrapPrdResult(outcome: PrdGenerationResult) {
  if (outcome.mode !== 'handoff') {
    throw new Error('Expected a synchronous Spec handoff')
  }
  return outcome.handoff
}
