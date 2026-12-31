import { describe, expect, it } from 'vitest'
import { replaceInternalReferences } from '@/features/project-assistant/domain/assistant-references'

const FEATURE = {
  id: '1014451a-e854-49ba-8d82-d36adeb76956:catalog-search',
  label: 'Search and Filter Catalog',
}
const FEATURE_ROOT = { id: '1014451a-e854-49ba-8d82-d36adeb76956:catalog', label: 'Storefront' }
const CRITERION = { id: 'ac_3944a474-55aa-4855-9ed2-5bc30500c026_4', label: 'AC-004' }

describe('assistant answers name items instead of internal ids', () => {
  it('replaces every known id, including backticked ones, with what the user sees', () => {
    const message = [
      `I added a subfeature under the feature ${FEATURE.id}.`,
      `It is checked by \`${CRITERION.id}\`.`,
    ].join(' ')

    expect(replaceInternalReferences(message, [FEATURE_ROOT, FEATURE, CRITERION])).toBe(
      'I added a subfeature under the feature Search and Filter Catalog. It is checked by AC-004.',
    )
  })

  it('drops an id repeated after the title it stands for', () => {
    expect(
      replaceInternalReferences(`Extends “Search and Filter Catalog” (${FEATURE.id}).`, [FEATURE]),
    ).toBe('Extends “Search and Filter Catalog”.')
  })

  it('keeps a shorter id from rewriting part of a longer one', () => {
    expect(replaceInternalReferences(`See ${FEATURE.id}: done.`, [FEATURE_ROOT, FEATURE])).toBe(
      'See Search and Filter Catalog: done.',
    )
  })

  it('leaves ordinary words and unknown text unchanged', () => {
    const message = 'Search the cart: the checkout keeps AC-004 and CR-1.'
    expect(
      replaceInternalReferences(message, [
        { id: 'search', label: 'Search area' },
        { id: 'checkout', label: 'Checkout area' },
        FEATURE,
      ]),
    ).toBe(message)
  })
})
