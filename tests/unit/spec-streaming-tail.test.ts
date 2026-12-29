import { describe, expect, it } from 'vitest'
import { provisionalSpecFromPartial } from '@/features/prd/domain/generation/provisional-document'

describe('streaming tail of a provisional Spec', () => {
  const overview = {
    heading: 'Overview',
    level: 2,
    featureRefs: [],
    blocks: [{ kind: 'paragraph', text: 'Users record expenses.' }],
  }

  it('streams the paragraph being written while its heading is already complete', () => {
    const provisional = provisionalSpecFromPartial({
      title: 'LedgerLeaf',
      sections: [
        overview,
        {
          heading: 'Budgets',
          level: 2,
          featureRefs: [],
          blocks: [{ kind: 'paragraph', text: 'Users set a mon' }],
        },
      ],
    })
    expect(provisional?.sections[1]?.blocks).toEqual([
      { kind: 'paragraph', text: 'Users set a mon' },
    ])
  })

  it('keeps complete blocks visible when the newest block is not renderable yet', () => {
    const provisional = provisionalSpecFromPartial({
      sections: [
        {
          heading: 'Budgets',
          level: 2,
          featureRefs: [],
          blocks: [{ kind: 'paragraph', text: 'Users set a monthly limit.' }, { kind: 'li' }],
        },
      ],
    })
    expect(provisional?.sections[0]?.blocks).toEqual([
      { kind: 'paragraph', text: 'Users set a monthly limit.' },
    ])
  })

  it('withholds a table row until the row after it has started', () => {
    const provisional = provisionalSpecFromPartial({
      sections: [
        {
          heading: 'Roles',
          level: 2,
          featureRefs: [],
          blocks: [
            { kind: 'table', headers: ['Role', 'Access'], rows: [['Owner', 'Full'], ['Gue']] },
          ],
        },
      ],
    })
    expect(provisional?.sections[0]?.blocks).toEqual([
      { kind: 'table', headers: ['Role', 'Access'], rows: [['Owner', 'Full']] },
    ])
  })

  it('never exposes a heading that is still being written', () => {
    // Property order mirrors the stream: `heading` is the field being written.
    const provisional = provisionalSpecFromPartial({
      sections: [
        overview,
        {
          level: 2,
          featureRefs: [],
          blocks: [{ kind: 'paragraph', text: 'Body.' }],
          heading: 'Bud',
        },
      ],
    })
    expect(provisional?.sections.map((section) => section.heading)).toEqual(['Overview'])
  })

  it('previews every section the final document contract allows', () => {
    const sections = Array.from({ length: 20 }, (_, index) => ({
      ...overview,
      heading: `Section ${index + 1}`,
    }))
    expect(provisionalSpecFromPartial({ sections })?.sections).toHaveLength(20)
  })

  it('hides an unclosed bold marker but keeps the received words', () => {
    const provisional = provisionalSpecFromPartial({
      sections: [
        {
          heading: 'Budgets',
          level: 2,
          featureRefs: [],
          blocks: [{ kind: 'paragraph', text: '**Limit** applies to **every mon' }],
        },
      ],
    })
    expect(provisional?.sections[0]?.blocks).toEqual([
      { kind: 'paragraph', text: '**Limit** applies to every mon' },
    ])
  })
})
