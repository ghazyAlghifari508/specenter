import { type Editor, useEditorState } from '@tiptap/react'
import {
  Bold,
  ChevronDown,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTree,
  SlidersHorizontal,
  Strikethrough,
  Table2,
  Underline,
} from 'lucide-react'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/cn'
import { isSafeLinkUrl } from './editor-extensions'

export interface FormattingToolbarProps {
  editor: Editor | null
  readOnly?: boolean
  tocOpen: boolean
  onOpenOutline: () => void
}

export function FormattingToolbar({
  editor,
  readOnly = false,
  tocOpen,
  onOpenOutline,
}: FormattingToolbarProps) {
  const [linkDialogOpen, setLinkDialogOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkError, setLinkError] = useState<string | null>(null)

  const state = useEditorState({
    editor,
    selector: (ctx) => {
      if (!ctx.editor) {
        return {
          blockLabel: 'Paragraph',
          isBold: false,
          isItalic: false,
          isUnderline: false,
          isStrike: false,
          isBullet: false,
          isOrdered: false,
          isLink: false,
          inTable: false,
        }
      }
      const ed = ctx.editor
      let blockLabel = 'Paragraph'
      if (ed.isActive('heading', { level: 1 })) blockLabel = 'Heading 1'
      else if (ed.isActive('heading', { level: 2 })) blockLabel = 'Heading 2'
      else if (ed.isActive('heading', { level: 3 })) blockLabel = 'Heading 3'
      else if (ed.isActive('bulletList')) blockLabel = 'Bullet list'
      else if (ed.isActive('orderedList')) blockLabel = 'Numbered list'

      return {
        blockLabel,
        isBold: ed.isActive('bold'),
        isItalic: ed.isActive('italic'),
        isUnderline: ed.isActive('underline'),
        isStrike: ed.isActive('strike'),
        isBullet: ed.isActive('bulletList'),
        isOrdered: ed.isActive('orderedList'),
        isLink: ed.isActive('link'),
        inTable: ed.isActive('table'),
      }
    },
  })

  if (!editor || !state) {
    return null
  }

  function handleOpenLinkDialog() {
    if (!editor) return
    const existingHref = editor.getAttributes('link').href
    setLinkUrl(typeof existingHref === 'string' ? existingHref : 'https://')
    setLinkError(null)
    setLinkDialogOpen(true)
  }

  function handleSaveLink(e: React.FormEvent) {
    e.preventDefault()
    if (!editor) return
    const trimmed = linkUrl.trim()
    if (!trimmed) {
      editor.chain().focus().unsetLink().run()
      setLinkDialogOpen(false)
      return
    }
    if (!isSafeLinkUrl(trimmed)) {
      setLinkError('Enter a valid http://, https://, or mailto: URL.')
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run()
    setLinkDialogOpen(false)
  }

  const disabled = readOnly

  return (
    <>
      <div
        role="toolbar"
        aria-label="Document formatting toolbar"
        className="flex min-h-[40px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-1 sm:px-4"
      >
        <div className="flex flex-wrap items-center gap-1">
          {/* Block format dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={disabled}
              aria-label="Text style"
              className="inline-flex h-7 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span>{state.blockLabel}</span>
              <ChevronDown className="size-3.5 text-foreground-muted" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="bottom" align="start" sideOffset={6} className="w-[164px]">
              <DropdownMenuItem onClick={() => editor.chain().focus().setParagraph().run()}>
                Paragraph
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              >
                Heading 1
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              >
                Heading 2
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              >
                Heading 3
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => editor.chain().focus().toggleBulletList().run()}>
                Bullet list
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => editor.chain().focus().toggleOrderedList().run()}>
                Numbered list
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="mx-1 h-4 w-px bg-border" aria-hidden="true" />

          {/* Inline Marks: B I U S */}
          <button
            type="button"
            disabled={disabled}
            aria-label="Bold"
            aria-pressed={state.isBold}
            title="Bold"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={cn(
              'inline-flex size-7 items-center justify-center rounded-[6px] text-[12px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-40',
              state.isBold
                ? 'bg-accent-soft text-accent'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <Bold className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={disabled}
            aria-label="Italic"
            aria-pressed={state.isItalic}
            title="Italic"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={cn(
              'inline-flex size-7 items-center justify-center rounded-[6px] transition-colors disabled:pointer-events-none disabled:opacity-40',
              state.isItalic
                ? 'bg-accent-soft text-accent'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <Italic className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={disabled}
            aria-label="Underline"
            aria-pressed={state.isUnderline}
            title="Underline"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={cn(
              'inline-flex size-7 items-center justify-center rounded-[6px] transition-colors disabled:pointer-events-none disabled:opacity-40',
              state.isUnderline
                ? 'bg-accent-soft text-accent'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <Underline className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={disabled}
            aria-label="Strikethrough"
            aria-pressed={state.isStrike}
            title="Strikethrough"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={cn(
              'hidden size-7 items-center justify-center rounded-[6px] transition-colors disabled:pointer-events-none disabled:opacity-40 sm:inline-flex',
              state.isStrike
                ? 'bg-accent-soft text-accent'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <Strikethrough className="size-3.5" aria-hidden="true" />
          </button>

          <div className="mx-1 hidden h-4 w-px bg-border sm:block" aria-hidden="true" />

          {/* Lists, Link, Table */}
          <button
            type="button"
            disabled={disabled}
            aria-label="Bullet list"
            aria-pressed={state.isBullet}
            title="Bullet list"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={cn(
              'hidden h-7 items-center gap-1 rounded-[6px] px-2 text-[12px] transition-colors disabled:pointer-events-none disabled:opacity-40 sm:inline-flex',
              state.isBullet
                ? 'bg-accent-soft text-accent'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <List className="size-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">List</span>
          </button>

          <button
            type="button"
            disabled={disabled}
            aria-label="Numbered list"
            aria-pressed={state.isOrdered}
            title="Numbered list"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={cn(
              'hidden h-7 items-center gap-1 rounded-[6px] px-2 text-[12px] transition-colors disabled:pointer-events-none disabled:opacity-40 sm:inline-flex',
              state.isOrdered
                ? 'bg-accent-soft text-accent'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <ListOrdered className="size-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">1. List</span>
          </button>

          <button
            type="button"
            disabled={disabled}
            aria-label="Link"
            aria-pressed={state.isLink}
            title="Insert or edit link"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleOpenLinkDialog}
            className={cn(
              'hidden h-7 items-center gap-1 rounded-[6px] px-2 text-[12px] transition-colors disabled:pointer-events-none disabled:opacity-40 sm:inline-flex',
              state.isLink
                ? 'bg-accent-soft text-accent'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Link</span>
          </button>

          <button
            type="button"
            disabled={disabled}
            aria-label="Insert table"
            title="Insert table"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()
            }
            className="hidden h-7 items-center gap-1 rounded-[6px] px-2 text-[12px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40 sm:inline-flex"
          >
            <Table2 className="size-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Table</span>
          </button>

          {/* Contextual Table Actions when selection is inside a table */}
          {state.inTable && !disabled ? (
            <div className="ml-1 flex items-center gap-1 rounded-[6px] border border-border bg-surface-muted px-1.5 py-0.5 text-[11px]">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className="rounded px-1.5 py-0.5 text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
              >
                +Row
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().deleteRow().run()}
                className="rounded px-1.5 py-0.5 text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
              >
                -Row
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className="rounded px-1.5 py-0.5 text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
              >
                +Col
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().deleteColumn().run()}
                className="rounded px-1.5 py-0.5 text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
              >
                -Col
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().deleteTable().run()}
                className="rounded px-1.5 py-0.5 text-danger-text hover:bg-surface-hover"
              >
                Remove
              </button>
            </div>
          ) : null}

          {/* Explicit Formatting Action Menu (ZERO DOTS replacement for ellipsis) */}
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={disabled}
              aria-label="Additional formatting options"
              title="More formatting options"
              className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="bottom" align="end" sideOffset={6} className="w-[180px]">
              <DropdownMenuItem onClick={() => editor.chain().focus().setHorizontalRule().run()}>
                Insert divider
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => editor.chain().focus().toggleStrike().run()}>
                Strikethrough
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => editor.chain().focus().toggleBulletList().run()}>
                Bullet list
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => editor.chain().focus().toggleOrderedList().run()}>
                Numbered list
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleOpenLinkDialog}>Insert link</DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  editor
                    .chain()
                    .focus()
                    .insertTable({ rows: 3, cols: 2, withHeaderRow: true })
                    .run()
                }
              >
                Insert table
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
              >
                Clear formatting
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Right: Outline trigger shown when TOC closed matching 37845/37942 */}
        {!tocOpen ? (
          <button
            type="button"
            onClick={onOpenOutline}
            className="hidden h-7 items-center gap-1.5 rounded-[6px] border border-border bg-surface-elevated px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover md:inline-flex"
          >
            <ListTree className="size-3.5 text-foreground-secondary" aria-hidden="true" />
            <span>Outline</span>
          </button>
        ) : null}
      </div>

      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="w-[360px]">
          <form onSubmit={handleSaveLink} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Insert link</DialogTitle>
              <DialogDescription>
                Add an https://, http://, or mailto: destination URL. Leave blank to remove the
                existing link.
              </DialogDescription>
            </DialogHeader>

            <Field label="URL" htmlFor="prd-link-url" error={linkError ?? undefined}>
              <Input
                id="prd-link-url"
                autoFocus
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value)
                  if (linkError) setLinkError(null)
                }}
                placeholder="https://example.com/spec"
              />
            </Field>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setLinkDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Apply link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
