import { type Editor, useEditorState } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import { Bold, Italic, Link2, Sparkles, Underline } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/cn'
import type { SelectedPrdContext } from '@/schemas/prd'
import { isSafeLinkUrl } from './editor-extensions'

export interface SelectionToolbarProps {
  editor: Editor | null
  projectId: string
  documentId: string
  baseRevision: string
  readOnly?: boolean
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
  for (let d = $from.depth; d >= 1; d -= 1) {
    const node = $from.node(d)
    if (typeof node.attrs?.blockId === 'string' && node.attrs.blockId.length > 0) {
      blockId = node.attrs.blockId
      break
    }
  }

  // Walk backwards from selection position to find owning section heading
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

  const excerpt = $from.parent.textContent.trim() || selectedText

  return {
    projectId,
    documentId,
    baseRevision,
    blockId,
    sectionId,
    sectionTitle,
    selectedText,
    contextExcerpt: excerpt,
    from: selection.from,
    to: selection.to,
  }
}

export function SelectionToolbar({
  editor,
  projectId,
  documentId,
  baseRevision,
  readOnly = false,
  onEditWithAi,
}: SelectionToolbarProps) {
  const [linkDialogOpen, setLinkDialogOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('https://')
  const [linkError, setLinkError] = useState<string | null>(null)

  const marksState = useEditorState({
    editor,
    selector: (ctx) => ({
      isBold: ctx.editor?.isActive('bold') ?? false,
      isItalic: ctx.editor?.isActive('italic') ?? false,
      isUnderline: ctx.editor?.isActive('underline') ?? false,
      isLink: ctx.editor?.isActive('link') ?? false,
    }),
  })

  if (!editor || readOnly) {
    return null
  }

  return (
    <>
      <BubbleMenu
        editor={editor}
        shouldShow={({ editor: ed, state }) =>
          ed.isEditable &&
          !state.selection.empty &&
          state.doc.textBetween(state.selection.from, state.selection.to, ' ').trim().length > 0
        }
        className="z-40 flex items-center gap-0.5 rounded-[9px] border border-border bg-surface-elevated p-1 shadow-[var(--shadow-composer)]"
      >
        <button
          type="button"
          aria-label="Bold selection"
          aria-pressed={marksState?.isBold}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-[6px] transition-colors',
            marksState?.isBold
              ? 'bg-accent-soft text-accent'
              : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
          )}
        >
          <Bold className="size-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Italic selection"
          aria-pressed={marksState?.isItalic}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-[6px] transition-colors',
            marksState?.isItalic
              ? 'bg-accent-soft text-accent'
              : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
          )}
        >
          <Italic className="size-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Underline selection"
          aria-pressed={marksState?.isUnderline}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-[6px] transition-colors',
            marksState?.isUnderline
              ? 'bg-accent-soft text-accent'
              : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
          )}
        >
          <Underline className="size-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Link selection"
          aria-pressed={marksState?.isLink}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const href = editor.getAttributes('link').href
            setLinkUrl(typeof href === 'string' ? href : 'https://')
            setLinkError(null)
            setLinkDialogOpen(true)
          }}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-[6px] transition-colors',
            marksState?.isLink
              ? 'bg-accent-soft text-accent'
              : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
          )}
        >
          <Link2 className="size-3.5" aria-hidden="true" />
        </button>

        <div className="mx-1 h-4 w-px bg-border" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const ctx = extractSelectionContext(editor, projectId, documentId, baseRevision)
            if (ctx) {
              onEditWithAi(ctx)
            }
          }}
          className="inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[12px] font-medium text-accent transition-colors hover:bg-accent-soft"
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
          <span>Edit with AI</span>
        </button>
      </BubbleMenu>

      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="w-[340px]">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const trimmed = linkUrl.trim()
              if (!trimmed) {
                editor.chain().focus().unsetLink().run()
                setLinkDialogOpen(false)
                return
              }
              if (!isSafeLinkUrl(trimmed)) {
                setLinkError('Use a valid http://, https://, or mailto: link.')
                return
              }
              editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run()
              setLinkDialogOpen(false)
            }}
            className="flex flex-col gap-4"
          >
            <DialogHeader>
              <DialogTitle>Edit link</DialogTitle>
              <DialogDescription>Set URL for the selected text.</DialogDescription>
            </DialogHeader>
            <Field label="URL" error={linkError ?? undefined}>
              <Input
                autoFocus
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value)
                  if (linkError) setLinkError(null)
                }}
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setLinkDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Apply
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
