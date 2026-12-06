import CodeBlock from '@tiptap/extension-code-block'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { useDeferredValue, useEffect, useId, useState } from 'react'
import { sanitizeMermaidSvg } from './mermaid-svg-sanitizer'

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
  const deferredSource = useDeferredValue(source)
  const renderKey = `${diagramId}:${theme}:${deferredSource}`
  const [showSource, setShowSource] = useState(false)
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
        const result = await mermaid.render(diagramId, deferredSource)
        const sanitizedSvg = await sanitizeMermaidSvg(result.svg)
        if (!cancelled) setRendered({ key: renderKey, svg: sanitizedSvg, error: false })
      } catch {
        if (!cancelled) setRendered({ key: renderKey, svg: null, error: true })
      }
    }

    void renderDiagram()
    return () => {
      cancelled = true
    }
  }, [deferredSource, diagramId, renderKey, theme])

  const activeRender = rendered?.key === renderKey ? rendered : null

  return (
    <div className="overflow-x-auto rounded-[8px] border border-border bg-surface px-4 py-3">
      {activeRender?.svg ? (
        <div
          className="mx-auto min-w-fit [&_svg]:h-auto [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: activeRender.svg }}
        />
      ) : activeRender?.error ? (
        <div role="status" className="space-y-2 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] font-medium text-foreground-secondary">
              This diagram could not be rendered. The Markdown source is preserved.
            </p>
            <button
              type="button"
              aria-expanded={showSource}
              onClick={() => setShowSource((visible) => !visible)}
              className="text-[12px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
            >
              {showSource ? 'Hide source' : 'View source'}
            </button>
          </div>
          {showSource ? (
            <pre className="overflow-x-auto whitespace-pre rounded-[6px] bg-surface-subtle p-3 font-mono text-[12px] leading-relaxed text-foreground-secondary">
              <code>{source}</code>
            </pre>
          ) : null}
        </div>
      ) : (
        <p
          role="status"
          className="min-h-16 min-w-[160px] py-5 text-center text-[12px] text-foreground-muted"
        >
          Rendering diagram…
        </p>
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
      className="prd-code-block overflow-x-auto whitespace-pre rounded-[8px] border border-border bg-surface-subtle px-4 py-3 font-mono text-[13px]"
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
