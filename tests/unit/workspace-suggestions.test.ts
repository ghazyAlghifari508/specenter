import { describe, expect, it } from 'vitest'
import {
  MAX_SUGGESTIONS,
  selectSuggestions,
  type SuggestionBoundaries,
} from '@/features/project-assistant/domain/contextual-shortcuts'
import { specSectionById, visibleHtmlText } from '@/server/ai/prompt-material'
import type { WorkspaceSuggestion } from '@/schemas/ai'

const NOTHING: SuggestionBoundaries = { existingTitles: [], excludedTitles: [] }

function suggestion(label: string, prompt?: string): WorkspaceSuggestion {
  return {
    label,
    prompt: prompt ?? `Describe how "${label}" works for customers who browse the furniture shop.`,
    icon: 'add',
  }
}

const labels = (candidates: WorkspaceSuggestion[], boundaries = NOTHING) =>
  selectSuggestions(candidates, boundaries).suggestions.map(({ label }) => label)

describe('assistant suggestions', () => {
  it('keeps product improvements and rejects checks of the artifact', () => {
    const improvements = [
      suggestion('Add typo-tolerant search'),
      suggestion('Define return policy'),
      suggestion('Handle delivery restrictions'),
      suggestion('Optimize product images'),
    ]
    expect(labels(improvements)).toEqual(improvements.map(({ label }) => label))

    const { suggestions, problems } = selectSuggestions(
      [
        suggestion('Find missing screens'),
        suggestion('Find overlapping criteria'),
        suggestion('Identify uncovered requirements'),
        suggestion('Revise Keyword Search'),
        suggestion('Check feature screens'),
        suggestion(
          'Complete the catalog',
          'Add the missing acceptance criteria for the storefront catalog feature.',
        ),
      ],
      NOTHING,
    )
    expect(suggestions).toEqual([])
    expect(problems).toHaveLength(6)
    expect(problems[0]).toContain('Find missing screens')
  })

  it('accepts a prompt about missing data, which is product behavior', () => {
    expect(
      labels([
        suggestion(
          'Explain missing dimensions',
          'Show a short note on the product page when the dimensions of a piece are missing.',
        ),
      ]),
    ).toEqual(['Explain missing dimensions'])
  })

  it('does not propose what the project already has or what the user excluded', () => {
    const boundaries = {
      existingTitles: ['Product comparison', '3.2 Return policy', 'Checkout'],
      excludedTitles: ['Customer accounts'],
    }
    expect(
      labels(
        [
          suggestion('Add product comparisons'),
          suggestion('Define return policy'),
          suggestion('Add customer accounts'),
          suggestion('Refine checkout'),
          suggestion('Filter by dimensions'),
        ],
        boundaries,
      ),
    ).toEqual(['Refine checkout', 'Filter by dimensions'])
  })

  it('rejects unfinished, truncated and internal text', () => {
    const complete = 'Let shoppers filter the catalog by width, depth and height'
    expect(
      labels([
        suggestion('Filter by width', `${complete}`),
        suggestion('Filter by depth', `${complete}...`),
        suggestion('Filter by height', `${complete} in [unit].`),
        suggestion('Filter by size', 'Add filters.'),
        suggestion('Filter by feature', `${complete} on feat_catalog_search.`),
        suggestion('Filter by criterion', `${complete} as AC-012 describes.`),
        suggestion('Filter the whole product catalog by every dimension', `${complete}.`),
        suggestion('Filter by dimensions', `${complete}.`),
      ]),
    ).toEqual(['Filter by dimensions'])
  })

  it('shows each subject once and at most four suggestions', () => {
    expect(
      labels([
        suggestion('Add wish lists'),
        suggestion('Introduce wish list'),
        suggestion('Add gift wrapping'),
      ]),
    ).toEqual(['Add wish lists', 'Add gift wrapping'])
    const many = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'].map((name) =>
      suggestion(`Add ${name} view`),
    )
    expect(labels(many)).toHaveLength(MAX_SUGGESTIONS)
  })
})

describe('suggestion material', () => {
  it('reads a selected section with its nested sections and nothing after it', () => {
    const heading = (blockId: string, level: number, text: string) => ({
      type: 'heading',
      attrs: { blockId, level },
      content: [{ type: 'text', text }],
    })
    const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
    const content = {
      type: 'doc',
      content: [
        heading('sec_a', 2, 'Search'),
        paragraph('Search by name.'),
        heading('sec_a1', 3, 'Sorting'),
        paragraph('Sort by price.'),
        heading('sec_b', 2, 'Cart'),
        paragraph('Change quantities.'),
      ],
    }
    expect(specSectionById({ content }, 'sec_a')).toEqual({
      title: 'Search',
      text: 'Search by name.\nSorting\nSort by price.',
    })
    expect(specSectionById({ content }, 'sec_gone')).toBeNull()
  })

  it('reads only what a person sees on a screen', () => {
    expect(
      visibleHtmlText(
        '<!DOCTYPE html><html><head><title>t</title><style>p{color:red}</style></head><body><!-- note --><h1>Cart &amp; delivery</h1><svg><text>icon</text></svg><p>Two&nbsp;items</p></body></html>',
      ),
    ).toBe('Cart & delivery Two items')
  })
})
