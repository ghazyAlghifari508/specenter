import { describe, expect, it } from 'vitest'
import { resolveGenerationFailureAction } from '@/features/generation/domain/generation-failure'
import { describeSpecDrift, specDriftMessage } from '@/features/prd/domain/generation/spec-drift'

describe('generation failure recovery mapping', () => {
  it('leads a meaningful source change to the stage that was read', () => {
    const action = resolveGenerationFailureAction('source-conflict')
    expect(action).toMatchObject({
      kind: 'review-source',
      label: 'Review Scope',
      retriesSave: false,
    })
    expect(resolveGenerationFailureAction('source-conflict', 'ac').label).toBe('Review Spec')
    expect(resolveGenerationFailureAction('precondition', 'design').label).toBe(
      'Open acceptance criteria',
    )
  })

  it('offers Retry saving only for an acceptance/save failure', () => {
    expect(resolveGenerationFailureAction('save-failed')).toMatchObject({
      kind: 'retry-save',
      label: 'Retry saving',
      retriesSave: true,
    })
  })

  it('maps connectivity, prerequisite, provider and usage failures correctly', () => {
    expect(resolveGenerationFailureAction('offline').kind).toBe('reconnect')
    expect(resolveGenerationFailureAction('precondition').kind).toBe('open-stage')
    expect(resolveGenerationFailureAction('generation').kind).toBe('retry')
    expect(resolveGenerationFailureAction('interrupted').kind).toBe('retry')
    expect(resolveGenerationFailureAction('insufficient-usage').kind).toBe('upgrade')
  })
})

describe('Spec drift presentation', () => {
  it('names the changed planning stages without leaking content', () => {
    expect(describeSpecDrift('hierarchyRevision')).toEqual(['Features Map'])
    expect(describeSpecDrift('hierarchyRevision,handoffFingerprint')).toEqual([
      'Features Map',
      'Scope',
    ])
    expect(specDriftMessage('hierarchyRevision')).toBe(
      'The Features Map changed after generation started. Review Scope and try again.',
    )
    expect(specDriftMessage('discoveryRevision,stackRevision')).toContain(
      'Discovery and Tech Stack changed',
    )
  })

  it('falls back to a generic scope message when no field is known', () => {
    expect(specDriftMessage(null)).toContain('project scope changed')
    expect(specDriftMessage('unknown.field')).toContain('project scope changed')
  })

  it('names changed stages for AC, Design and Build acceptance failures', () => {
    expect(specDriftMessage('prdRevision,featureRevision')).toBe(
      'The Spec and Features Map changed after generation started. Review Scope and try again.',
    )
    expect(specDriftMessage('designDirectionRevision')).toContain('Design changed')
    expect(specDriftMessage('specDocumentRevision')).toContain('Spec changed')
    expect(specDriftMessage('acRevision')).toContain('Acceptance Criteria changed')
    expect(specDriftMessage('sourceReferences')).toContain('Source provenance changed')
  })
})
