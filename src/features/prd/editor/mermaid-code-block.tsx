import CodeBlock from '@tiptap/extension-code-block'
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react'
import { useDeferredValue, useEffect, useId, useRef, useState } from 'react'
import { sanitizeMermaidSvg } from './mermaid-svg-sanitizer'

type DiagramTheme = 'default' | 'dark'

const MERMAID_DIAGRAM_START =
  /^(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|journey|gantt|pie|mindmap|timeline|gitGraph|quadrantChart|requirementDiagram|C4Context|C4Container|C4Component|C4Dynamic|C4Deployment|sankey-beta|xychart-beta|block-beta|packet-beta|architecture-beta|kanban|radar-beta|treemap-beta)\b/

/**
 * True while streamed Mermaid source is still growing (no diagram keyword yet, or a
 * dangling token that cannot be valid syntax). Rendering is deferred instead of
 * re-parsing incomplete source on every streamed character.
 */
export function isMermaidSourceIncomplete(source: string): boolean {
  const trimmed = source.trim()
  if (!trimmed) return true
  const lines = trimmed.split('\n')
  const firstContentLine =
    lines.find((line) => line.trim() && !line.trim().startsWith('%%'))?.trim() ?? ''
  if (!MERMAID_DIAGRAM_START.test(firstContentLine)) return true
  const isFlowchart = /^(?:flowchart|graph)\b/i.test(firstContentLine)
  if (
    isFlowchart &&
    lines.length < 2 &&
    !/^(?:flowchart|graph)\s+(?:TB|TD|BT|RL|LR)\b/i.test(firstContentLine)
  ) {
    return true
  }
  const lastLine = lines[lines.length - 1]!.trimEnd()
  if (/[[({]$/.test(lastLine)) return true
  if (/["']$/.test(lastLine)) return true
  if (/(?:--?|==|-\.-|\.\.|\.\.>|<|:)$/.test(lastLine)) return true
  return false
}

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

/**
 * Read-only Mermaid renderer shared by the PRD code block node view and the
 * rich Acceptance Criteria document (R38.15).
 */
export function MermaidDiagram({ source }: { source: string }) {
  const theme = useDiagramTheme()
  const reactId = useId()
  const renderSequenceRef = useRef(0)
  const diagramId = `prd-mermaid-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const deferredSource = useDeferredValue(source)
  const trimmedSource = deferredSource.trim()
  const incomplete = isMermaidSourceIncomplete(trimmedSource)
  const renderKey = `${theme}:${trimmedSource}`
  const [showSource, setShowSource] = useState(false)
  const [rendered, setRendered] = useState<{
    key: string
    svg: string | null
    error: boolean
  } | null>(null)

  useEffect(() => {
    if (incomplete) return
    let cancelled = false
    renderSequenceRef.current += 1
    const renderId = `${diagramId}-${renderSequenceRef.current}`

    async function renderDiagram() {
      try {
        // Mermaid is a large dependency only needed once a diagram is on screen; keeping it
        // dynamic leaves it out of the editor bundle until a Mermaid block actually renders.
        const { default: mermaid } = await import('mermaid')
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          suppressErrorRendering: true,
          htmlLabels: false,
          theme,
          flowchart: { htmlLabels: false },
        })
        const result = await mermaid.render(renderId, trimmedSource)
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
  }, [diagramId, incomplete, renderKey, theme, trimmedSource])

  const activeRender = rendered?.key === renderKey ? rendered : null

  return (
    <div className="overflow-x-auto rounded-[8px] border border-border bg-surface px-5 py-4">
      {activeRender?.svg ? (
        <div
          className="mx-auto w-max [&_svg]:block [&_svg]:h-auto [&_svg]:max-w-none"
          dangerouslySetInnerHTML={{ __html: activeRender.svg }}
        />
      ) : activeRender?.error ? (
        <div role="status" className="space-y-2 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] font-medium text-foreground-secondary">
              Diagram could not be rendered.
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
          className="min-h-12 min-w-[160px] py-4 text-center text-[12px] text-foreground-muted"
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
        {/* ProseMirror renders the code text into this content anchor; it must stay hidden
            so raw Mermaid source never appears beside the rendered diagram. */}
        <NodeViewContent<'code'> as="code" hidden aria-hidden="true" />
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
      <NodeViewContent<'code'> as="code" />
    </NodeViewWrapper>
  )
}

export const PrdCodeBlock = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(ReadOnlyCodeBlock)
  },
})
