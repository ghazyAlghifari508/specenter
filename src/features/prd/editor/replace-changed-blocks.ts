import type { Editor } from '@tiptap/react'
import type { PrdJsonNode } from '@/schemas/prd'

/**
 * Applies a newer version of a growing document by replacing it from the first
 * changed top-level block on. Returns false when the content does not fit the
 * editor schema, leaving the document untouched.
 */
export function replaceChangedBlocks(editor: Editor, content: PrdJsonNode): boolean {
  const { state } = editor
  let next
  try {
    next = state.schema.nodeFromJSON(content)
    next.check()
  } catch {
    return false
  }
  let unchanged = 0
  let from = 0
  while (unchanged < state.doc.childCount && unchanged < next.childCount) {
    const current = state.doc.child(unchanged)
    if (!current.eq(next.child(unchanged))) break
    from += current.nodeSize
    unchanged += 1
  }
  const changed = next.content.cut(from)
  if (from === state.doc.content.size && changed.size === 0) return true
  editor.view.dispatch(
    state.tr
      .replaceWith(from, state.doc.content.size, changed)
      .setMeta('preventUpdate', true)
      .setMeta('addToHistory', false),
  )
  return true
}
