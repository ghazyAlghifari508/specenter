import { getSchema } from '@tiptap/core'
import { describe, expect, it } from 'vitest'
import {
  computeRequirementDigests,
  diffRequirementDigests,
  extractTocHeadings,
  normalizeBlockIdentities,
} from '@/features/prd/domain/document-identity'
import {
  validatePrdDocument,
  validateSectionMappings,
} from '@/features/prd/domain/document-validation'
import {
  buildEditorDocumentFromModelDocument,
  SpecModelDocumentSchema,
} from '@/features/prd/domain/generation/model-document'
import {
  validateAcBlockBounds,
  AcModelOutputSchema,
} from '@/features/ac/domain/generation/model-criteria'
import { buildPrdEditorExtensions } from '@/features/prd/editor/editor-extensions'
import { PrdJsonNodeSchema, type PrdJsonNode } from '@/schemas/prd'

function text(value: string, marks?: PrdJsonNode['marks']): PrdJsonNode {
  return {
    type: 'text',
    text: value,
    ...(marks ? { marks } : {}),
  }
}

function validDocument(): PrdJsonNode {
  return {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 1, blockId: 'sec_title' },
        content: [text('Expense Tracker Spec')],
      },
      {
        type: 'heading',
        attrs: { level: 2, blockId: 'sec_overview' },
        content: [text('Product overview')],
      },
      {
        type: 'paragraph',
        attrs: { blockId: 'blk_para_1' },
        content: [
          text('Track expenses and '),
          text('budgets', [{ type: 'bold' }]),
          text(' in one place. See '),
          text('the docs', [{ type: 'link', attrs: { href: 'https://example.com/docs' } }]),
          text('.'),
        ],
      },
      {
        type: 'bulletList',
        attrs: { blockId: 'blk_list_1' },
        content: [
          {
            type: 'listItem',
            content: [
              { type: 'paragraph', content: [text('Record income and expenses')] },
              {
                type: 'bulletList',
                content: [
                  { type: 'listItem', content: [{ type: 'paragraph', content: [text('Nested')] }] },
                ],
              },
            ],
          },
        ],
      },
      {
        type: 'table',
        attrs: { blockId: 'blk_table_1' },
        content: [
          {
            type: 'tableRow',
            content: [
              {
                type: 'tableHeader',
                attrs: { colspan: 1, rowspan: 1, colwidth: [120] },
                content: [{ type: 'paragraph', content: [text('Field')] }],
              },
              {
                type: 'tableHeader',
                content: [{ type: 'paragraph', content: [text('Rule')] }],
              },
            ],
          },
          {
            type: 'tableRow',
            content: [
              { type: 'tableCell', content: [{ type: 'paragraph', content: [text('amount')] }] },
              { type: 'tableCell', content: [{ type: 'paragraph', content: [text('> 0')] }] },
            ],
          },
        ],
      },
      {
        type: 'codeBlock',
        attrs: { blockId: 'blk_code_1', language: 'ts' },
        content: [text('const total = 1')],
      },
      { type: 'horizontalRule', attrs: { blockId: 'blk_rule_1' } },
    ],
  }
}

