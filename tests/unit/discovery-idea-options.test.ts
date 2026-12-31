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
