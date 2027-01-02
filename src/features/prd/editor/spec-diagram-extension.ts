import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node } from '@tiptap/pm/model'
import { createRoot } from 'react-dom/client'
import { createElement } from 'react'
import { PrdJsonNodeSchema } from '@/schemas/prd'
import { deriveSpecDiagrams, type SpecDiagram } from '../domain/spec-diagrams'
import { MermaidDiagram } from './mermaid-code-block'

export const specDiagramPluginKey = new PluginKey<{
  streaming: boolean
  decorations: DecorationSet
}>('specDiagrams')

type InspectDiagram = (diagram: SpecDiagram, item: string) => void

function buildDecorations(
  doc: Node,
  streaming: boolean,
  onInspect?: InspectDiagram,
): DecorationSet {
  const parsed = PrdJsonNodeSchema.safeParse(doc.toJSON())
  if (!parsed.success) return DecorationSet.empty
  const diagrams = deriveSpecDiagrams(parsed.data)
  const finalSectionId = parsed.data.content?.filter((block) => block.type === 'heading').at(-1)
    ?.attrs?.blockId
  const decorations: Decoration[] = []
  doc.forEach((node, offset) => {
    for (const diagram of diagrams) {
      if (
        diagram.anchorId !== node.attrs.blockId ||
        (streaming && diagram.sectionId === finalSectionId)
      )
        continue
      const key = JSON.stringify([diagram, Boolean(onInspect && !streaming)])
      decorations.push(
        Decoration.widget(
          offset + node.nodeSize,
          () => {
            const element = document.createElement('div')
            element.contentEditable = 'false'
            element.className = 'spec-diagram-widget'
            const root = createRoot(element)
            // The widget belongs to the editor view and is destroyed with it.
            root.render(
              createElement(MermaidDiagram, {
                source: diagram.source ?? '',
                diagram,
                onInspect:
                  !streaming && onInspect ? (item: string) => onInspect(diagram, item) : undefined,
              }),
            )
            roots.set(element, root)
            return element
          },
          {
            key,
            side: -1,
            stopEvent: () => true,
            ignoreSelection: true,
            destroy: (element) => {
              if (!(element instanceof HTMLElement)) return
              const root = roots.get(element)
              roots.delete(element)
              queueMicrotask(() => root?.unmount())
            },
          },
        ),
      )
    }
  })
  return DecorationSet.create(doc, decorations)
}

const roots = new WeakMap<HTMLElement, ReturnType<typeof createRoot>>()

export const SpecDiagramExtension = Extension.create<{
  streaming: boolean
  onInspect?: InspectDiagram
}>({
  name: 'specDiagrams',
  addOptions() {
    return { streaming: false }
  },
  addProseMirrorPlugins() {
    const { streaming: initialStreaming, onInspect } = this.options
    return [
      new Plugin({
        key: specDiagramPluginKey,
        state: {
          init: (_, state) => ({
            streaming: initialStreaming,
            decorations: buildDecorations(state.doc, initialStreaming, onInspect),
          }),
          apply(transaction, previous) {
            const meta: unknown = transaction.getMeta(specDiagramPluginKey)
            const streaming = typeof meta === 'boolean' ? meta : previous.streaming
            if (!transaction.docChanged && streaming === previous.streaming) return previous
            return {
              streaming,
              decorations: buildDecorations(transaction.doc, streaming, onInspect),
            }
          },
        },
        props: {
          decorations: (state) => specDiagramPluginKey.getState(state)?.decorations,
        },
      }),
    ]
  },
})
