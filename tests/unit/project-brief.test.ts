import { describe, expect, it } from 'vitest'
import {
  buildProjectBriefFromConfirmed,
  buildProjectBriefFromDraft,
  isExplicitExclusionValue,
  type ProjectBriefDecision,
  type ProjectBriefModel,
} from '@/features/discovery/domain/project-brief'
import {
  DEFAULT_DISCOVERY_QUESTIONS,
  type ConfirmedDiscoveryContext,
  type DiscoveryAnswer,
  type DiscoveryQuestion,
} from '@/schemas/discovery'

function answer(questionId: string, overrides: Partial<DiscoveryAnswer> = {}): DiscoveryAnswer {
  return {
    questionId,
    selectedIds: [],
    otherSelected: false,
    otherText: '',
    customItems: [],
    freeText: '',
    uncertain: false,
    optionalDeclined: false,
    ...overrides,
  }
}

const bl04WithOptions: DiscoveryQuestion = {
  ...DEFAULT_DISCOVERY_QUESTIONS.find((question) => question.id === 'BL04')!,
  options: [
    { id: 'tracking', label: 'Income and expense tracking' },
    { id: 'export', label: 'Export custom reports' },
    { id: 'recurring', label: 'Recurring transactions' },
  ],
}

const bl06WithOptions: DiscoveryQuestion = {
  ...DEFAULT_DISCOVERY_QUESTIONS.find((question) => question.id === 'BL06')!,
  options: [
    { id: 'no-additional-requirements', label: 'No additional requirements' },
    { id: 'finance-no-bank-sync', label: 'No bank synchronization' },
    { id: 'offline', label: 'Offline access' },
  ],
}

function baselineQuestions(): DiscoveryQuestion[] {
  return DEFAULT_DISCOVERY_QUESTIONS.map((question) => {
    if (question.id === 'BL04') return bl04WithOptions
    if (question.id === 'BL06') return bl06WithOptions
    return question
  })
}

function fullyAnswered(): Record<string, DiscoveryAnswer> {
  return {
    BL01: answer('BL01', {
      otherSelected: true,
      otherText: 'University students who struggle to track spending',
    }),
    BL02: answer('BL02', { selectedIds: ['spreadsheets-documents'] }),
    BL03: answer('BL03', { selectedIds: ['save-time'] }),
    BL04: answer('BL04', {
      selectedIds: ['tracking', 'export'],
      customItems: ['Printable receipts, with filters'],
    }),
    BL05: answer('BL05', { selectedIds: ['ease-of-use', 'privacy'] }),
    BL06: answer('BL06', { selectedIds: ['offline'] }),
  }
}

function build(answers: Record<string, DiscoveryAnswer>, questions = baselineQuestions()) {
  return buildProjectBriefFromDraft({
    questions,
    answers,
    projectName: 'Ledgerly',
    ideaText: 'A ledger app for students to track spending.',
    analysisSummary: '',
  })
}

function decisionById(model: ProjectBriefModel, questionId: string): ProjectBriefDecision {
  const found = model.sections
    .flatMap((section) => section.decisions)
    .find((decision) => decision.sourceQuestionId === questionId)
  if (!found) {
    throw new Error(`No brief decision for ${questionId}`)
  }
  return found
}

