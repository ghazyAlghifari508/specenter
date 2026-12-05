import CodeBlock from '@tiptap/extension-code-block'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { useEffect, useId, useState } from 'react'

type DiagramTheme = 'default' | 'dark'

function useDiagramTheme(): DiagramTheme {
  const [theme, setTheme] = useState<DiagramTheme>('default')

  useEffect(() => {
    const root = document.documentElement
    const update = () => setTheme(root.classList.contains('dark') ? 'dark' : 'default')
    update()
    const observer = new MutationObserver(update)
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  return theme
}

function MermaidDiagram({ source }: { source: string }) {
  const theme = useDiagramTheme()
  const reactId = useId()
  const diagramId = `prd-mermaid-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const renderKey = `${diagramId}:${theme}:${source}`
  const [rendered, setRendered] = useState<{
    key: string
    svg: string | null
    error: boolean
  } | null>(null)

  useEffect(() => {
    let cancelled = false

    async function renderDiagram() {
      try {
        const { default: mermaid } = await import('mermaid')
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          suppressErrorRendering: true,
          htmlLabels: false,
          theme,
          flowchart: { htmlLabels: false },
        })
        const result = await mermaid.render(diagramId, source)
        if (!cancelled) setRendered({ key: renderKey, svg: result.svg, error: false })
      } catch {
        if (!cancelled) setRendered({ key: renderKey, svg: null, error: true })
      }
    }

    void renderDiagram()
    return () => {
      cancelled = true
    }
  }, [diagramId, renderKey, source, theme])

  const activeRender = rendered?.key === renderKey ? rendered : null

  return (
    <div className="overflow-x-auto rounded-[8px] border border-border bg-surface px-4 py-3">
      {activeRender?.svg ? (
        // Mermaid is configured with securityLevel "strict" before rendering generated source.
        <div
          className="mx-auto min-w-fit [&_svg]:h-auto [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: activeRender.svg }}
        />
      ) : activeRender?.error ? (
        <div role="status" className="space-y-2 text-left">
          <p className="text-[12px] font-medium text-foreground-secondary">
            This diagram could not be rendered. Its source is preserved below.
          </p>
          <pre className="overflow-x-auto rounded-[6px] bg-surface-subtle p-3 text-[12px] leading-relaxed text-foreground-secondary">
            <code>{source}</code>
          </pre>
        </div>
      ) : (
        <div
          aria-label="Rendering diagram"
          className="h-16 min-w-[160px] animate-pulse rounded bg-surface-subtle"
        />
      )}
    </div>
  )
}

function ReadOnlyCodeBlock({ node }: NodeViewProps) {
  const language = String(node.attrs.language ?? '')
  const source = node.textContent

  if (language.toLowerCase() === 'mermaid') {
    return (
      <NodeViewWrapper className="prd-mermaid-block" contentEditable={false}>
        <MermaidDiagram source={source} />
      </NodeViewWrapper>
    )
  }

  return (
    <NodeViewWrapper
      as="pre"
      className="prd-code-block overflow-x-auto rounded-[8px] border border-border bg-surface-subtle px-4 py-3 text-[13px]"
      contentEditable={false}
    >
      <code>{source}</code>
    </NodeViewWrapper>
  )
}

export const PrdCodeBlock = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(ReadOnlyCodeBlock)
  },
})