describe('P08 Spec editor document validation', () => {
  it('accepts what the editor itself writes for tables, lists and links', () => {
    const paragraph = (value: string): PrdJsonNode => ({
      type: 'paragraph',
      content: [text(value)],
    })
    const base = validDocument()
    const source: PrdJsonNode = {
      ...base,
      content: [
        ...(base.content ?? []),
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [{ type: 'tableHeader', content: [paragraph('Role')] }] },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', attrs: { align: 'right' }, content: [paragraph('Admin')] },
              ],
            },
          ],
        },
        { type: 'orderedList', content: [{ type: 'listItem', content: [paragraph('First')] }] },
      ],
    }
    // Loading a document into the editor fills in every default attribute.
    const written = normalizeBlockIdentities(
      PrdJsonNodeSchema.parse(getSchema(buildPrdEditorExtensions()).nodeFromJSON(source).toJSON()),
    )
    expect(validatePrdDocument(written)).toEqual({ ok: true, value: written })

    const cell = (attrs: PrdJsonNode['attrs']): PrdJsonNode => ({
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [{ type: 'tableCell', attrs, content: [paragraph('A')] }],
            },
          ],
        },
      ],
    })
    expect(validatePrdDocument(cell({ align: 'left' })).ok).toBe(true)
    expect(validatePrdDocument(cell({ align: 'left;color:red' })).ok).toBe(false)
    expect(validatePrdDocument(cell({ colwidth: 'wide' })).ok).toBe(false)
  })

  it('accepts the rich-text structures supported by the installed editor', () => {
    const result = validatePrdDocument(validDocument())
    expect(result.ok).toBe(true)
  })

  it('rejects unsupported node and mark types', () => {
    const withIframe = validDocument()
    withIframe.content = [...(withIframe.content ?? []), { type: 'iframe', attrs: { src: 'x' } }]
    expect(validatePrdDocument(withIframe)).toMatchObject({ ok: false })

    const withScriptMark = validDocument()
    withScriptMark.content![1]!.content![0]!.marks = [{ type: 'script' }]
    expect(validatePrdDocument(withScriptMark)).toMatchObject({ ok: false })
  })

  it('rejects unsafe link protocols', () => {
    const document = validDocument()
    document.content![2]!.content![3]!.marks = [
      { type: 'link', attrs: { href: 'javascript:alert(1)' } },
    ]
    const result = validatePrdDocument(document)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join(' ')).toMatch(/unsafe/i)
  })

  it('rejects unsupported attributes and invalid table structure', () => {
    const badAttr = validDocument()
    badAttr.content![0]!.attrs = { level: 1, blockId: 'sec_title', onclick: 'alert(1)' }
    expect(validatePrdDocument(badAttr)).toMatchObject({ ok: false })

    const badTable = validDocument()
    const table = badTable.content!.find((node) => node.type === 'table')!
    table.content![0]!.content![0] = {
      type: 'tableHeader',
      content: [{ type: 'text', text: 'not a block' }],
    }
    expect(validatePrdDocument(badTable)).toMatchObject({ ok: false })
  })

  it('rejects duplicate block identities', () => {
    const document = validDocument()
    document.content![1]!.attrs = { level: 2, blockId: 'sec_title' }
    expect(validatePrdDocument(document)).toMatchObject({ ok: false })
  })

  it('rejects unbounded recursion', () => {
    let node: PrdJsonNode = { type: 'paragraph', content: [text('deep')] }
    for (let depth = 0; depth < 60; depth += 1) {
      node = { type: 'blockquote', content: [node] }
    }
    const document: PrdJsonNode = { type: 'doc', content: [node] }
    expect(validatePrdDocument(document)).toMatchObject({ ok: false })
  })

  it('validates section mappings against actual headings and canonical feature ids', () => {
    const document = validDocument()
    const heading = extractTocHeadings(document)[1]!
    expect(
      validateSectionMappings(
        document,
        [
          {
            sectionId: heading.sectionId,
            headingText: heading.text,
            level: heading.level,
            sourceFeatureIds: ['feat_real'],
          },
        ],
        new Set(['feat_real']),
      ).ok,
    ).toBe(true)
    expect(
      validateSectionMappings(
        document,
        [
          {
            sectionId: heading.sectionId,
            headingText: heading.text,
            level: heading.level,
            sourceFeatureIds: ['feat_invented'],
          },
        ],
        new Set(['feat_real']),
      ),
    ).toMatchObject({ ok: false })
    expect(
      validateSectionMappings(
        document,
        [
          {
            sectionId: 'sec_missing',
            headingText: 'Missing',
            level: 2,
            sourceFeatureIds: [],
          },
        ],
        new Set(['feat_real']),
      ),
    ).toMatchObject({ ok: false })
  })
})

