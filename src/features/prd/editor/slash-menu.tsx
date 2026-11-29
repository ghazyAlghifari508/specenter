import type { Editor } from '@tiptap/react'
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Table2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/cn'

export interface SlashMenuItem {
  id: string
  label: string
  keywords: string[]
  icon: typeof Pilcrow
  apply: (editor: Editor) => void
}

export const SLASH_MENU_ITEMS: readonly SlashMenuItem[] = [
  {
    id: 'text',
    label: 'Text',
    keywords: ['paragraph', 'text', 'p'],
    icon: Pilcrow,
    apply: (editor) => {
      editor.chain().focus().setParagraph().run()
    },
  },
  {
    id: 'h1',
    label: 'Heading 1',
    keywords: ['heading 1', 'h1', 'title'],
    icon: Heading1,
    apply: (editor) => {
      editor.chain().focus().setHeading({ level: 1 }).run()
    },
  },
  {
    id: 'h2',
    label: 'Heading 2',
    keywords: ['heading 2', 'h2', 'section'],
    icon: Heading2,
    apply: (editor) => {
      editor.chain().focus().setHeading({ level: 2 }).run()
    },
  },
  {
    id: 'h3',
    label: 'Heading 3',
    keywords: ['heading 3', 'h3', 'sub'],
    icon: Heading3,
    apply: (editor) => {
      editor.chain().focus().setHeading({ level: 3 }).run()
    },
  },
  {
    id: 'bullet',
    label: 'Bulleted list',
    keywords: ['bullet', 'list', 'ul'],
    icon: List,
    apply: (editor) => {
      editor.chain().focus().toggleBulletList().run()
    },
  },
  {
    id: 'ordered',
    label: 'Numbered list',
    keywords: ['numbered', 'ordered', 'ol'],
    icon: ListOrdered,
    apply: (editor) => {
      editor.chain().focus().toggleOrderedList().run()
    },
  },
  {
    id: 'table',
    label: 'Table',
    keywords: ['table', 'grid'],
    icon: Table2,
    apply: (editor) => {
      editor.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()
    },
  },
  {
    id: 'divider',
    label: 'Divider',
    keywords: ['divider', 'hr', 'line'],
    icon: Minus,
    apply: (editor) => {
      editor.chain().focus().setHorizontalRule().run()
    },
  },
]

interface ActiveSlashTrigger {
  from: number
  to: number
  query: string
  coords: { left: number; top: number }
}

function detectSlashTrigger(editor: Editor): ActiveSlashTrigger | null {
  if (!editor.isEditable) {
    return null
  }
  const { selection } = editor.state
  if (!selection.empty) {
    return null
  }
  const { $from } = selection
  if (!$from.parent.isTextblock) {
    return null
  }

  const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\ufffc', '\ufffc')
  // Ignore URLs like https:// or paths
  if (/(?:https?:|mailto:|www\.|\/)\S*$/i.test(textBefore)) {
    const slashMatch = /(?:^|\s)\/([a-z0-9 ]*)$/i.exec(textBefore)
    if (!slashMatch) {
      return null
    }
    const query = slashMatch[1] ?? ''
    const matchIndex = textBefore.lastIndexOf(`/${query}`)
    if (matchIndex < 0) {
      return null
    }
    const from = $from.start() + matchIndex
    const to = $from.pos
    let left = 80
    let top = 160
    try {
      const coords = editor.view.coordsAtPos($from.pos)
      left = coords.left
      top = coords.bottom + 6
    } catch {
      // JSDOM fallback
    }
    return { from, to, query, coords: { left, top } }
  }

  return null
}

export function SlashCommandMenu({ editor }: { editor: Editor | null }) {
  const [trigger, setTrigger] = useState<ActiveSlashTrigger | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)

  const filteredItems = useMemo(() => {
    if (!trigger) return []
    const q = trigger.query.trim().toLowerCase()
    if (!q) return [...SLASH_MENU_ITEMS]
    return SLASH_MENU_ITEMS.filter(
      (item) => item.label.toLowerCase().includes(q) || item.keywords.some((kw) => kw.includes(q)),
    )
  }, [trigger])

  const executeItem = useCallback(
    (item: SlashMenuItem) => {
      if (!editor || !trigger) return
      editor.chain().focus().deleteRange({ from: trigger.from, to: trigger.to }).run()
      item.apply(editor)
      setTrigger(null)
    },
    [editor, trigger],
  )

  useEffect(() => {
    if (!editor) return undefined

    function handleUpdate() {
      if (!editor) return
      const next = detectSlashTrigger(editor)
      setTrigger(next)
      setSelectedIndex(0)
    }

    editor.on('transaction', handleUpdate)
    return () => {
      editor.off('transaction', handleUpdate)
    }
  }, [editor])

  useEffect(() => {
    if (!trigger) return undefined

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setTrigger(null)
        return
      }
      if (filteredItems.length === 0) return

      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setSelectedIndex((prev) => (prev + 1) % filteredItems.length)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length)
      } else if (event.key === 'Enter') {
        event.preventDefault()
        const target = filteredItems[selectedIndex] ?? filteredItems[0]
        if (target) executeItem(target)
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [executeItem, filteredItems, selectedIndex, trigger])

  if (!trigger) {
    return null
  }

  return (
    <div
      role="listbox"
      aria-label="Insert block"
      style={{
        left: Math.min(
          trigger.coords.left,
          (typeof window !== 'undefined' ? window.innerWidth : 1000) - 220,
        ),
        top: Math.min(
          trigger.coords.top,
          (typeof window !== 'undefined' ? window.innerHeight : 800) - 290,
        ),
      }}
      className="fixed z-50 w-[208px] rounded-[10px] border border-border bg-surface-elevated p-1.5 shadow-[var(--shadow-composer)]"
    >
      <div className="px-2 py-1 text-[11px] font-medium text-foreground-muted">/ Insert block</div>
      {filteredItems.length === 0 ? (
        <div className="px-2 py-2 text-[12px] text-foreground-secondary">No matching blocks</div>
      ) : (
        filteredItems.map((item, idx) => {
          const Icon = item.icon
          const active = idx === selectedIndex
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => executeItem(item)}
              className={cn(
                'flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[12px] transition-colors',
                active
                  ? 'bg-surface-selected font-medium text-foreground'
                  : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
              )}
            >
              <Icon className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          )
        })
      )}
    </div>
  )
}
