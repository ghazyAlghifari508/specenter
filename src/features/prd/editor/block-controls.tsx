import type { Editor } from '@tiptap/react'
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SLASH_MENU_ITEMS } from './slash-menu'

interface HoveredTopBlock {
  index: number
  pos: number
  endPos: number
  top: number
  blockCount: number
}

export function moveTopLevelBlock(editor: Editor, fromIndex: number, toIndex: number): boolean {
  const { doc, tr } = editor.state
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= doc.childCount ||
    toIndex >= doc.childCount ||
    fromIndex === toIndex
  ) {
    return false
  }

  const children = [] as Array<{ node: ReturnType<typeof doc.child>; from: number; to: number }>
  let offset = 0
  for (let i = 0; i < doc.childCount; i += 1) {
    const child = doc.child(i)
    children.push({ node: child, from: offset, to: offset + child.nodeSize })
    offset += child.nodeSize
  }

  const source = children[fromIndex]!
  // Delete source first, then compute adjusted destination position
  tr.delete(source.from, source.to)
  const remaining = children.filter((_, idx) => idx !== fromIndex)
  let insertPos = 0
  if (toIndex < remaining.length) {
    const destItem = remaining[toIndex]!
    insertPos = toIndex > fromIndex ? destItem.from - source.node.nodeSize : destItem.from
  } else {
    insertPos = tr.doc.content.size
  }

  tr.insert(Math.max(0, Math.min(insertPos, tr.doc.content.size)), source.node)
  editor.view.dispatch(tr.scrollIntoView())
  return true
}

export function BlockHoverControls({
  editor,
  containerEl,
  readOnly = false,
}: {
  editor: Editor | null
  containerEl: HTMLDivElement | null
  readOnly?: boolean
}) {
  const [hovered, setHovered] = useState<HoveredTopBlock | null>(null)
  const [dragSourceIdx, setDragSourceIdx] = useState<number | null>(null)

  useEffect(() => {
    if (!editor || !containerEl || readOnly) {
      return undefined
    }

    function handleMouseMove(event: MouseEvent) {
      if (!editor || !containerEl) return
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      const proseMirror = containerEl.querySelector('.ProseMirror')
      if (!proseMirror) return

      const topBlock = target.closest('.ProseMirror > *')
      if (!(topBlock instanceof HTMLElement)) return

      const allTopBlocks = Array.from(proseMirror.children)
      const index = allTopBlocks.indexOf(topBlock)
      if (index < 0 || index >= editor.state.doc.childCount) return

      let offset = 0
      for (let i = 0; i < index; i += 1) {
        offset += editor.state.doc.child(i).nodeSize
      }
      const node = editor.state.doc.child(index)
      const containerRect = containerEl.getBoundingClientRect()
      const blockRect = topBlock.getBoundingClientRect()

      setHovered({
        index,
        pos: offset,
        endPos: offset + node.nodeSize,
        top: blockRect.top - containerRect.top,
        blockCount: editor.state.doc.childCount,
      })
    }

    function handleDragOver(event: DragEvent) {
      if (dragSourceIdx === null) return
      event.preventDefault()
    }

    function handleDrop(event: DragEvent) {
      if (!editor || !containerEl || dragSourceIdx === null) return
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      const proseMirror = containerEl.querySelector('.ProseMirror')
      if (!proseMirror) return
      const topBlock = target.closest('.ProseMirror > *')
      if (!(topBlock instanceof HTMLElement)) return
      const dropIndex = Array.from(proseMirror.children).indexOf(topBlock)
      if (dropIndex >= 0 && dropIndex !== dragSourceIdx) {
        event.preventDefault()
        moveTopLevelBlock(editor, dragSourceIdx, dropIndex)
      }
      setDragSourceIdx(null)
    }

    containerEl.addEventListener('mousemove', handleMouseMove)
    containerEl.addEventListener('dragover', handleDragOver)
    containerEl.addEventListener('drop', handleDrop)
    return () => {
      containerEl.removeEventListener('mousemove', handleMouseMove)
      containerEl.removeEventListener('dragover', handleDragOver)
      containerEl.removeEventListener('drop', handleDrop)
    }
  }, [containerEl, dragSourceIdx, editor, readOnly])

  if (!editor || readOnly || !hovered) {
    return null
  }

  return (
    <div
      style={{ top: Math.max(0, hovered.top + 2) }}
      className="pointer-events-auto absolute -left-11 z-20 hidden items-center gap-0.5 md:flex"
    >
      {/* + Add Block after hovered block */}
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Add block below"
          title="Add block"
          onMouseDown={(e) => e.preventDefault()}
          className="inline-flex size-6 items-center justify-center rounded-[5px] text-foreground-muted transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Plus className="size-3.5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" sideOffset={6} className="w-[180px]">
          {SLASH_MENU_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <DropdownMenuItem
                key={item.id}
                onClick={() => {
                  editor
                    .chain()
                    .focus()
                    .insertContentAt(hovered.endPos, { type: 'paragraph' })
                    .setTextSelection(hovered.endPos + 1)
                    .run()
                  item.apply(editor)
                }}
              >
                <Icon className="size-3.5 text-foreground-muted" aria-hidden="true" />
                <span>{item.label}</span>
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Drag & reorder block handle */}
      <DropdownMenu>
        <DropdownMenuTrigger
          draggable
          aria-label="Block options and drag handle"
          title="Drag or move block"
          onDragStart={(e) => {
            setDragSourceIdx(hovered.index)
            e.dataTransfer?.setData('text/plain', String(hovered.index))
          }}
          onDragEnd={() => setDragSourceIdx(null)}
          className="inline-flex size-6 cursor-grab items-center justify-center rounded-[5px] text-foreground-muted transition-colors hover:bg-surface-hover hover:text-foreground active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-accent"
        >
          <GripVertical className="size-3.5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" sideOffset={6} className="w-[164px]">
          <DropdownMenuItem
            disabled={hovered.index <= 0}
            onClick={() => moveTopLevelBlock(editor, hovered.index, hovered.index - 1)}
          >
            <ArrowUp className="size-3.5 text-foreground-muted" aria-hidden="true" />
            <span>Move up</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={hovered.index >= hovered.blockCount - 1}
            onClick={() => moveTopLevelBlock(editor, hovered.index, hovered.index + 1)}
          >
            <ArrowDown className="size-3.5 text-foreground-muted" aria-hidden="true" />
            <span>Move down</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            destructive
            disabled={hovered.blockCount <= 1}
            onClick={() => {
              const { tr } = editor.state
              tr.delete(hovered.pos, hovered.endPos)
              editor.view.dispatch(tr)
              setHovered(null)
            }}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            <span>Delete block</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
