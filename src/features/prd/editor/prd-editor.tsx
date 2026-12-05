import { type Editor, EditorContent, useEditor } from '@tiptap/react'
import { ListTree } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { PrdJsonNode, SelectedPrdContext } from '@/schemas/prd'
import { buildPrdEditorExtensions } from './editor-extensions'
import { SelectionToolbar } from './selection-toolbar'

export interface PrdEditorProps {
  projectId: string
  projectName: string
  documentId: string
  documentRevision: string
  initialContent: PrdJsonNode
  tocOpen: boolean
  scrollToSectionRequest: { sectionId: string; nonce: number } | null
  onEditorReady?: (editor: Editor | null) => void
  onActiveSectionChange: (sectionId: string | null) => void
  onOpenOutline: () => void
  onEditWithAi: (context: SelectedPrdContext) => void
}

export function PrdEditor({
  projectId,
  projectName,
  documentId,
  documentRevision,
  initialContent,
  tocOpen,
  scrollToSectionRequest,
  onEditorReady,
  onActiveSectionChange,
  onOpenOutline,
  onEditWithAi,
}: PrdEditorProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const appliedRevisionRef = useRef<string>(documentRevision)
  const lastProjectRef = useRef<string>(projectId)

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: buildPrdEditorExtensions(),
      content: initialContent,
      editable: false,
      editorProps: {
        attributes: {
          'aria-label': `${projectName} Product Requirements Document editor`,
          class:
            'prd-prosemirror focus:outline-none min-h-[420px] text-[15px] leading-[1.68] text-foreground',
        },
      },
    },
    [projectId],
  )

  useEffect(() => {
    onEditorReady?.(editor ?? null)
    return () => {
      onEditorReady?.(null)
    }
  }, [editor, onEditorReady])

  // Explicit boundary for external content updates (Apply proposal, Restore version, Project change)
  useEffect(() => {
    if (!editor) return
    const projectSwitched = lastProjectRef.current !== projectId
    if (!projectSwitched && appliedRevisionRef.current === documentRevision) {
      return
    }
    lastProjectRef.current = projectId
    appliedRevisionRef.current = documentRevision

    const currentJsonStr = JSON.stringify(editor.getJSON())
    const incomingStr = JSON.stringify(initialContent)
    if (currentJsonStr === incomingStr) {
      return
    }

    editor.commands.setContent(initialContent, { emitUpdate: false })
  }, [documentRevision, editor, initialContent, projectId])

  // Scroll to TOC heading inside scroll container (not window)
  useEffect(() => {
    if (!scrollToSectionRequest || !scrollContainerRef.current) return
    const escaped = scrollToSectionRequest.sectionId.replace(/"/g, '\\"')
    const target = scrollContainerRef.current.querySelector<HTMLElement>(
      `[data-block-id="${escaped}"]`,
    )
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [scrollToSectionRequest])

  // Active section scroll spy strictly inside editor scroll container (without touching cursor!)
  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return undefined

    function handleScroll() {
      if (!container) return
      const headings = Array.from(
        container.querySelectorAll<HTMLElement>(
          '.ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror h4',
        ),
      )
      if (headings.length === 0) return

      const topThreshold = container.getBoundingClientRect().top + 48
      let currentActiveId: string | null = headings[0]?.getAttribute('data-block-id') ?? null

      for (const h of headings) {
        if (h.getBoundingClientRect().top <= topThreshold) {
          currentActiveId = h.getAttribute('data-block-id') ?? currentActiveId
        } else {
          break
        }
      }
      onActiveSectionChange(currentActiveId)
    }

    container.addEventListener('scroll', handleScroll, { passive: true })
    return () => container.removeEventListener('scroll', handleScroll)
  }, [onActiveSectionChange])

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {!tocOpen ? (
        <div className="flex min-h-[40px] shrink-0 items-center justify-end border-b border-border bg-surface px-3 py-1 sm:px-4">
          <button
            type="button"
            aria-label="Open outline"
            onClick={onOpenOutline}
            className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-border bg-surface-elevated px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover"
          >
            <ListTree className="size-3.5 text-foreground-secondary" aria-hidden="true" />
            <span>Outline</span>
          </button>
        </div>
      ) : null}

      <div
        ref={scrollContainerRef}
        data-testid="prd-editor-scroll-region"
        className="min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-8"
      >
        <div className="relative mx-auto w-full max-w-[640px]">
          {/* Document Header */}
          <div className="mb-6 border-b border-border pb-5">
            <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-foreground">
              {projectName}
            </h1>
            <p className="mt-1 text-[14px] text-foreground-secondary">
              Product Requirements Document
            </p>
          </div>

          <SelectionToolbar
            editor={editor}
            projectId={projectId}
            documentId={documentId}
            baseRevision={documentRevision}
            onEditWithAi={onEditWithAi}
          />

          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  )
}