describe('P08 Spec model document mapping', () => {
  const model = {
    title: 'Garden Plot Manager',
    summary: 'Plan plots, plantings and harvests.',
    sections: [
      {
        heading: 'Product overview',
        level: 1,
        featureRefs: [],
        blocks: [{ kind: 'paragraph' as const, text: 'Garden planning for **small** teams.' }],
      },
      {
        heading: 'Planting',
        level: 3,
        featureRefs: ['feat_plant'],
        blocks: [
          { kind: 'list' as const, ordered: true, items: ['Choose a plot', 'Record a planting'] },
          {
            kind: 'table' as const,
            headers: ['Field', 'Rule'],
            rows: [
              ['date', 'required'],
              ['quantity', 'positive'],
            ],
          },
        ],
      },
      {
        heading: 'Harvesting',
        level: 4,
        featureRefs: [],
        blocks: [{ kind: 'code' as const, language: 'ts', code: 'const yield = 1' }],
      },
    ],
  }

  it('deterministically converts the bounded model document into editor JSON', () => {
    const parsed = SpecModelDocumentSchema.parse(model)
    const built = buildEditorDocumentFromModelDocument(parsed)
    expect(validatePrdDocument(built.content).ok).toBe(true)
    const headings = extractTocHeadings(built.content)
    expect(headings[0]?.text).toBe('Garden Plot Manager')
    expect(headings.map((heading) => heading.text)).toEqual([
      'Garden Plot Manager',
      'Product overview',
      'Planting',
      'Harvesting',
    ])
    // Levels are clamped into the TOC range and never jump more than one.
    expect(headings.map((heading) => heading.level)).toEqual([1, 2, 3, 4])
    expect(built.sectionMappings.map((mapping) => mapping.sourceFeatureIds)).toEqual([
      [],
      ['feat_plant'],
      [],
    ])
    expect(new Set(headings.map((heading) => heading.sectionId)).size).toBe(headings.length)
    expect(
      built.content.content?.some(
        (node) =>
          node.type === 'paragraph' &&
          node.content?.some((child) => child.marks?.some((mark) => mark.type === 'bold')),
      ),
    ).toBe(true)
  })

  it('keeps a complete document when the model writes a long summary', () => {
    // The summary is only narration beside the document, so a wordy one must
    // not discard every section that was written.
    expect(SpecModelDocumentSchema.safeParse({ ...model, summary: 'x'.repeat(900) }).success).toBe(
      true,
    )
    expect(
      SpecModelDocumentSchema.safeParse({ ...model, summary: 'x'.repeat(2_001) }).success,
    ).toBe(false)
  })

  it('enforces bounded model output', () => {
    expect(
      SpecModelDocumentSchema.safeParse({ ...model, sections: model.sections.slice(0, 1) }).success,
    ).toBe(false)
    expect(
      SpecModelDocumentSchema.safeParse({
        ...model,
        sections: [
          { ...model.sections[0]!, blocks: [{ kind: 'paragraph', text: 'x'.repeat(4_001) }] },
          model.sections[1]!,
        ],
      }).success,
    ).toBe(false)
  })
})

describe('P08 AC model output bounds', () => {
  it('rejects list nesting and oversized tables beyond supported bounds', () => {
    let item = { text: 'leaf', children: [] as unknown[] }
    for (let depth = 0; depth < 6; depth += 1) {
      item = { text: `level ${depth}`, children: [item] }
    }
    expect(
      validateAcBlockBounds([{ kind: 'list', ordered: false, items: [item as never] }]).length,
    ).toBeGreaterThan(0)
    expect(
      validateAcBlockBounds([
        {
          kind: 'table',
          caption: null,
          headers: ['A', 'B'],
          rows: [['1', '2', '3']],
        },
      ]).length,
    ).toBeGreaterThan(0)
  })

  it('validates the bounded model criterion contract', () => {
    expect(
      AcModelOutputSchema.safeParse({
        criteria: [
          {
            title: 'Record expense',
            criterionKind: 'scenario',
            givenText: 'The workspace is open.',
            whenText: 'The user submits an expense.',
            thenText: 'The expense is saved.',
          },
        ],
      }).success,
    ).toBe(true)
    expect(
      AcModelOutputSchema.safeParse({
        criteria: [{ title: 'x', criterionKind: 'invalid-kind' }],
      }).success,
    ).toBe(false)
    expect(AcModelOutputSchema.safeParse({ criteria: [] }).success).toBe(false)
  })
})

describe('P08 requirement digests', () => {
  it('tracks changed and removed requirement ids without storing the document', () => {
    const before = validDocument()
    const digestsBefore = computeRequirementDigests(before)
    const after: PrdJsonNode = {
      ...before,
      content: before.content!.map((node, index) =>
        index === 2
          ? { ...node, content: [text('A materially different requirement.')] }
          : index === 3
            ? { ...node, type: 'paragraph', content: [text('Moved content')] }
            : node,
      ),
    }
    const digestsAfter = computeRequirementDigests(after)
    const changed = diffRequirementDigests(digestsBefore, digestsAfter)
    expect(changed).toContain('sec_overview')
    expect(diffRequirementDigests(digestsBefore, digestsBefore)).toEqual([])
  })
})
