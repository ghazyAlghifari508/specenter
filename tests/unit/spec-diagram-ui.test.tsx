// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PrdEditor } from '@/features/prd/editor/prd-editor'
import { buildEditorDocumentFromModelDocument } from '@/features/prd/domain/generation/model-document'
import type { PrdJsonNode } from '@/schemas/prd'

const { render, parse, copy } = vi.hoisted(() => ({
  render: vi.fn(),
  parse: vi.fn(),
  copy: vi.fn(),
}))
vi.mock('mermaid', () => ({ default: { initialize: vi.fn(), parse, render } }))
vi.mock('@/lib/clipboard', () => ({ copyText: copy }))

const content = buildEditorDocumentFromModelDocument({
  title: 'Example',
  summary: 'Working journey',
  sections: [
    {
      heading: 'Overview',
      level: 2,
      featureRefs: [],
      blocks: [{ kind: 'paragraph', text: 'Read this section.' }],
    },
    {
      heading: 'Journey',
      level: 2,
      featureRefs: ['feature_1'],
      blocks: [
        {
          kind: 'table',
          representation: 'flow-nodes',
          headers: ['Step', 'Action or outcome'],
          rows: [
            ['Open', 'Load screen'],
            ['Save', 'Commit valid data'],
          ],
        },
        {
          kind: 'table',
          representation: 'flow-edges',
          headers: ['From', 'To', 'Condition'],
          rows: [['Open', 'Save', 'Valid form']],
        },
      ],
    },
  ],
}).content

describe('inline specification diagram lifecycle', () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  const onEditWithAi = vi.fn()
  const svg = '<svg viewBox="0 0 400 200"><text x="10" y="20">Open</text></svg>'

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    parse.mockResolvedValue({ diagramType: 'flowchart' })
    render.mockResolvedValue({ svg })
    copy.mockResolvedValue({ copied: true, method: 'clipboard-api' })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.resetAllMocks()
    vi.unstubAllGlobals()
  })

  async function show(streaming: boolean, revision: string, value: PrdJsonNode = content) {
    await act(async () =>
      root.render(
        <PrdEditor
          projectId="project"
          projectName="Example"
          documentId="spec"
          documentRevision={revision}
          initialContent={value}
          streaming={streaming}
          draft
          scrollToSectionRequest={null}
          onActiveSectionChange={vi.fn()}
          onEditWithAi={onEditWithAi}
        />,
      ),
    )
  }

  function button(name: string, scope: ParentNode = container) {
    const found = Array.from(scope.querySelectorAll('button')).find(
      (element) => (element.getAttribute('aria-label') ?? element.textContent?.trim()) === name,
    )
    if (!found) throw new Error(`Missing button ${name}`)
    return found
  }

  it('waits for a closed semantic section, then exposes source and inspection without changing the document', async () => {
    await show(true, 'draft')
    expect(container.textContent).toContain('Read this section.')
    expect(container.querySelector('.spec-diagram-widget')).toBeNull()
    expect(render).not.toHaveBeenCalled()

    await show(false, 'committed')
    await vi.waitFor(() =>
      expect(container.querySelector('.spec-diagram-widget svg')).not.toBeNull(),
    )
    expect(render).toHaveBeenCalledTimes(1)
    const widget = container.querySelector('.spec-diagram-widget')
    if (!widget) throw new Error('Missing diagram')
    await act(async () => button('Mermaid').click())
    expect(widget.querySelector('pre')?.textContent).toContain('Valid form')
    await act(async () => button('Copy source').click())
    expect(copy).toHaveBeenCalledWith(expect.stringContaining('Valid form'))
    await act(async () => button('Visual').click())
    const select = widget.querySelector('select')
    if (!select) throw new Error('Missing inspection selector')
    await act(async () => {
      select.value = 'Save'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(widget.textContent).toContain('Commit valid data')
    await act(async () => button('Edit with AI', widget).click())
    expect(onEditWithAi).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project',
        documentId: 'spec',
        baseRevision: 'committed',
        sectionTitle: 'Journey',
        selectedText: expect.stringContaining('Commit valid data'),
      }),
    )
    expect(render).toHaveBeenCalledTimes(1)
    expect(content.content?.some((block) => block.type === 'codeBlock')).toBe(false)
  })

  it('offers valid portable source when rendering fails, and retries only that diagram', async () => {
    render.mockRejectedValueOnce(new Error('layout failed'))
    await show(false, 'committed')
    await vi.waitFor(() =>
      expect(container.textContent).toContain('Diagram could not be rendered.'),
    )
    expect(container.textContent).toContain('Read this section.')
    expect(button('Mermaid')).toBeTruthy()
    await act(async () => button('Retry rendering').click())
    await vi.waitFor(() =>
      expect(container.querySelector('.spec-diagram-widget svg')).not.toBeNull(),
    )
    expect(render).toHaveBeenCalledTimes(2)
  })
  it('localizes a parser rejection and avoids retrying invalid syntax as layout work', async () => {
    parse.mockRejectedValueOnce(new Error('Unsupported grammar'))
    await show(false, 'committed')
    await vi.waitFor(() =>
      expect(container.textContent).toContain('did not pass Mermaid syntax validation'),
    )
    expect(container.textContent).toContain('Read this section.')
    expect(container.textContent).not.toContain('Retry rendering')
    expect(container.textContent).not.toContain('Copy source')
    expect(render).not.toHaveBeenCalled()
  })
})
