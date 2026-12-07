import { type Editor, EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef } from 'react'
import type { PrdJsonNode, SelectedPrdContext } from '@/schemas/prd'
import { PrdDocumentFrame } from '@/features/prd/components/prd-document-frame'
import { buildPrdEditorExtensions } from './editor-extensions'
import { SelectionToolbar } from './selection-toolbar'

export interface PrdEditorProps {
  projectId: string
  projectName: string
  documentId: string
  documentRevision: string
  initialContent: PrdJsonNode
  scrollToSectionRequest: { sectionId: string; nonce: number } | null
  onEditorReady?: (editor: Editor | null) => void
  onActiveSectionChange: (sectionId: string | null) => void
  onEditWithAi?: (context: SelectedPrdContext) => void
  showSelectionToolbar?: boolean
}

export function PrdEditor({
  projectId,
  projectName,
  documentId,
  documentRevision,
  initialContent,
  scrollToSectionRequest,
  onEditorReady,
  onActiveSectionChange,
  onEditWithAi,
  showSelectionToolbar = true,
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
          class: 'prd-prosemirror focus:outline-none min-h-[420px]',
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
    requestAnimationFrame(handleScroll)
    return () => container.removeEventListener('scroll', handleScroll)
  }, [onActiveSectionChange])

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        ref={scrollContainerRef}
        data-testid="prd-editor-scroll-region"
        className="min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-8 lg:px-10 xl:px-6"
      >
        <PrdDocumentFrame className="relative">
          {/* Document Header */}
          <div className="mb-6 border-b border-border pb-5">
            <h1 className="text-[28px] leading-9 font-semibold tracking-[-0.025em] text-foreground">
              {projectName}
            </h1>
            <p className="mt-1 text-[16px] leading-6 text-foreground-secondary">
              Product Requirements Document
            </p>
          </div>

          {showSelectionToolbar && onEditWithAi ? (
            <SelectionToolbar
              editor={editor}
              projectId={projectId}
              documentId={documentId}
              baseRevision={documentRevision}
              onEditWithAi={onEditWithAi}
            />
          ) : null}

          <EditorContent editor={editor} />
        </PrdDocumentFrame>
      </div>
    </div>
  )
}
