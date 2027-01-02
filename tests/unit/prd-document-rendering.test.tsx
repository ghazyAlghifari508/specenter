// @vitest-environment jsdom
import { act } from 'react'
import type { Editor } from '@tiptap/react'
import { createRoot, type Root } from 'react-dom/client'
import { MarkdownManager } from '@tiptap/markdown'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PrdEditor } from '@/features/prd/editor/prd-editor'
import {
  buildPrdEditorExtensions,
  serializePrdJsonToMarkdown,
} from '@/features/prd/editor/editor-extensions'
import { isMermaidSourceIncomplete } from '@/features/prd/editor/mermaid-code-block'
import { PrdJsonNodeSchema, type PrdJsonNode } from '@/schemas/prd'
import { normalizeBlockIdentities } from '@/features/prd/domain/document-identity'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const FLOWCHART = [
  'flowchart TD',
  '    A["Open transaction form"] --> B["Enter transaction details"]',
  '    B --> C{"Valid input?"}',
  '    C -->|Yes| D["Save transaction"]',
  '    C -->|No| E["Display validation errors"]',
  '    E --> B',
  '    D --> F["Update financial summary"]',
].join('\n')

const SEQUENCE = [
  'sequenceDiagram',
  '    actor User',
  '    participant Client',
  '    participant API',
  '',
  '    User->>Client: Submit transaction',
  '    Client->>API: Send transaction data',
  '    API->>API: Validate input',
  '    API-->>Client: Return result',
  '    Client-->>User: Display updated transaction',
].join('\n')

const ERD = [
  'erDiagram',
  '    USERS ||--o{ TRANSACTIONS : owns',
  '    USERS ||--o{ CATEGORIES : defines',
  '    CATEGORIES ||--o{ TRANSACTIONS : classifies',
  '',
  '    USERS {',
  '        string id PK',
  '        string email',
  '    }',
  '',
  '    TRANSACTIONS {',
  '        string id PK',
  '        decimal amount',
  '        date transaction_date',
  '    }',
].join('\n')

const FOLDER_TREE = [
  'src/',
  '├── app/',
  '├── components/',
  '│   └── ui/',
  '├── lib/',
  '└── types/',
].join('\n')

function doc(...blocks: PrdJsonNode[]): PrdJsonNode {
  return { type: 'doc', content: blocks }
}

function mermaidBlock(source: string, blockId: string): PrdJsonNode {
  return {
    type: 'codeBlock',
    attrs: { language: 'mermaid', blockId },
    content: [{ type: 'text', text: source }],
  }
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

async function renderEditor(content: PrdJsonNode, until?: () => void, streaming = false) {
  await act(async () => {
    root.render(
      <PrdEditor
        projectId="proj_render"
        projectName="Render Fixture"
        documentId="doc_render"
        documentRevision="rev_render"
        initialContent={content}
        streaming={streaming}
        scrollToSectionRequest={null}
        onActiveSectionChange={vi.fn()}
      />,
    )
  })

  if (until) {
    // Deterministic wait for the asynchronous editor/node-view state the test
    // is about to assert. No fixed sleep and no weakened assertion.
    await vi.waitFor(until, { timeout: 5000, interval: 25 })
    return
  }

  for (let round = 0; round < 8; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
    })
  }
}

function visibleText(element: Element): string {
  let text = ''
  for (const node of element.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent ?? ''
      continue
    }
    if (!(node instanceof Element)) continue
    if (node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true') continue
    text += visibleText(node)
  }
  return text
}

