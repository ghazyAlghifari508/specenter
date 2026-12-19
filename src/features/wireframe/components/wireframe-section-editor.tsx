import { ArrowDown, ArrowUp, RotateCcw, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { WIREFRAME_LAYOUT_LABELS, WIREFRAME_LAYOUT_OPTIONS } from './wireframe-frame'
import type {
  WireframeLayoutType,
  WireframeSectionContent,
  WireframeSectionLayout,
} from '../domain/wireframe-schema'

export interface WireframeSectionEditorProps {
  section: WireframeSectionLayout
  title: string
  index: number
  count: number
  editable: boolean
  onRename: (title: string) => string | undefined
  onReorder: (direction: 'up' | 'down') => void
  onChangeLayout: (layoutType: WireframeLayoutType) => string | undefined
  onChangeContent: (content: Partial<WireframeSectionContent>) => string | undefined
  onReset: () => string | undefined
  onDelete?: () => string | undefined
  onClose: () => void
}

const COMPACT_INPUT_CLASS =
  'h-8 rounded-[6px] border-border bg-surface px-2.5 text-[12px] leading-[17px] focus-visible:border-accent'
const COMPACT_TEXTAREA_CLASS =
  'min-h-[70px] rounded-[6px] border-border bg-surface p-2.5 text-[12px] leading-[17px] focus-visible:border-accent'

export function WireframeSectionEditor({
  section,
  title,
  index,
  count,
  editable,
  onRename,
  onReorder,
  onChangeLayout,
  onChangeContent,
  onReset,
  onDelete,
  onClose,
}: WireframeSectionEditorProps) {
  const [draftTitle, setDraftTitle] = useState(title)
  const [draftCopy, setDraftCopy] = useState(section.content.description)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setDraftTitle(title)
  }, [section.sectionId, title])

  useEffect(() => {
    setDraftCopy(section.content.description)
  }, [section.sectionId, section.content.description])

  useEffect(() => {
    setError(null)
  }, [section.sectionId, section.layoutType])

  if (!editable) {
    return (
      <div
        data-testid="wireframe-section-editor"
        className="space-y-1.5 rounded-[6px] border border-border-subtle bg-surface-subtle p-3"
      >
        <p className="text-[10.5px] font-semibold tracking-[0.08em] text-foreground-muted uppercase">
          Section
        </p>
        <p className="text-[12px] font-medium text-foreground">{title}</p>
        <p className="text-[11px] text-foreground-secondary">
          Layout: {WIREFRAME_LAYOUT_LABELS[section.layoutType]}
        </p>
        {section.content.description ? (
          <p className="text-[11px] leading-4 text-foreground-secondary">
            {section.content.description}
          </p>
        ) : null}
      </div>
    )
  }

  const commitTitle = (value: string) => {
    const trimmed = value.trim()
    if (trimmed.length === 0) {
      setDraftTitle(title)
      setError('Section title is required.')
      return
    }
    if (trimmed === title) {
      setDraftTitle(title)
      setError(null)
      return
    }
    const renameError = onRename(trimmed)
    if (renameError) {
      setDraftTitle(title)
      setError(renameError)
      return
    }
    setDraftTitle(trimmed)
    setError(null)
  }

  const commitCopy = (value: string) => {
    const trimmed = value.trim()
    if (trimmed === section.content.description) {
      setDraftCopy(section.content.description)
      setError(null)
      return
    }
    const contentError = onChangeContent({ description: trimmed })
    if (contentError) {
      setDraftCopy(section.content.description)
      setError(contentError)
      return
    }
    setDraftCopy(trimmed)
    setError(null)
  }

  return (
    <div
      data-testid="wireframe-section-editor"
      className="space-y-3 rounded-[6px] border border-border-subtle bg-surface-subtle/60 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-[10.5px] font-semibold tracking-[0.08em] text-foreground-muted uppercase">
            Section
          </p>
          <span className="text-[10px] tabular-nums text-foreground-muted">
            {index + 1} of {count}
          </span>
        </div>
        <button
          type="button"
          aria-label="Close section editor"
          onClick={onClose}
          className="inline-flex size-6 items-center justify-center rounded-[5px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="wireframe-section-title"
          className="text-[11.5px] font-medium text-foreground-secondary"
        >
          Section name
        </label>
        <Input
          id="wireframe-section-title"
          aria-label="Section name"
          value={draftTitle}
          onChange={(event) => setDraftTitle(event.target.value)}
          onBlur={(event) => commitTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commitTitle(event.currentTarget.value)
              event.currentTarget.blur()
            }
            if (event.key === 'Escape') {
              setDraftTitle(title)
              setError(null)
              event.currentTarget.blur()
            }
          }}
          className={COMPACT_INPUT_CLASS}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="wireframe-section-layout"
          className="text-[11.5px] font-medium text-foreground-secondary"
        >
          Layout
        </label>
        <Select
          aria-label="Section layout"
          value={section.layoutType}
          options={WIREFRAME_LAYOUT_OPTIONS.map((layout) => ({
            value: layout,
            label: WIREFRAME_LAYOUT_LABELS[layout],
          }))}
          onValueChange={(value) => {
            if (!value) return
            const layout = WIREFRAME_LAYOUT_OPTIONS.find((candidate) => candidate === value)
            if (!layout) return
            const layoutError = onChangeLayout(layout)
            setError(layoutError ?? null)
          }}
          className="h-8 rounded-[6px] border-border bg-surface px-2.5 text-[12px] leading-[17px]"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="wireframe-section-copy"
          className="text-[11.5px] font-medium text-foreground-secondary"
        >
          Placeholder copy
        </label>
        <Textarea
          id="wireframe-section-copy"
          aria-label="Section placeholder copy"
          value={draftCopy}
          onChange={(event) => setDraftCopy(event.target.value)}
          onBlur={(event) => commitCopy(event.target.value)}
          rows={3}
          maxLength={320}
          className={COMPACT_TEXTAREA_CLASS}
        />
      </div>

      {error ? (
        <p role="alert" className="text-[11px] text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          disabled={index <= 0}
          onClick={() => onReorder('up')}
        >
          <ArrowUp className="size-3" aria-hidden="true" />
          Move up
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          disabled={index >= count - 1}
          onClick={() => onReorder('down')}
        >
          <ArrowDown className="size-3" aria-hidden="true" />
          Move down
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          onClick={() => {
            const resetError = onReset()
            setError(resetError ?? null)
          }}
        >
          <RotateCcw className="size-3" aria-hidden="true" />
          Restore default
        </Button>
        {onDelete ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-[11px] text-danger-text"
            onClick={() => {
              const deleteError = onDelete()
              setError(deleteError ?? null)
            }}
          >
            <Trash2 className="size-3" aria-hidden="true" />
            Delete section
          </Button>
        ) : null}
      </div>
    </div>
  )
}
