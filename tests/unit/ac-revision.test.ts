import { describe, expect, it } from 'vitest'
import { computeAcDiff } from '@/features/ac/domain/diff'
import { composeAcRevision, type AcRevisionItem } from '@/features/ac/domain/revision'
import type { AcceptanceCriterion } from '@/schemas/ac'

// An assistant revision names only what changes, so a long criteria list can be
// edited and a criterion that was not mentioned can never be removed.

const NOW = '2026-12-31T00:00:00.000Z'
const LATER = '2027-01-01T00:00:00.000Z'

function criterion(number: number): AcceptanceCriterion {
  return {
    id: `ac_${number}`,
    displayId: `AC-00${number}`,
    projectId: 'proj_ac_revision',
    featureId: null,
    moduleTitle: 'Records',
    sourceRequirementIds: [],
    title: `Criterion ${number}`,
    criterionKind: 'scenario',
    statement: null,
    details: [],
    givenText: 'Given a record.',
    whenText: 'It is saved.',
    thenText: 'It is listed.',
    additionalConditions: [],
    scenarioType: null,
    sourcePrdRevision: 'spec_rev',
    order: number - 1,
    createdAt: NOW,
    updatedAt: NOW,
  }
}

function item(title: string, ref?: string): AcRevisionItem {
  return {
    ...(ref ? { ref } : {}),
    title,
    criterionKind: 'scenario',
    statement: null,
    givenText: 'Given an input.',
    whenText: 'It is rejected.',
    thenText: 'A plain message explains why.',
    additionalConditions: [],
    scenarioType: null,
    featureRef: null,
    requirementRefs: [],
    details: [],
  }
}

const current = [criterion(1), criterion(2), criterion(3)]

function revise(criteria: AcRevisionItem[], removeRefs: string[] = []) {
  return composeAcRevision({
    current,
    criteria,
    removeRefs,
    projectId: 'proj_ac_revision',
    nextDisplayNumber: 4,
    operationId: 'op_revision',
    sourcePrdRevision: 'spec_rev',
    moduleTitleFor: () => 'Project',
    nowIso: LATER,
  })
}

function criteriaOf(result: ReturnType<typeof composeAcRevision>): AcceptanceCriterion[] {
  if (!result.ok) throw new Error(result.errors.join(' '))
  return result.criteria
}

describe('assistant criteria revision', () => {
  it('adds a criterion without touching the ones it does not mention', () => {
    const next = criteriaOf(revise([item('Explain a failed save')]))

    expect(next.slice(0, 3)).toEqual(current)
    expect(next[3]).toMatchObject({
      displayId: 'AC-004',
      title: 'Explain a failed save',
      order: 3,
    })
    expect(computeAcDiff(current, next).map((change) => change.kind)).toEqual(['add'])
  })

  it('changes one criterion in place and removes only the listed one', () => {
    const next = criteriaOf(revise([item('Reworded', 'ac_2')], ['ac_3']))

    expect(next.map((entry) => [entry.displayId, entry.title])).toEqual([
      ['AC-001', 'Criterion 1'],
      ['AC-002', 'Reworded'],
    ])
    expect(next[0]).toBe(current[0])
    expect(computeAcDiff(current, next).map((change) => [change.kind, change.criterionId])).toEqual(
      [
        ['modify', 'ac_2'],
        ['remove', 'ac_3'],
      ],
    )
  })

  it.each([
    ['an unknown criterion to change', [item('X', 'ac_9')], []],
    ['an unknown criterion to remove', [], ['ac_9']],
    ['the same criterion changed and removed', [item('X', 'ac_1')], ['ac_1']],
  ])('rejects %s', (_name, criteria, removeRefs) => {
    expect(revise(criteria, removeRefs).ok).toBe(false)
  })
})
