import { describe, expect, it } from 'vitest'
import { sectionPreviewText } from '@/features/ac/domain/requirement-preview'
import type { PrdJsonNode } from '@/schemas/prd'

const text = (value: string): PrdJsonNode => ({ type: 'text', text: value })
const paragraph = (value: string): PrdJsonNode => ({ type: 'paragraph', content: [text(value)] })
const row = (cell: 'tableHeader' | 'tableCell', ...values: string[]): PrdJsonNode => ({
  type: 'tableRow',
  content: values.map((value) => ({ type: cell, content: [paragraph(value)] })),
})

describe('linked requirement preview', () => {
  it('reads a requirement table as one line per requirement without its header', () => {
    const table: PrdJsonNode = {
      type: 'table',
      content: [
        row('tableHeader', 'Requirement ID', 'Requirement'),
        row('tableCell', 'CAT-1', 'Customers browse by category.'),
        row('tableCell', 'CAT-2', 'A product page shows variants.'),
      ],
    }

    expect(sectionPreviewText([table])).toBe(
      'CAT-1 — Customers browse by category.\nCAT-2 — A product page shows variants.',
    )
  })

  it('keeps paragraphs and list items on their own lines', () => {
    const list: PrdJsonNode = {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [paragraph('Hidden products are not listed.')] },
        { type: 'listItem', content: [paragraph('Sold out products stay visible.')] },
      ],
    }

    expect(sectionPreviewText([paragraph('Availability rules.'), list])).toBe(
      'Availability rules.\n• Hidden products are not listed.\n• Sold out products stay visible.',
    )
  })

  it('returns nothing for a section without text', () => {
    expect(sectionPreviewText([{ type: 'paragraph' }])).toBe('')
  })
})
