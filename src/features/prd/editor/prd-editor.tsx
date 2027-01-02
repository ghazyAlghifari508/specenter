import { type Editor, EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useDocumentNavigation } from '@/features/prd/hooks/use-document-navigation'
import { readingPositionKey } from '@/features/prd/domain/reading-position'
import type { PrdJsonNode, SelectedPrdContext } from '@/schemas/prd'
import { PrdJsonNodeSchema } from '@/schemas/prd'
import { PrdDocumentFrame } from '@/features/prd/components/prd-document-frame'
import { DocumentViewport } from '@/features/prd/components/document-viewport'
import { PrdHeaderBanner } from '@/features/prd/components/prd-header-banner'
import { buildPrdEditorExtensions } from './editor-extensions'
import { replaceChangedBlocks } from './replace-changed-blocks'
import type { SpecDiagram } from '../domain/spec-diagrams'
import { extractPlainText } from '../domain/document-identity'
import { SpecDiagramExtension } from './spec-diagram-extension'
import { specDiagramPluginKey } from './spec-diagram-state'
import { SelectionToolbar } from './selection-toolbar'

const SPEC_SECTION_SELECTOR = '.ProseMirror :is(h1, h2, h3, h4)[data-block-id]'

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
  /** Generation in progress: content grows in place and may be followed. */
  streaming?: boolean
  /** An unsaved draft hands its reading position to the saved document. */
  draft?: boolean
  /** Rendered in the document area while there is no content yet. */
  placeholder?: ReactNode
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
  streaming = false,
  draft = false,
  placeholder,
}: PrdEditorProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const appliedRevisionRef = useRef<string>(documentRevision)
  const lastProjectRef = useRef<string>(projectId)
  const onContentChangeRef = useRef(onContentChange)
  useEffect(() => {
    onContentChangeRef.current = onContentChange
  }, [onContentChange])

  const diagramContextRef = useRef({
    projectId,
    documentId,
    documentRevision,
    initialContent,
    onEditWithAi,
  })
  useEffect(() => {
    diagramContextRef.current = {
      projectId,
      documentId,
      documentRevision,
      initialContent,
      onEditWithAi,
    }
  }, [projectId, documentId, documentRevision, initialContent, onEditWithAi])
  function inspectWithAi(diagram: SpecDiagram, selected: string) {
    const context = diagramContextRef.current
    const section = context.initialContent.content?.find(
      (block) => block.attrs?.blockId === diagram.sectionId,
    )
    const detail = diagram.details.find((item) => item.label === selected)
    if (!section || !detail) return
    const text = [detail.label, ...detail.lines].join('\n')
    context.onEditWithAi?.({
      projectId: context.projectId,
      documentId: context.documentId,
      baseRevision: context.documentRevision,
      blockId: diagram.anchorId,
      sectionId: diagram.sectionId,
      sectionTitle: extractPlainText(section),
      selectedText: text,
      contextExcerpt: text,
    })
  }

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        ...buildPrdEditorExtensions(),
        SpecDiagramExtension.configure({
          streaming,
          onInspect: showSelectionToolbar && onEditWithAi ? inspectWithAi : undefined,
        }),
      ],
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

  useEffect(() => {
    if (!editor || specDiagramPluginKey.getState(editor.state)?.streaming === streaming) return
    editor.view.dispatch(editor.state.tr.setMeta(specDiagramPluginKey, streaming))
  }, [editor, streaming])

  // Explicit boundary for external content updates (Apply proposal, Restore version, Project change)
  useEffect(() => {
    if (!editor) return
    const projectSwitched = lastProjectRef.current !== projectId
    if (!projectSwitched && appliedRevisionRef.current === documentRevision) {
      return
    }
    lastProjectRef.current = projectId
    appliedRevisionRef.current = documentRevision

    // A growing draft only replaces what changed, so finished sections keep
    // their DOM, the reader's selection and their place on screen.
    if (draft && !projectSwitched && replaceChangedBlocks(editor, initialContent)) return
    // Compare editor nodes, including the schema's default attributes. The
    // canonical JSON omits unset semantic attributes, while Tiptap includes
    // them as null; an equivalent save must not reset the editing selection.
    try {
      if (editor.state.doc.eq(editor.state.schema.nodeFromJSON(initialContent))) return
    } catch {
      // Keep Tiptap's existing setContent handling for legacy editor content.
    }
    editor.commands.setContent(initialContent, { emitUpdate: false })
  }, [documentRevision, draft, editor, initialContent, projectId])

  const { navigateToSection, jumpToLatest, canJumpToLatest } = useDocumentNavigation({
    containerRef: scrollContainerRef,
    sectionSelector: SPEC_SECTION_SELECTOR,
    live: streaming,
    contentKey: editor && !placeholder ? documentRevision : null,
    positionKey: readingPositionKey(projectId, 'prd'),
    remembersPosition: draft,
    onActiveSectionChange,
  })

  useEffect(() => {
    if (scrollToSectionRequest) navigateToSection(scrollToSectionRequest.sectionId)
  }, [navigateToSection, scrollToSectionRequest])

  return (
    <DocumentViewport
      scrollRef={scrollContainerRef}
      scrollTestId="prd-editor-scroll-region"
      banner={<PrdHeaderBanner projectName={projectName} className="mb-10" />}
      outlinePicker={outlinePicker}
      tocContent={tocContent}
      onJumpToLatest={canJumpToLatest ? jumpToLatest : undefined}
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

        {placeholder}
        <EditorContent editor={editor} hidden={Boolean(placeholder)} />
      </PrdDocumentFrame>
    </DocumentViewport>
  )
}