describe('PRD document rendering', () => {
  it('preserves the editing selection when a canonical save omits unset semantic attributes', async () => {
    const content = doc(
      {
        type: 'heading',
        attrs: { level: 2, blockId: 'sec_scope' },
        content: [{ type: 'text', text: 'Scope' }],
      },
      {
        type: 'paragraph',
        attrs: { blockId: 'p_scope' },
        content: [{ type: 'text', text: 'Confirmed behavior.' }],
      },
    )
    const holder: { editor: Editor | null } = { editor: null }
    const onEditorReady = (instance: Editor | null) => {
      holder.editor = instance
    }
    const onActiveSectionChange = vi.fn()
    const render = async (revision: string, initialContent: PrdJsonNode) => {
      await act(async () => {
        root.render(
          <PrdEditor
            projectId="proj_render"
            projectName="Render Fixture"
            documentId="doc_render"
            documentRevision={revision}
            initialContent={initialContent}
            scrollToSectionRequest={null}
            editable
            onEditorReady={onEditorReady}
            onActiveSectionChange={onActiveSectionChange}
          />,
        )
      })
    }
    await render('rev_1', content)
    await vi.waitFor(() => expect(holder.editor).not.toBeNull())
    const editor = holder.editor
    if (!editor) throw new Error('Expected an editor')
    await act(async () => {
      editor.commands.setTextSelection(10)
    })
    const selection = editor.state.selection.from
    const paragraph = container.querySelector('.ProseMirror p')
    const canonical = normalizeBlockIdentities(PrdJsonNodeSchema.parse(editor.getJSON()))
    expect(canonical.content?.[0]?.attrs?.specCategories).toBeUndefined()
    await render('rev_2', canonical)
    expect(editor.state.selection.from).toBe(selection)
    expect(container.querySelector('.ProseMirror p')).toBe(paragraph)
  })

  it('keeps the editor read-only by default and enables editing only when requested', async () => {
    const content = doc({
      type: 'paragraph',
      attrs: { blockId: 'p_readonly' },
      content: [{ type: 'text', text: 'Read-only preview.' }],
    })
    const onActiveSectionChange = vi.fn()
    await act(async () => {
      root.render(
        <PrdEditor
          projectId="proj_render"
          projectName="Render Fixture"
          documentId="doc_render"
          documentRevision="rev_render"
          initialContent={content}
          scrollToSectionRequest={null}
          onActiveSectionChange={onActiveSectionChange}
        />,
      )
    })
    await vi.waitFor(() => {
      expect(container.querySelector('.ProseMirror')?.getAttribute('contenteditable')).toBe('false')
    })

    const holder: { editor: Editor | null } = { editor: null }
    const onContentChange = vi.fn()
    await act(async () => {
      root.render(
        <PrdEditor
          projectId="proj_render"
          projectName="Render Fixture"
          documentId="doc_render"
          documentRevision="rev_render"
          initialContent={content}
          scrollToSectionRequest={null}
          editable
          onContentChange={onContentChange}
          onEditorReady={(instance) => {
            holder.editor = instance
          }}
          onActiveSectionChange={onActiveSectionChange}
        />,
      )
    })
    await vi.waitFor(() => {
      expect(container.querySelector('.ProseMirror')?.getAttribute('contenteditable')).toBe('true')
    })
    if (!holder.editor) throw new Error('Expected an editor instance')
    await act(async () => {
      holder.editor?.view.dispatch(holder.editor.state.tr.insertText(' Edit', 1))
    })
    expect(onContentChange).toHaveBeenCalled()
    expect(JSON.stringify(onContentChange.mock.calls.at(-1)?.[0])).toContain('Edit')
  })

  it('renders a Mermaid diagram block once and never as visible raw source', async () => {
    await renderEditor(
      doc(
        {
          type: 'paragraph',
          attrs: { blockId: 'p_intro' },
          content: [{ type: 'text', text: 'The following flow describes transaction recording.' }],
        },
        mermaidBlock(FLOWCHART, 'cb_flow'),
      ),
      () => {
        expect(container.querySelectorAll('.prd-mermaid-block')).toHaveLength(1)
      },
    )

    const wrappers = container.querySelectorAll('.prd-mermaid-block')
    expect(wrappers).toHaveLength(1)
    const wrapper = wrappers[0]!
    expect(wrapper.querySelectorAll('[data-node-view-content-react]')).toHaveLength(1)
    expect(wrapper.textContent).toMatch(/Rendering diagram…|Diagram could not be rendered/)
    expect(visibleText(wrapper)).not.toContain('flowchart TD')
    expect(visibleText(container)).toContain('The following flow describes transaction recording.')
  })

  it('renders multiple diagrams independently without duplicated source', async () => {
    await renderEditor(
      doc(
        mermaidBlock(FLOWCHART, 'cb_1'),
        {
          type: 'paragraph',
          attrs: { blockId: 'p_mid' },
          content: [{ type: 'text', text: 'Between.' }],
        },
        mermaidBlock(SEQUENCE, 'cb_2'),
        mermaidBlock(ERD, 'cb_3'),
      ),
      () => {
        expect(container.querySelectorAll('.prd-mermaid-block')).toHaveLength(3)
      },
    )

    const wrappers = container.querySelectorAll('.prd-mermaid-block')
    expect(wrappers).toHaveLength(3)
    for (const wrapper of wrappers) {
      expect(visibleText(wrapper)).not.toMatch(/flowchart TD|sequenceDiagram|erDiagram/)
    }
    // Three async Mermaid renders are CPU-bound; the default 10 s is too tight
    // under full-suite parallelism. The wait above is condition-based.
  }, 30_000)

  it('renders a folder tree exactly once with preserved whitespace', async () => {
    await renderEditor(
      doc({
        type: 'codeBlock',
        attrs: { language: 'text', blockId: 'cb_tree' },
        content: [{ type: 'text', text: FOLDER_TREE }],
      }),
      () => {
        expect(container.querySelector('pre.prd-code-block code')?.textContent).toBe(FOLDER_TREE)
      },
    )

    const code = container.querySelector('pre.prd-code-block code')
    expect(code?.textContent).toBe(FOLDER_TREE)
    expect((container.textContent ?? '').match(/└── types\//g)).toHaveLength(1)
  })

  it('localizes an invalid diagram and reveals its source on demand', async () => {
    const invalid = 'flowchart TD\n  A --> B\n  classDef'
    await renderEditor(doc(mermaidBlock(invalid, 'cb_bad')), () => {
      expect(container.querySelector('.prd-mermaid-block')?.textContent).toContain(
        'Diagram could not be rendered.',
      )
    })

    const wrapper = container.querySelector('.prd-mermaid-block')!
    expect(wrapper.textContent).toContain('Diagram could not be rendered.')
    expect(visibleText(wrapper)).not.toContain('classDef')

    const toggle = wrapper.querySelector('button')!
    await act(async () => toggle.click())
    expect(wrapper.querySelector('pre')?.textContent).toBe(invalid)
  })

  it('defers rendering while streamed Mermaid source is incomplete', async () => {
    await renderEditor(
      doc(mermaidBlock('flowchart T', 'cb_stream')),
      () => {
        expect(container.querySelector('.prd-mermaid-block')?.textContent).toContain(
          'Rendering diagram…',
        )
      },
      true,
    )

    const wrapper = container.querySelector('.prd-mermaid-block')!
    expect(wrapper.textContent).toContain('Rendering diagram…')
    expect(wrapper.textContent).not.toContain('Diagram could not be rendered.')
  })

  it('classifies complete diagram fixtures and partial streams correctly', () => {
    expect(isMermaidSourceIncomplete('')).toBe(true)
    expect(isMermaidSourceIncomplete('flowch')).toBe(true)
    expect(isMermaidSourceIncomplete('flowchart TD\n  A["Open transaction form"]')).toBe(false)
    expect(isMermaidSourceIncomplete(FLOWCHART)).toBe(false)
    expect(isMermaidSourceIncomplete(SEQUENCE)).toBe(false)
    expect(isMermaidSourceIncomplete(ERD)).toBe(false)
    expect(isMermaidSourceIncomplete('erDiagram\n  USERS {')).toBe(true)
    expect(isMermaidSourceIncomplete('%%{init: {"theme": "neutral"}}%%\ngraph TD\n  A --> B')).toBe(
      false,
    )
  })

  it('parses formatted Markdown into structured blocks and round-trips diagram source', async () => {
    const markdown = [
      '### 3.1 Functional Requirements',
      '',
      '**Transaction Management**',
      '',
      '- Record income',
      '- Record expenses',
      '  - Set a category',
      '',
      '1. Open the form',
      '2. Save the record',
      '',
      'Use `amount` and `transaction_date`.',
      '',
      '| Field | Data type | Constraint |',
      '| --- | --- | --- |',
      '| id | UUID | Primary key |',
      '| amount | Decimal | Required |',
      '',
      '```mermaid',
      FLOWCHART,
      '```',
      '',
      '```text',
      FOLDER_TREE,
      '```',
    ].join('\n')

    const manager = new MarkdownManager({ extensions: buildPrdEditorExtensions() })
    const parsed = manager.parse(markdown)
    const blocks = parsed.content ?? []
    const types = blocks.map((block) => block.type)

    expect(types).toContain('heading')
    expect(types).toContain('bulletList')
    expect(types).toContain('orderedList')
    expect(types).toContain('table')
    const codeBlocks = blocks.filter((block) => block.type === 'codeBlock')
    expect(codeBlocks).toHaveLength(2)
    expect(codeBlocks.map((block) => block.attrs?.language)).toEqual(['mermaid', 'text'])
    expect(codeBlocks[0]?.content?.map((node) => node.text ?? '').join('')).toBe(FLOWCHART)
    expect(codeBlocks[1]?.content?.map((node) => node.text ?? '').join('')).toBe(FOLDER_TREE)

    // MarkdownManager.parse returns its own JSONContent shape; PrdJsonNode mirrors it.
    const parsedDoc = parsed as PrdJsonNode
    const serialized = await serializePrdJsonToMarkdown(parsedDoc)
    expect(serialized.match(/```mermaid/g)).toHaveLength(1)
    expect(serialized).toContain(FOLDER_TREE)
    expect(serialized).toMatch(/\|\s*amount\s*\|\s*Decimal\s*\|\s*Required\s*\|/)
  })
})
