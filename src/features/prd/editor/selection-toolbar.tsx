import { type Editor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import { MessageSquare } from 'lucide-react'
import type { SelectedPrdContext } from '@/schemas/prd'

export interface SelectionToolbarProps {
  editor: Editor | null
  projectId: string
  documentId: string
  baseRevision: string
  onEditWithAi: (context: SelectedPrdContext) => void
}

function extractSelectionContext(
  editor: Editor,
  projectId: string,
  documentId: string,
  baseRevision: string,
): SelectedPrdContext | null {
  const { selection, doc } = editor.state
  if (selection.empty) {
    return null
  }
  const selectedText = doc.textBetween(selection.from, selection.to, ' ').trim()
  if (!selectedText) {
    return null
  }

  let blockId: string | null = null
  const $from = selection.$from
  for (let depth = $from.depth; depth >= 1; depth -= 1) {
    const node = $from.node(depth)
    if (typeof node.attrs?.blockId === 'string' && node.attrs.blockId.length > 0) {
      blockId = node.attrs.blockId
      break
    }
  }

  let sectionId: string | null = null
  let sectionTitle = 'Selected excerpt'
  let latestHeadingPos = 0
  doc.nodesBetween(0, Math.min(selection.from + 1, doc.content.size), (node, pos) => {
    if (node.type.name === 'heading' && pos >= latestHeadingPos) {
      latestHeadingPos = pos
      sectionId = typeof node.attrs?.blockId === 'string' ? node.attrs.blockId : null
      sectionTitle = node.textContent.trim() || sectionTitle
    }
    return true
  })

  return {
    projectId,
    documentId,
    baseRevision,
    blockId,
    sectionId,
    sectionTitle,
    selectedText,
    contextExcerpt: $from.parent.textContent.trim() || selectedText,
    from: selection.from,
    to: selection.to,
  }
}

export function SelectionToolbar({
  editor,
  projectId,
  documentId,
  baseRevision,
  onEditWithAi,
}: SelectionToolbarProps) {
  if (!editor) {
    return null
  }

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ state }) =>
        !state.selection.empty &&
        state.doc.textBetween(state.selection.from, state.selection.to, ' ').trim().length > 0
      }
      className="z-40 flex items-center gap-0.5 rounded-[9px] border border-border bg-surface-elevated p-1 shadow-[var(--shadow-composer)]"
    >
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const context = extractSelectionContext(editor, projectId, documentId, baseRevision)
          if (context) {
            onEditWithAi(context)
          }
        }}
        className="inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[12px] font-medium text-accent transition-colors hover:bg-accent-soft"
      >
        <MessageSquare className="size-3.5" aria-hidden="true" />
        <span>Edit with AI</span>
      </button>
    </BubbleMenu>
  )
}