describe('buildProjectBriefFromDraft', () => {
  it('groups baseline answers into Product direction and First release with brief labels', () => {
    const model = build(fullyAnswered())

    expect(model.sections.map((section) => section.title)).toEqual([
      'Product direction',
      'First release',
      'Constraints & boundaries',
    ])
    expect(decisionById(model, 'BL01').label).toBe('Target users & problem')
    expect(decisionById(model, 'BL01').values).toEqual([
      'University students who struggle to track spending',
    ])
    expect(decisionById(model, 'BL02').label).toBe('Current approach')
    expect(decisionById(model, 'BL02').values).toEqual(['Using spreadsheets or documents'])
    expect(decisionById(model, 'BL03').label).toBe('Primary outcome')
    expect(decisionById(model, 'BL03').values).toEqual(['Save users time'])
    expect(decisionById(model, 'BL04').label).toBe('Essential capabilities')
    expect(decisionById(model, 'BL05').label).toBe('Product priorities')
    expect(model.openDecisions).toEqual([])
  })

  it('keeps each BL04 capability and custom item as one value, commas intact', () => {
    const model = build(fullyAnswered())

    expect(decisionById(model, 'BL04').values).toEqual([
      'Income and expense tracking',
      'Export custom reports',
      'Printable receipts, with filters',
    ])
  })

  it('shows BL05 priorities verbatim without inventing Must/Should/Optional levels', () => {
    const model = build(fullyAnswered())
    const values = decisionById(model, 'BL05').values

    expect(values).toEqual(['Ease of use', 'Privacy'])
    expect(values.join(' ')).not.toMatch(/must|should|optional/i)
  })

  it('does not treat an unselected BL04 capability as an exclusion', () => {
    const model = build(fullyAnswered())
    const constraints = model.sections.find((section) => section.id === 'constraints')!

    expect(decisionById(model, 'BL04').values).not.toContain('Recurring transactions')
    expect(constraints.decisions.flatMap((decision) => decision.values)).not.toContain(
      'Recurring transactions',
    )
    expect(constraints.decisions.flatMap((decision) => decision.values)).toEqual(['Offline access'])
  })

  it('splits BL06 wording into additional requirements and explicit exclusions only', () => {
    const answers = fullyAnswered()
    answers.BL06 = answer('BL06', {
      selectedIds: ['offline', 'finance-no-bank-sync'],
      otherSelected: true,
      otherText: 'Do not integrate advertising trackers',
    })
    const model = build(answers)
    const constraints = model.sections.find((section) => section.id === 'constraints')!

    expect(constraints.decisions.map((decision) => decision.label)).toEqual([
      'Additional requirements',
      'Explicitly excluded',
    ])
    const excluded = constraints.decisions.find(
      (decision) => decision.label === 'Explicitly excluded',
    )!
    expect(excluded.values.sort()).toEqual([
      'Do not integrate advertising trackers',
      'No bank synchronization',
    ])
    const additional = constraints.decisions.find(
      (decision) => decision.label === 'Additional requirements',
    )!
    expect(additional.values).toEqual(['Offline access'])
  })

  it('omits the constraints section entirely for "No additional requirements"', () => {
    const answers = fullyAnswered()
    answers.BL06 = answer('BL06', { selectedIds: ['no-additional-requirements'] })
    const model = build(answers)

    expect(model.sections.map((section) => section.id)).not.toContain('constraints')
  })

  it('keeps uncertain, missing-required, optional-declined and recommended states distinct', () => {
    const answers = fullyAnswered()
    answers.BL02 = answer('BL02', { uncertain: true })
    answers.BL03 = answer('BL03')
    answers.BL06 = answer('BL06', { optionalDeclined: true })
    const model = build(answers)

    expect(decisionById(model, 'BL02').state).toBe('uncertain')
    expect(decisionById(model, 'BL03').state).toBe('missing-required')
    expect(decisionById(model, 'BL06').state).toBe('optional-declined')
    expect(model.openDecisions.map((decision) => decision.sourceQuestionId)).toEqual([
      'BL02',
      'BL03',
    ])
    expect(model.openDecisions.map((decision) => decision.sourceQuestionId)).not.toContain('BL06')
  })

  it('flags an unconfirmed recommended answer without blocking answered state', () => {
    const answers = fullyAnswered()
    answers.BL02 = answer('BL02', {
      selectedIds: ['manual-process'],
      provenance: 'recommended',
      recommendationConfirmed: false,
    })
    const model = build(answers)

    expect(decisionById(model, 'BL02').state).toBe('recommended-unconfirmed')
    expect(decisionById(model, 'BL02').values).toEqual(['Through a manual process'])
    expect(model.openDecisions.map((decision) => decision.sourceQuestionId)).toEqual(['BL02'])
  })

  it('groups adaptive questions under Product decisions by their section title, prompt as label', () => {
    const adaptive: DiscoveryQuestion = {
      id: 'AD01',
      code: 'AD01',
      sectionTitle: 'Billing',
      prompt: 'How will users pay?',
      helperText: '',
      type: 'single-choice',
      presentation: 'rows',
      required: true,
      allowOther: false,
      allowAddFeature: false,
      allowNotSureYet: false,
      allowNothingElse: false,
      options: [{ id: 'stripe', label: 'Stripe' }],
    }
    const neutral: DiscoveryQuestion = {
      ...adaptive,
      id: 'AD02',
      code: 'AD02',
      sectionTitle: 'Project details',
      prompt: 'Which reporting cadence fits?',
      options: [{ id: 'weekly', label: 'Weekly' }],
    }
    const answers = {
      ...fullyAnswered(),
      AD01: answer('AD01', { selectedIds: ['stripe'] }),
      AD02: answer('AD02', { selectedIds: ['weekly'] }),
    }
    const model = build(answers, [...baselineQuestions(), adaptive, neutral])
    const productDecisions = model.sections.find((section) => section.id === 'product-decisions')!

    expect(productDecisions.title).toBe('Product decisions')
    const billing = productDecisions.groups.find((group) => group.title === 'Billing')!
    expect(billing.decisions[0]?.label).toBe('How will users pay?')
    expect(billing.decisions[0]?.values).toEqual(['Stripe'])
    const ungrouped = productDecisions.groups.find((group) => !group.title)!
    expect(ungrouped.decisions.map((decision) => decision.label)).toEqual([
      'Which reporting cadence fits?',
    ])
  })

  it('shows the analysis summary as overview only when distinct from the idea text', () => {
    const base = { questions: baselineQuestions(), answers: fullyAnswered(), projectName: 'X' }
    const distinct = buildProjectBriefFromDraft({
      ...base,
      ideaText: 'Raw idea.',
      analysisSummary: 'A refined summary.',
    })
    expect(distinct.overview).toBe('A refined summary.')
    expect(distinct.overviewSource).toBe('analysis-summary')

    const identical = buildProjectBriefFromDraft({
      ...base,
      ideaText: 'Same text.',
      analysisSummary: 'Same text.',
    })
    expect(identical.overview).toBeNull()
  })
})

