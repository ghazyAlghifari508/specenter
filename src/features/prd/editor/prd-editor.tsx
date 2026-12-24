import { type Editor, EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { PrdJsonNode, SelectedPrdContext } from '@/schemas/prd'
import { PrdJsonNodeSchema } from '@/schemas/prd'
import { PrdDocumentFrame } from '@/features/prd/components/prd-document-frame'
import { DocumentViewport } from '@/features/prd/components/document-viewport'
import { PrdHeaderBanner } from '@/features/prd/components/prd-header-banner'
import { buildPrdEditorExtensions } from './editor-extensions'
import { SelectionToolbar } from './selection-toolbar'

export interface PrdEditorProps {
  projectId: string
  projectName: string
  documentId: string
  documentRevision: string
  initialContent: PrdJsonNode
  scrollToSectionRequest: { sectionId: string; nonce: number } | null
  /** Enables direct editing of the canonical document. Defaults to read-only. */
  editable?: boolean
  /** Receives the canonical JSON after every accepted user edit. */
  onContentChange?: (content: PrdJsonNode) => void
  onEditorReady?: (editor: Editor | null) => void
  onActiveSectionChange: (sectionId: string | null) => void
  onEditWithAi?: (context: SelectedPrdContext) => void
  showSelectionToolbar?: boolean
  tocContent?: ReactNode
  outlinePicker?: ReactNode
}

export function PrdEditor({
  projectId,
  projectName,
  documentId,
  documentRevision,
  initialContent,
  scrollToSectionRequest,
  editable = false,
  onContentChange,
  onEditorReady,
  onActiveSectionChange,
  onEditWithAi,
  showSelectionToolbar = true,
  tocContent,
  outlinePicker,
}: PrdEditorProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const appliedRevisionRef = useRef<string>(documentRevision)
  const lastProjectRef = useRef<string>(projectId)
  const onContentChangeRef = useRef(onContentChange)
  useEffect(() => {
    onContentChangeRef.current = onContentChange
  }, [onContentChange])

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: buildPrdEditorExtensions(),
      content: initialContent,
      editable: editable === true,
      onUpdate: ({ editor: currentEditor, transaction }) => {
        if (!transaction.docChanged || !currentEditor.isEditable) return
        const parsed = PrdJsonNodeSchema.safeParse(currentEditor.getJSON())
        if (parsed.success) onContentChangeRef.current?.(parsed.data)
      },
      editorProps: {
        attributes: {
          'aria-label': `${projectName} Product Specification editor`,
          class: 'prd-prosemirror focus:outline-none min-h-[420px]',
        },
      },
    },
    [projectId],
  )

  useEffect(() => {
    // Sync without emitting an update event: editability is not a document edit.
    editor?.setEditable(editable === true, false)
  }, [editable, editor])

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
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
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
    <DocumentViewport
      scrollRef={scrollContainerRef}
      scrollTestId="prd-editor-scroll-region"
      banner={<PrdHeaderBanner projectName={projectName} className="mb-10" />}
      outlinePicker={outlinePicker}
      tocContent={tocContent}
    >
      <PrdDocumentFrame className="relative">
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
    </DocumentViewport>
  )
}
