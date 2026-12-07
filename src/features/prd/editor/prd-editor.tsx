import { type Editor, EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { PrdJsonNode, SelectedPrdContext } from '@/schemas/prd'
import { PrdDocumentFrame } from '@/features/prd/components/prd-document-frame'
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
    <div className="@container flex min-h-0 flex-1 flex-col overflow-hidden">
      {outlinePicker ? (
        <div className="shrink-0 px-6 pt-4 @min-[900px]:hidden">{outlinePicker}</div>
      ) : null}

      <div
        ref={scrollContainerRef}
        data-testid="prd-editor-scroll-region"
        className="document-scroll-region min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto grid w-full grid-cols-1 gap-x-8 px-6 pt-8 pb-24 @min-[900px]:grid-cols-[minmax(0,800px)_210px] @min-[900px]:justify-center @min-[900px]:pt-[84px] @min-[1100px]:gap-x-[52px] @min-[1100px]:px-12">
          <div className="min-w-0">
            <PrdHeaderBanner projectName={projectName} className="mb-12" />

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
          </div>

          {tocContent ? (
            <div className="document-scroll-region sticky top-6 hidden max-h-[calc(100dvh-7rem)] self-start overflow-y-auto pb-6 @min-[900px]:block">
              {tocContent}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