describe('explicit exclusion detection', () => {
  it('matches only negation-led exclusion wording', () => {
    expect(isExplicitExclusionValue('No bank synchronization')).toBe(true)
    expect(isExplicitExclusionValue('Do not integrate advertising trackers')).toBe(true)
    expect(isExplicitExclusionValue('Never sell user data')).toBe(true)
    expect(isExplicitExclusionValue('Offline access')).toBe(false)
    expect(isExplicitExclusionValue('Recurring transactions')).toBe(false)
  })
})

describe('buildProjectBriefFromConfirmed', () => {
  it('derives the brief from confirmed items only, preserving unmatched display values', () => {
    const confirmed: ConfirmedDiscoveryContext = {
      projectId: 'proj_1',
      projectName: 'Ledgerly',
      ideaText: 'A ledger app for students.',
      categoryKey: 'generic',
      analysisSummary: '',
      confirmedAt: '2026-01-01T00:00:00.000Z',
      items: [
        {
          questionId: 'BL01',
          code: 'BL01',
          sectionTitle: 'Project basics',
          prompt: 'Who are you building this for, and what problem do they face?',
          displayValue: 'University students',
          rawAnswer: answer('BL01', { otherSelected: true, otherText: 'University students' }),
        },
        {
          questionId: 'BL03',
          code: 'BL03',
          sectionTitle: 'Project basics',
          prompt: 'What is the main outcome your app should deliver?',
          displayValue: 'Save users time',
          rawAnswer: answer('BL03', { selectedIds: ['save-time'] }),
        },
        {
          questionId: 'AD99',
          code: 'AD99',
          sectionTitle: 'Legacy',
          prompt: 'A retired question?',
          displayValue: 'Legacy persisted answer',
          rawAnswer: answer('AD99', { freeText: 'Legacy persisted answer' }),
        },
      ],
    }
    const model = buildProjectBriefFromConfirmed({ confirmed, questions: baselineQuestions() })

    expect(model.sourceKind).toBe('confirmed')
    expect(model.projectName).toBe('Ledgerly')
    expect(decisionById(model, 'BL01').values).toEqual(['University students'])
    expect(decisionById(model, 'BL03').values).toEqual(['Save users time'])
    // Unmatched confirmed item keeps its persisted display value verbatim.
    expect(decisionById(model, 'AD99').values).toEqual(['Legacy persisted answer'])
    // Questions absent from confirmed items do not appear as decisions.
    expect(model.sections.flatMap((s) => s.decisions).map((d) => d.sourceQuestionId)).not.toContain(
      'BL02',
    )
  })
})
