import { type Editor, EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import type { PrdJsonNode, SelectedPrdContext } from '@/schemas/prd'
import { BlockHoverControls } from './block-controls'
import { buildPrdEditorExtensions } from './editor-extensions'
import { FormattingToolbar } from './formatting-toolbar'
import { SelectionToolbar } from './selection-toolbar'
import { SlashCommandMenu } from './slash-menu'

export interface PrdEditorProps {
  projectId: string
  projectName: string
  documentId: string
  documentRevision: string
  initialContent: PrdJsonNode
  readOnly?: boolean
  tocOpen: boolean
  scrollToSectionRequest: { sectionId: string; nonce: number } | null
  onEditorReady?: (editor: Editor | null) => void
  onDocumentChange: (nextContent: PrdJsonNode) => void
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
  readOnly = false,
  tocOpen,
  scrollToSectionRequest,
  onEditorReady,
  onDocumentChange,
  onActiveSectionChange,
  onOpenOutline,
  onEditWithAi,
}: PrdEditorProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const [columnElement, setColumnElement] = useState<HTMLDivElement | null>(null)
  const appliedRevisionRef = useRef<string>(documentRevision)
  const lastProjectRef = useRef<string>(projectId)
  const isApplyingExternalRef = useRef(false)

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: buildPrdEditorExtensions(),
      content: initialContent,
      editable: !readOnly,
      editorProps: {
        attributes: {
          'aria-label': `${projectName} Product Requirements Document editor`,
          class:
            'prd-prosemirror focus:outline-none min-h-[420px] text-[15px] leading-[1.68] text-foreground',
        },
      },
      onUpdate: ({ editor: currentEditor, transaction }) => {
        if (!transaction.docChanged || isApplyingExternalRef.current) {
          return
        }
        const json = currentEditor.getJSON() as PrdJsonNode
        onDocumentChange(json)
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

  useEffect(() => {
    if (!editor) return
    editor.setEditable(!readOnly)
  }, [editor, readOnly])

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

    isApplyingExternalRef.current = true
    editor.commands.setContent(initialContent, { emitUpdate: false })
    isApplyingExternalRef.current = false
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
          '.ProseMirror h1, .ProseMirror h2, .ProseMirror h3',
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
      <FormattingToolbar
        editor={editor}
        readOnly={readOnly}
        tocOpen={tocOpen}
        onOpenOutline={onOpenOutline}
      />

      <div
        ref={scrollContainerRef}
        data-testid="prd-editor-scroll-region"
        className="min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-8"
      >
        <div ref={setColumnElement} className="relative mx-auto w-full max-w-[640px]">
          <BlockHoverControls editor={editor} containerEl={columnElement} readOnly={readOnly} />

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
            readOnly={readOnly}
            onEditWithAi={onEditWithAi}
          />

          <SlashCommandMenu editor={editor} />

          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  )
}
