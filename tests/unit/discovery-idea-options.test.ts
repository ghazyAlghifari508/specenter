import { describe, expect, it } from 'vitest'
import { buildContextualDefaultQuestions } from '@/features/discovery/content/discovery-fixtures'
import { validateDiscoveryDraftContent } from '@/features/discovery/domain/discovery-validation'
import { createEmptyAnswer, type DiscoveryAnswer } from '@/schemas/discovery'

const INVENTORY_IDEA =
  'Build an inventory management system for a small business. Staff should be able to manage products, categories, suppliers, stock movements, low-stock alerts, and inventory reports. Administrators should be able to manage user permissions and review inventory activity.'

const HOTEL_IDEA =
  'Build a hotel booking website where guests can discover hotels, search available rooms by destination and travel dates, filter results, inspect hotel and room details, complete reservations, and manage bookings. Administrators should be able to manage hotel information, room availability, pricing, and reservations.'

function labels(ideaText: string, questionId: string): string[] {
  const question = buildContextualDefaultQuestions({
    ideaText,
    answers: {},
    platform: 'web',
  }).find((item) => item.id === questionId)
  return question?.options.map((option) => option.label) ?? []
}

describe('discovery options for ideas outside the prepared domains', () => {
  it('offers the capabilities the idea itself lists', () => {
    expect(labels(INVENTORY_IDEA, 'BL04')).toEqual([
      'Manage products',
      'Manage categories',
      'Manage suppliers',
      'Manage stock movements',
      'Manage low-stock alerts',
      'Manage inventory reports',
      'Manage user permissions',
      'Review inventory activity',
      'Responsive and accessible browser experience',
    ])
  })

  it('names the people the idea describes as target users', () => {
    const users = labels(INVENTORY_IDEA, 'BL01')

    expect(users).toContain('Staff who need to manage products')
    expect(users).toContain('Administrators who need to manage user permissions')
    expect(users).toContain('A small business looking for a clearer workflow')
  })

  it('does not present a hotel reservation idea as a salon appointment product', () => {
    const offered = [...labels(HOTEL_IDEA, 'BL01'), ...labels(HOTEL_IDEA, 'BL04')]
    const constraints = labels(HOTEL_IDEA, 'BL06')

    expect([...offered, ...constraints].join(' ')).not.toMatch(
      /salon|appointment|service listings|available hours/i,
    )
    expect(offered).toContain('Guests who need to discover hotels')
    expect(offered).toContain('Search available rooms by destination and travel dates')
    expect(offered).toContain('Inspect hotel and room details')
    expect(offered).toContain('Manage room availability')
  })

  it('keeps a draft saved with earlier option ids valid', () => {
    const answers: Record<string, DiscoveryAnswer> = {
      BL04: {
        ...createEmptyAnswer('BL04'),
        selectedIds: ['generic-create-records', 'generic-view-history'],
      },
    }
    const validation = validateDiscoveryDraftContent(
      {
        ideaText: INVENTORY_IDEA,
        categoryKey: 'generic',
        inferredName: 'Inventory',
        analysisSummary: 'Inventory management for a small business.',
        currentQuestionIndex: 3,
        currentSection: 'basics',
        sequenceVersion: 3,
        phase: 'basic',
        viewMode: 'questions',
        questions: [],
        answers,
        updatedAt: '2026-12-31T00:00:00.000Z',
      },
      'web',
    )

    expect(validation).toMatchObject({ ok: true })
  })
})

describe('discovery options for an idea written as a list of actions', () => {
  const PLANT_IDEA =
    'A mobile app for one person to keep their indoor plants watered. Add plants with how often each needs water, see which ones are due today, mark a plant as watered and look back at its watering history. Everything stays on the phone: it works fully offline, with no accounts.'

  it('offers the listed actions as capabilities', () => {
    expect(labels(PLANT_IDEA, 'BL04').slice(0, 4)).toEqual([
      'Add plants with how often each needs water',
      'See which ones are due today',
      'Mark a plant as watered',
      'Look back at its watering history',
    ])
  })

  it('names the audience without the goal that follows it', () => {
    expect(labels(PLANT_IDEA, 'BL01')).toContain('One person looking for a clearer workflow')
  })

  it('never builds a label around a goal or an instruction to build the app', () => {
    const goal = 'A tool for busy parents to organise school runs.'
    const request = 'Create a mobile app for tracking my reading.'

    expect(labels(goal, 'BL01')).toContain('Busy parents looking for a clearer workflow')
    expect(labels(goal, 'BL04')).toContain('Create and update the main workflow')
    expect([...labels(goal, 'BL04'), ...labels(request, 'BL04')].join(' | ')).not.toMatch(
      /parents to|mobile app|tracking my/i,
    )
  })
})
