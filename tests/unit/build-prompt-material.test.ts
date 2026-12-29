import { describe, expect, it } from 'vitest'
import type { PrdJsonNode } from '@/schemas/prd'
import {
  MAX_PROMPT_SPEC_CHARS,
  specSections,
  takeForPrompt,
  type PromptOmissions,
} from '@/server/ai/prompt-material'

function heading(blockId: string, level: number, text: string): PrdJsonNode {
  return { type: 'heading', attrs: { blockId, level }, content: [{ type: 'text', text }] }
}

function paragraph(text: string): PrdJsonNode {
  return { type: 'paragraph', content: [{ type: 'text', text }] }
}

function mapping(sectionId: string, level: number, sourceFeatureIds: string[]) {
  return { sectionId, headingText: sectionId, level, sourceFeatureIds }
}

describe('Spec material of one feature', () => {
  it('finds the section of a late feature behind any amount of earlier text', () => {
    const sections = specSections({
      content: {
        type: 'doc',
        content: [
          paragraph('Introduction.'),
          heading('sec_first', 2, 'First feature'),
          paragraph('x'.repeat(MAX_PROMPT_SPEC_CHARS * 2)),
          heading('sec_last', 2, 'Last feature'),
          paragraph('Exports a monthly report.'),
          heading('sec_rules', 3, 'Rules'),
          paragraph('Only complete months.'),
          heading('sec_security', 2, 'Security'),
          paragraph('Every account sees its own data.'),
        ],
      },
      sectionMappings: [
        mapping('sec_first', 2, ['feat_first']),
        mapping('sec_last', 2, ['feat_last']),
        mapping('sec_rules', 3, []),
        mapping('sec_security', 2, []),
      ],
    })
    const textOf = (nodeId: string | null) =>
      sections
        .filter(({ nodeIds }) => (nodeId ? nodeIds.includes(nodeId) : nodeIds.length === 0))
        .map((section) => section.text)
        .join('\n')

    expect(textOf('feat_last')).toBe(
      'Last feature\nExports a monthly report.\nRules\nOnly complete months.',
    )
    expect(textOf(null)).toBe('Introduction.\nSecurity\nEvery account sees its own data.')
  })

  it('reports how much did not fit and nothing when everything did', () => {
    const omitted: PromptOmissions = {}
    expect(takeForPrompt(omitted, 'criteria', ['a', 'b'], 2)).toEqual(['a', 'b'])
    expect(omitted).toEqual({})
    expect(takeForPrompt(omitted, 'criteria', ['a', 'b', 'c'], 2)).toEqual(['a', 'b'])
    expect(takeForPrompt(omitted, 'specChars', 'abcdef', 4)).toBe('abcd')
    expect(takeForPrompt(omitted, 'specChars', 'abcde', 4)).toBe('abcd')
    expect(omitted).toEqual({ criteria: 1, specChars: 3 })
  })
})
