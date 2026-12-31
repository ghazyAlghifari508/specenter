import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ChevronDown, MessageSquare, Palette, PenLine, Redo2, Trash2, Undo2 } from 'lucide-react'
import { getButtonClassName } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CanvasToolbar } from '@/features/feature-canvas/components/canvas-toolbar'
import { AdaptiveGridBackground } from '@/features/feature-canvas/components/adaptive-grid-background'
import type {
  DesignCanvasState,
  DesignDevice,
  DesignScreen,
  ProjectDesignArtifact,
  ProjectDesignDirection,
} from '@/schemas/design'
import {
  clampZoom,
  computeFitView,
  DESIGN_CANVAS_MAX_ZOOM,
  DESIGN_CANVAS_MIN_ZOOM,
  computeFocusView,
  deviceForViewport,
  computeInitialPositions,
  hasOverlappingFrames,
  computeArrangeView,
  DESIGN_FRAME_HEADER_PX,
  isLegacySeedLayout,
  isObsoleteWrappedLayout,
  headerScaleForZoom,
  parseStoredCanvasView,
  resolveFrameBounds,
  resolveScreenViewport,
  screenDeltaToCanvas,
  zoomAtPoint,
  type CanvasPoint,
  type CanvasView,
  type FrameBounds,
} from '../domain/canvas-layout'
import {
  classifyWheelGesture,
  isCanvasControlTarget,
  isEditableTarget,
  normalizeWheelDelta,
} from '../domain/canvas-gesture'
import {
  deleteDesignElement,
  deriveDesignElementId,
  patchDesignElementText,
  type DesignElementTarget,
} from '../domain/content-editing'
import {
  DESIGN_EDIT_COMMAND_TYPE,
  createDesignEditSessionId,
  isTrustedDesignEditMessage,
  parseDesignEditMessage,
  prepareDesignEditingHtml,
  type DesignEditElementInfo,
  type DesignEditMessage,
} from '../domain/editing-bridge'
import { resolveFrameDisplaySize, resolveScreenHtml } from '../domain/frame-document'
import type { DesignPlannedFrame } from '../domain/generation/provisional-design'
import {
  buildScreenNavigation,
  createPrototypeSessionId,
  type PrototypePreviewSession,
} from '../domain/prototype-navigation'
import { DesignFrame, DesignFrameScreenOverlay } from './design-frame'
import { FrameToolbar } from './frame-toolbar'
import { DesignFrameCodeDialog, DesignFramePreviewDialog } from './frame-dialogs'

export interface DesignCanvasLayoutPatch {
  screens?: readonly {
    id: string
    position?: CanvasPoint
    device?: DesignDevice
  }[]
  canvasState?: DesignCanvasState
}

export interface DesignContentCommitInput {
  baseVersionId: string
  screens: readonly { id: string; html: string }[]
  title: string
  source: 'manual' | 'ai-assisted' | 'restored'
  proposalId?: string
}

export type DesignContentCommitResult =
  | { ok: true; versionId: string }
  | { ok: false; error: string }

/** A design that is not accepted yet: some frames may still have no content. */
export interface DesignCanvasDraft {
  frames: readonly DesignPlannedFrame[]
  /** A generation of this design is running, so no other one can start. */
  active: boolean
  onRetryFrame: (frameId: string) => void
  /** Text is being typed into a frame; replacing the draft now would lose it. */
  onTextEditingChange?: (editing: boolean) => void
}

export interface DesignCanvasProps {
  artifact: ProjectDesignArtifact
  /** Set while the displayed artifact is a draft. */
  draft?: DesignCanvasDraft
  onPersistLayout: (patch: DesignCanvasLayoutPatch) => void
  initialScreenId?: string
  /** Canonical feature titles for legacy navigation-label resolution. */
  featureTitles?: ReadonlyMap<string, string>
  /** Persists a canonical content revision. Omitted in historical read-only preview. */
  onCommitContent?: (input: DesignContentCommitInput) => Promise<DesignContentCommitResult>
  readOnly?: boolean
  onAttachFrameContext?: (screen: DesignScreen) => void
  onFrameSelectionChange?: (screen: DesignScreen | null) => void
  onAttachElementContext?: (screen: DesignScreen, element: DesignEditElementInfo) => void
  onElementSelectionChange?: (screen: DesignScreen, element: DesignEditElementInfo) => void
  onElementSelectionCleared?: () => void
  onElementDeleted?: (screen: DesignScreen, target: DesignElementTarget) => void
  onCanvasDeselect?: () => void
}

type CanvasTool = 'select' | 'hand' | 'edit'

interface DirectEditHistoryEntry {
  label: string
  screens: { id: string; html: string }[]
}

interface PendingTextEdit {
  screenId: string
  target: DesignEditTarget
  label: string
  text: string
  error: string
}

type DesignEditTarget = {
  elementId: string | null
  path: number[]
  tag: string
  signature: string
}

interface PanGesture {
  startClient: CanvasPoint
  startPan: CanvasPoint
}

interface DragGesture {
  screenId: string
  startClient: CanvasPoint
  origin: CanvasPoint
  moved: boolean
}

const DRAFT_EDIT_REASON = 'Available once a frame is ready'
const PERSIST_DEBOUNCE_MS = 600
const DRAG_THRESHOLD_PX = 3

/**
 * Functional Design Canvas (R38.34): infinite dot-grid surface, live
 * sandboxed HTML frames, Select/Hand tools, pointer-anchored zoom, and
 * trackpad-correct pan/zoom (p3 §5/§13–§17). Interaction state is local;
 * only final frame positions, device preferences, and the canvas viewport
 * are persisted through the existing project record (§25).
 */
export function DesignCanvas({
  artifact,
  draft,
  onPersistLayout,
  initialScreenId,
  featureTitles,
  onCommitContent,
  readOnly = false,
  onAttachFrameContext,
  onFrameSelectionChange,
  onAttachElementContext,
  onElementSelectionChange,
  onElementSelectionCleared,
  onElementDeleted,
  onCanvasDeselect,
}: DesignCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  })
  const sizeRef = useRef(size)
  sizeRef.current = size

  const storedViewport = artifact.canvasState?.viewport
  const [view, setView] = useState<CanvasView | null>(() =>
    parseStoredCanvasView(
      storedViewport ? { zoom: storedViewport.zoom, pan: storedViewport.pan } : null,
    ),
  )
  const viewRef = useRef(view)
  viewRef.current = view

  const [tool, setTool] = useState<CanvasTool>('select')
  const [spacePan, setSpacePan] = useState(false)
  const panMode = tool === 'hand' || spacePan

  // R38.36 §14: a deep-linked screen (Task Inspector) wins the initial
  // selection; unresolved ids fall back to the stored selection.
  const requestedScreenId =
    initialScreenId && artifact.screens.some((screen) => screen.id === initialScreenId)
      ? initialScreenId
      : null
  const initialSelectedId = requestedScreenId ?? artifact.canvasState?.selectedScreenId ?? null
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    initialSelectedId && artifact.screens.some((screen) => screen.id === initialSelectedId)
      ? initialSelectedId
      : null,
  )
  const selectedRef = useRef(selectedId)
  selectedRef.current = selectedId

  // Local layout overrides keep drag/device commits instant while the
  // persisted record catches up; they never rewrite screen content.
  const [positionOverrides, setPositionOverrides] = useState<Record<string, CanvasPoint>>({})
  const [deviceOverrides, setDeviceOverrides] = useState<Record<string, DesignDevice>>({})

  const effectiveScreens = useMemo<DesignScreen[]>(
    () =>
      artifact.screens.map((screen) => {
        const position = positionOverrides[screen.id] ?? screen.position
        const device = deviceOverrides[screen.id] ?? screen.device
        return {
          ...screen,
          ...(position ? { position } : {}),
          ...(device ? { device } : {}),
        }
      }),
    [artifact.screens, positionOverrides, deviceOverrides],
  )

  const isDraft = draft !== undefined
  const draftFrames = draft?.frames
  // Planned frames that have no content; a ready frame is an ordinary screen.
  const plannedByScreenId = useMemo(() => {
    const planned = new Map<string, DesignPlannedFrame>()
    if (!draftFrames) return planned
    const ready = new Set(
      artifact.screens.filter((screen) => screen.html?.trim()).map((screen) => screen.id),
    )
    for (const frame of draftFrames) {
      if (!ready.has(frame.id)) planned.set(frame.id, frame)
    }
    return planned
  }, [artifact.screens, draftFrames])

  const htmlByScreenId = useMemo(() => {
    const map = new Map<string, string>()
    // Legacy screens without stored HTML rebuild from the screen list:
    // every canonical screen feeds the app-shell navigation with its real
    // destination ID (R38.43), so the fallback document is navigable.
    const navigation = buildScreenNavigation(effectiveScreens)
    for (const screen of effectiveScreens) {
      // The deterministic fallback is for legacy screens only: a frame that is
      // still being generated must not show invented content.
      if (isDraft && !screen.html?.trim()) {
        map.set(screen.id, '')
        continue
      }
      map.set(
        screen.id,
        resolveScreenHtml({
          screen,
          direction: artifact.designDirection,
          featureTitles: [screen.name],
          criteriaTitles: [],
          navigation,
        }),
      )
    }
    return map
  }, [effectiveScreens, artifact.designDirection, isDraft])
  const previewableScreens = useMemo(
    () => effectiveScreens.filter((screen) => !plannedByScreenId.has(screen.id)),
    [effectiveScreens, plannedByScreenId],
  )

  // Actual rendered size per frame (R38.35.1 Part B): responsive width ×
  // trusted full-page height (document screens) or device viewport height
  // (app-shell screens) — derived from the same canonical document.
  const displaySizes = useMemo(() => {
    const map = new Map<string, { width: number; height: number }>()
    for (const screen of effectiveScreens) {
      map.set(screen.id, resolveFrameDisplaySize(screen, htmlByScreenId.get(screen.id) ?? ''))
    }
    return map
  }, [effectiveScreens, htmlByScreenId])

  const bounds = useMemo(
    () => resolveFrameBounds(effectiveScreens, displaySizes),
    [effectiveScreens, displaySizes],
  )
  const boundsRef = useRef(bounds)
  boundsRef.current = bounds

  const [dragPositions, setDragPositions] = useState<Record<string, CanvasPoint>>({})
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [panning, setPanning] = useState(false)
  const panGestureRef = useRef<PanGesture | null>(null)
  const dragGestureRef = useRef<DragGesture | null>(null)

  const [previewSession, setPreviewSession] = useState<PrototypePreviewSession | null>(null)
  const [codeId, setCodeId] = useState<string | null>(null)
  const [designSystemOpen, setDesignSystemOpen] = useState(false)

  // ---- Direct editing (Phase 4) ----
  // Editing needs content, so a draft can be edited from its first ready frame.
  const nothingToEdit = isDraft && previewableScreens.length === 0
  const editingBlocked = readOnly || nothingToEdit
  const editingMode = tool === 'edit' && !editingBlocked
  const sessionNonce = useMemo(() => createDesignEditSessionId(), [])
  const sessionId = `${sessionNonce}:${artifact.id}:${artifact.versionId}`
  const sessionIdRef = useRef(sessionId)
  sessionIdRef.current = sessionId
  const toolRef = useRef(tool)
  toolRef.current = tool
  const editingModeRef = useRef(editingMode)
  editingModeRef.current = editingMode
  const readOnlyRef = useRef(editingBlocked)
  readOnlyRef.current = editingBlocked
  const artifactRef = useRef(artifact)
  artifactRef.current = artifact
  const iframeRefsRef = useRef(new Map<string, HTMLIFrameElement>())
  const latestHtmlRef = useRef(htmlByScreenId)
  const latestVersionRef = useRef(artifact.versionId)
  const ownNextVersionRef = useRef<string | null>(null)
  const lastArtifactVersionRef = useRef(artifact.versionId)
  const wasDraftRef = useRef(isDraft)
  const savingRef = useRef(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [elementSelection, setElementSelection] = useState<{
    screenId: string
    element: DesignEditElementInfo
  } | null>(null)
  const elementSelectionRef = useRef(elementSelection)
  elementSelectionRef.current = elementSelection
  const elementMenuRef = useRef<HTMLDivElement | null>(null)
  const [elementMenuSize, setElementMenuSize] = useState({ width: 0, height: 0 })
  const [textEditing, setTextEditing] = useState<{
    screenId: string
    elementId: string | null
    path: number[]
    label: string
  } | null>(null)
  const textEditingRef = useRef(textEditing)
  textEditingRef.current = textEditing
  const [pendingTextEdit, setPendingTextEdit] = useState<PendingTextEdit | null>(null)
  const pendingTextEditRef = useRef(pendingTextEdit)
  pendingTextEditRef.current = pendingTextEdit
  const onTextEditingChange = draft?.onTextEditingChange
  const holdsText = textEditing !== null || pendingTextEdit !== null
  useEffect(() => {
    onTextEditingChange?.(holdsText)
  }, [holdsText, onTextEditingChange])
  const [editError, setEditError] = useState<string | null>(null)
  const [undoStack, setUndoStack] = useState<DirectEditHistoryEntry[]>([])
  const undoStackRef = useRef(undoStack)
  undoStackRef.current = undoStack
  const [redoStack, setRedoStack] = useState<DirectEditHistoryEntry[]>([])
  const redoStackRef = useRef(redoStack)
  redoStackRef.current = redoStack
  const callbacksRef = useRef({
    onCommitContent,
    onAttachFrameContext,
    onFrameSelectionChange,
    onAttachElementContext,
    onElementSelectionChange,
    onElementSelectionCleared,
    onElementDeleted,
    onCanvasDeselect,
  })
  callbacksRef.current = {
    onCommitContent,
    onAttachFrameContext,
    onFrameSelectionChange,
    onAttachElementContext,
    onElementSelectionChange,
    onElementSelectionCleared,
    onElementDeleted,
    onCanvasDeselect,
  }
  const toolChangeRef = useRef<(nextTool: CanvasTool) => void>(() => {})
  const undoRef = useRef<() => void>(() => {})
  const redoRef = useRef<() => void>(() => {})
  const retryTextEditRef = useRef<() => void>(() => {})
  const discardTextEditRef = useRef<() => void>(() => {})
  const handleTextCommitMessageRef = useRef<
    (message: Extract<DesignEditMessage, { event: 'text-commit' }>, screen: DesignScreen) => void
  >(() => {})

  // Every prepared document has its own nonce, so preparing one again would
  // reload its frame and lose the text being typed in it.
  const preparedEditsRef = useRef(
    new Map<string, { html: string; sessionId: string; prepared: string }>(),
  )
  const editingHtmlByScreenId = useMemo(() => {
    const map = new Map<string, string>()
    if (!editingMode) return map
    for (const screen of previewableScreens) {
      const html = htmlByScreenId.get(screen.id) ?? ''
      const previous = preparedEditsRef.current.get(screen.id)
      const prepared =
        previous?.html === html && previous.sessionId === sessionId
          ? previous.prepared
          : prepareDesignEditingHtml({
              html,
              sessionId,
              screenId: screen.id,
              projectId: artifact.projectId,
              artifactId: artifact.id,
              versionId: artifact.versionId,
            })
      preparedEditsRef.current.set(screen.id, { html, sessionId, prepared })
      map.set(screen.id, prepared)
    }
    return map
  }, [
    editingMode,
    previewableScreens,
    htmlByScreenId,
    sessionId,
    artifact.projectId,
    artifact.id,
    artifact.versionId,
  ])

  useEffect(() => {
    if (artifact.versionId === lastArtifactVersionRef.current) return
    lastArtifactVersionRef.current = artifact.versionId
    latestVersionRef.current = artifact.versionId
    const leavesDraft = wasDraftRef.current && !isDraft
    wasDraftRef.current = isDraft
    // The accepted design continues its draft: edits made on the draft can
    // still be undone while the frames hold the content they left behind.
    const continuesDraft =
      leavesDraft &&
      [...undoStackRef.current, ...redoStackRef.current].every((entry) =>
        entry.screens.every(({ id }) => htmlByScreenId.get(id) === latestHtmlRef.current.get(id)),
      )
    if (ownNextVersionRef.current !== artifact.versionId && !continuesDraft) {
      setUndoStack([])
      setRedoStack([])
    }
    ownNextVersionRef.current = null
    setElementSelection(null)
    setTextEditing(null)
    setPendingTextEdit(null)
    setEditError(null)
  }, [artifact.versionId, htmlByScreenId, isDraft])

  // After the version effect, which compares with the content shown before.
  useEffect(() => {
    latestHtmlRef.current = new Map(htmlByScreenId)
  }, [htmlByScreenId])

  const handleIframeRef = useCallback((screenId: string, iframe: HTMLIFrameElement | null) => {
    if (iframe) {
      iframeRefsRef.current.set(screenId, iframe)
    } else if (iframeRefsRef.current.get(screenId)) {
      iframeRefsRef.current.delete(screenId)
    }
  }, [])

  const postEditCommand = useCallback(
    (screenId: string, command: string, extra?: Record<string, unknown>) => {
      const iframe = iframeRefsRef.current.get(screenId)
      const target = iframe?.contentWindow
      if (!target) return
      // A sandboxed frame cannot take focus by itself, so typing would stay in
      // the app: hand it over while the click still counts as a user gesture.
      if (command === 'begin-text') iframe.focus()
      try {
        target.postMessage(
          {
            type: DESIGN_EDIT_COMMAND_TYPE,
            sessionId: sessionIdRef.current,
            screenId,
            command,
            ...extra,
          },
          '*',
        )
      } catch {
        // The frame may be mid-navigation or detached; the next selection
        // message re-establishes the bridge state.
      }
    },
    [],
  )

  const commitPatches = useCallback(
    async (
      patches: readonly { id: string; html: string }[],
      title: string,
      source: DesignContentCommitInput['source'],
    ): Promise<DesignContentCommitResult> => {
      if (readOnlyRef.current) {
        const error = 'Historical versions are read-only.'
        setEditError(error)
        return { ok: false, error }
      }
      const persist = callbacksRef.current.onCommitContent
      if (!persist) {
        const error = "Saving design changes isn't available right now."
        setEditError(error)
        return { ok: false, error }
      }
      if (savingRef.current) {
        const error = 'Another design change is still saving. Try again in a moment.'
        setEditError(error)
        return { ok: false, error }
      }
      savingRef.current = true
      setSavingEdit(true)
      try {
        const result = await persist({
          baseVersionId: latestVersionRef.current,
          screens: patches,
          title,
          source,
        })
        if (!result.ok) {
          setEditError(result.error)
          return result
        }
        latestVersionRef.current = result.versionId
        ownNextVersionRef.current = result.versionId
        const nextMap = new Map(latestHtmlRef.current)
        for (const patch of patches) nextMap.set(patch.id, patch.html)
        latestHtmlRef.current = nextMap
        setEditError(null)
        return result
      } catch (cause) {
        const error = cause instanceof Error ? cause.message : "Couldn't save the design change."
        setEditError(error)
        return { ok: false, error }
      } finally {
        savingRef.current = false
        setSavingEdit(false)
      }
    },
    [],
  )

  const clearElementSelection = useCallback(
    (notify = true) => {
      const current = elementSelectionRef.current
      if (!current) return
      postEditCommand(current.screenId, 'clear-selection')
      elementSelectionRef.current = null
      setElementSelection(null)
      textEditingRef.current = null
      setTextEditing(null)
      if (notify) callbacksRef.current.onElementSelectionCleared?.()
    },
    [postEditCommand],
  )

  const handleToolChange = useCallback(
    (nextTool: CanvasTool) => {
      if (nextTool === 'edit' && readOnlyRef.current) return
      if (toolRef.current === 'edit' && nextTool !== 'edit') {
        const activeText = textEditingRef.current
        if (activeText) {
          // Switching tools cancels an in-progress inline text edit. Blur
          // inside the frame commits; leaving the frame (tool switch, focus
          // moving to the assistant) cancels consistently.
          postEditCommand(activeText.screenId, 'cancel-text')
          setPendingTextEdit(null)
          pendingTextEditRef.current = null
        }
        setEditError(null)
        clearElementSelection(true)
      }
      toolRef.current = nextTool
      setTool(nextTool)
    },
    [clearElementSelection, postEditCommand],
  )
  toolChangeRef.current = handleToolChange

  const handleDeleteElement = useCallback(
    async (screen: DesignScreen, element: DesignEditElementInfo) => {
      if (savingRef.current || readOnlyRef.current) return
      const baseHtml = latestHtmlRef.current.get(screen.id) ?? ''
      const target: DesignElementTarget = {
        elementId: element.elementId,
        path: element.path,
        tag: element.tag,
        signature: element.signature,
      }
      const result = deleteDesignElement(baseHtml, target)
      if (!result.ok) {
        setEditError(result.error)
        return
      }
      const before: DirectEditHistoryEntry = {
        label: `Delete ${element.label}`,
        screens: [{ id: screen.id, html: baseHtml }],
      }
      const commit = await commitPatches(
        [{ id: screen.id, html: result.html }],
        `Delete ${element.label}`,
        'manual',
      )
      if (!commit.ok) return
      setUndoStack((stack) => [...stack, before])
      setRedoStack([])
      elementSelectionRef.current = null
      setElementSelection(null)
      setTextEditing(null)
      setPendingTextEdit(null)
      callbacksRef.current.onElementDeleted?.(screen, target)
      callbacksRef.current.onElementSelectionCleared?.()
    },
    [commitPatches],
  )

  const commitTextPayload = useCallback(
    async (payload: PendingTextEdit) => {
      if (savingRef.current || readOnlyRef.current) return
      const baseHtml = latestHtmlRef.current.get(payload.screenId) ?? ''
      const patch = patchDesignElementText(baseHtml, payload.target, payload.text, {
        assignId: deriveDesignElementId(payload.screenId, payload.target),
      })
      if (!patch.ok) {
        const pending = { ...payload, error: patch.error }
        setPendingTextEdit(pending)
        pendingTextEditRef.current = pending
        setEditError(patch.error)
        postEditCommand(payload.screenId, 'text-commit-failed', { message: patch.error })
        return
      }
      const before: DirectEditHistoryEntry = {
        label: `Edit ${payload.label || 'text'}`,
        screens: [{ id: payload.screenId, html: baseHtml }],
      }
      const commit = await commitPatches(
        [{ id: payload.screenId, html: patch.html }],
        `Edit ${payload.label || 'text'}`,
        'manual',
      )
      if (!commit.ok) {
        const pending = { ...payload, error: commit.error }
        setPendingTextEdit(pending)
        pendingTextEditRef.current = pending
        postEditCommand(payload.screenId, 'text-commit-failed', { message: commit.error })
        return
      }
      setPendingTextEdit(null)
      pendingTextEditRef.current = null
      setEditError(null)
      setElementSelection(null)
      elementSelectionRef.current = null
      setTextEditing(null)
      setUndoStack((stack) => [...stack, before])
      setRedoStack([])
      callbacksRef.current.onElementSelectionCleared?.()
    },
    [commitPatches, postEditCommand],
  )

  handleTextCommitMessageRef.current = (message, _screen) => {
    void commitTextPayload({
      screenId: message.screenId,
      target: message.target,
      label: message.label,
      text: message.text,
      error: '',
    })
  }

  const handleUndo = useCallback(async () => {
    if (savingRef.current || readOnlyRef.current) return
    const entry = undoStackRef.current[undoStackRef.current.length - 1]
    if (!entry) return
    const patches = entry.screens.map((screen) => ({ id: screen.id, html: screen.html }))
    const currentBefore: DirectEditHistoryEntry = {
      label: entry.label,
      screens: patches.map((patch) => ({
        id: patch.id,
        html: latestHtmlRef.current.get(patch.id) ?? '',
      })),
    }
    const result = await commitPatches(patches, `Undo: ${entry.label}`, 'manual')
    if (!result.ok) return
    setUndoStack((stack) => stack.slice(0, -1))
    setRedoStack((stack) => [...stack, currentBefore])
    setElementSelection(null)
    setTextEditing(null)
    callbacksRef.current.onElementSelectionCleared?.()
  }, [commitPatches])
  undoRef.current = () => void handleUndo()

  const handleRedo = useCallback(async () => {
    if (savingRef.current || readOnlyRef.current) return
    const entry = redoStackRef.current[redoStackRef.current.length - 1]
    if (!entry) return
    const patches = entry.screens.map((screen) => ({ id: screen.id, html: screen.html }))
    const currentBefore: DirectEditHistoryEntry = {
      label: entry.label,
      screens: patches.map((patch) => ({
        id: patch.id,
        html: latestHtmlRef.current.get(patch.id) ?? '',
      })),
    }
    const result = await commitPatches(patches, `Redo: ${entry.label}`, 'manual')
    if (!result.ok) return
    setRedoStack((stack) => stack.slice(0, -1))
    setUndoStack((stack) => [...stack, currentBefore])
    setElementSelection(null)
    setTextEditing(null)
    callbacksRef.current.onElementSelectionCleared?.()
  }, [commitPatches])
  redoRef.current = () => void handleRedo()

  retryTextEditRef.current = () => {
    const pending = pendingTextEditRef.current
    if (!pending || savingRef.current) return
    void commitTextPayload(pending)
  }

  discardTextEditRef.current = () => {
    const pending = pendingTextEditRef.current
    if (!pending) return
    postEditCommand(pending.screenId, 'cancel-text')
    setPendingTextEdit(null)
    pendingTextEditRef.current = null
    setEditError(null)
    setTextEditing(null)
  }

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      const message = parseDesignEditMessage(event.data)
      if (!message) return
      const currentArtifact = artifactRef.current
      const iframe = iframeRefsRef.current.get(message.screenId)
      const sourceMatchesFrame = Boolean(iframe && iframe.contentWindow === event.source)
      if (
        !isTrustedDesignEditMessage({
          message,
          sessionId: sessionIdRef.current,
          projectId: currentArtifact.projectId,
          artifactId: currentArtifact.id,
          versionId: currentArtifact.versionId,
          screenId: message.screenId,
          sourceMatchesFrame,
        })
      ) {
        return
      }
      if (readOnlyRef.current) return
      const screen = currentArtifact.screens.find((candidate) => candidate.id === message.screenId)
      if (!screen) return

      if (message.event === 'select') {
        if (!editingModeRef.current) return
        selectedRef.current = message.screenId
        setSelectedId(message.screenId)
        setTextEditing(null)
        textEditingRef.current = null
        const nextSelection = { screenId: message.screenId, element: message.element }
        elementSelectionRef.current = nextSelection
        setElementSelection(nextSelection)
        callbacksRef.current.onElementSelectionChange?.(screen, message.element)
        return
      }
      if (message.event === 'rect') {
        setElementSelection((previous) => {
          if (!previous || previous.screenId !== message.screenId) return previous
          const next = {
            ...previous,
            element: { ...previous.element, rect: message.rect },
          }
          elementSelectionRef.current = next
          return next
        })
        return
      }
      if (message.event === 'clear') {
        elementSelectionRef.current = null
        setElementSelection(null)
        setTextEditing(null)
        textEditingRef.current = null
        selectedRef.current = null
        setSelectedId(null)
        callbacksRef.current.onElementSelectionCleared?.()
        callbacksRef.current.onCanvasDeselect?.()
        return
      }
      if (message.event === 'text-start') {
        const next = {
          screenId: message.screenId,
          elementId: message.element.elementId,
          path: message.element.path,
          label: message.label,
        }
        textEditingRef.current = next
        setTextEditing(next)
        setEditError(null)
        return
      }
      if (message.event === 'text-cancel') {
        setTextEditing(null)
        textEditingRef.current = null
        setPendingTextEdit(null)
        pendingTextEditRef.current = null
        setEditError(null)
        return
      }
      if (message.event === 'escape') {
        elementSelectionRef.current = null
        setElementSelection(null)
        setTextEditing(null)
        textEditingRef.current = null
        setSelectedId(null)
        callbacksRef.current.onCanvasDeselect?.()
        return
      }
      if (message.event === 'text-commit') {
        setTextEditing(null)
        textEditingRef.current = null
        handleTextCommitMessageRef.current(message, screen)
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  // ---- Canvas viewport persistence (debounced, layout-only) ----
  const persistTimerRef = useRef<number | undefined>(undefined)
  const lastPersistedRef = useRef<string>(
    JSON.stringify({
      viewport: storedViewport ?? null,
      selectedScreenId: initialSelectedId,
    }),
  )
  const persistRef = useRef(onPersistLayout)
  persistRef.current = onPersistLayout

  const flushPersist = useCallback(() => {
    const currentView = viewRef.current
    if (!currentView) return
    const payload = JSON.stringify({
      viewport: { zoom: currentView.zoom, pan: currentView.pan },
      selectedScreenId: selectedRef.current,
    })
    if (payload === lastPersistedRef.current) return
    lastPersistedRef.current = payload
    persistRef.current({
      canvasState: {
        viewport: { zoom: currentView.zoom, pan: { ...currentView.pan } },
        selectedScreenId: selectedRef.current,
      },
    })
  }, [])

  useEffect(() => {
    if (!view) return
    window.clearTimeout(persistTimerRef.current ?? undefined)
    persistTimerRef.current = window.setTimeout(flushPersist, PERSIST_DEBOUNCE_MS)
    return () => window.clearTimeout(persistTimerRef.current ?? undefined)
  }, [view, selectedId, flushPersist])

  useEffect(() => {
    return () => {
      window.clearTimeout(persistTimerRef.current ?? undefined)
      flushPersist()
    }
  }, [flushPersist])

  // ---- Measurement + initial view ----
  useLayoutEffect(() => {
    const element = containerRef.current
    if (!element) return
    const measure = () => {
      setSize({ width: element.clientWidth, height: element.clientHeight })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // R38.36.2 §7: the initial view opens at a comfortable zoom on the
  // beginning of the horizontal row — never an automatic fit-all that
  // shrinks the whole row to a sliver. Stored viewports still win
  // (initialised above); Fit all remains available on request.
  useEffect(() => {
    if (view !== null || size.width === 0 || size.height === 0) return
    setView(computeArrangeView(boundsRef.current, size, null))
  }, [view, size])

  const initialFocusAppliedRef = useRef(false)
  // R38.36 §14: focus the deep-linked screen once, after the initial fit, so
  // the requested frame wins without disturbing later user navigation.
  useEffect(() => {
    if (initialFocusAppliedRef.current || !requestedScreenId) return
    if (view === null || size.width === 0 || size.height === 0) return
    const bound = boundsRef.current.find((entry) => entry.screenId === requestedScreenId)
    if (!bound) return
    initialFocusAppliedRef.current = true
    setView(computeFocusView(bound, size))
  }, [requestedScreenId, size, view])

  // ---- Wheel: native non-passive listener (§16) ----
  useEffect(() => {
    const hostElement = containerRef.current
    if (!hostElement) return
    const element: HTMLDivElement = hostElement

    function handleWheel(event: WheelEvent) {
      if (isCanvasControlTarget(event.target)) return
      const current = viewRef.current
      if (!current) return
      const rect = element.getBoundingClientRect()
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      const kind = classifyWheelGesture(event)
      event.preventDefault()

      if (kind === 'zoom') {
        const delta =
          event.deltaMode === 0
            ? event.deltaY
            : normalizeWheelDelta(event.deltaY, event.deltaMode, rect.height)
        const factor = Math.exp(-delta * 0.0015)
        setView(zoomAtPoint(current, point, current.zoom * factor))
      } else {
        const dx = normalizeWheelDelta(event.deltaX, event.deltaMode, rect.width)
        const dy = normalizeWheelDelta(event.deltaY, event.deltaMode, rect.height)
        setView({
          zoom: current.zoom,
          pan: { x: current.pan.x - dx, y: current.pan.y - dy },
        })
      }
    }

    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => element.removeEventListener('wheel', handleWheel)
  }, [])

  // ---- Keyboard: tools + temporary Space pan (§15) ----
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isEditableTarget(event.target)) return
      if (event.code === 'Space') {
        const target = event.target
        if (
          target instanceof HTMLElement &&
          target.closest('button, a, [role="dialog"], [role="alertdialog"]')
        ) {
          return
        }
        if (!event.repeat) {
          event.preventDefault()
          setSpacePan(true)
        }
        return
      }
      const key = event.key.toLowerCase()
      if ((event.metaKey || event.ctrlKey) && !event.altKey) {
        if (key === 'z') {
          event.preventDefault()
          if (event.shiftKey) redoRef.current()
          else undoRef.current()
          return
        }
        if (key === 'y') {
          event.preventDefault()
          redoRef.current()
          return
        }
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (key === 'v') toolChangeRef.current('select')
      else if (key === 'h') toolChangeRef.current('hand')
      else if (key === 'e') {
        if (!readOnlyRef.current) toolChangeRef.current('edit')
      } else if (key === 'escape') {
        if (elementSelectionRef.current) {
          clearElementSelection()
        } else if (selectedRef.current) {
          setSelectedId(null)
          callbacksRef.current.onCanvasDeselect?.()
        }
      }
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.code === 'Space') setSpacePan(false)
    }

    function handleBlur() {
      setSpacePan(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
    }
  }, [clearElementSelection])

  // ---- Pointer gestures: pan, select, drag ----
  function capturePointer(event: ReactPointerEvent<HTMLDivElement>) {
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Capture is a robustness aid; container handlers still receive the
      // gesture stream for all pointer types that reach this surface.
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.button !== 1) return
    if (isCanvasControlTarget(event.target)) return
    const current = viewRef.current
    if (!current) return

    const startClient = { x: event.clientX, y: event.clientY }

    if (panMode || event.button === 1) {
      panGestureRef.current = { startClient, startPan: { ...current.pan } }
      setPanning(true)
      capturePointer(event)
      return
    }

    if (editingMode) {
      // Edit mode: clicks inside frames are handled by the bridge; hits that
      // reach the canvas are empty space and clear element/frame selection.
      if (elementSelectionRef.current) clearElementSelection()
      selectedRef.current = null
      setSelectedId(null)
      callbacksRef.current.onCanvasDeselect?.()
      return
    }

    const frameElement = (event.target as Element).closest?.('[data-frame-id]')
    const screenId = frameElement instanceof HTMLElement ? frameElement.dataset.frameId : undefined

    if (screenId) {
      const previousSelected = selectedRef.current
      selectedRef.current = screenId
      setSelectedId(screenId)
      if (elementSelectionRef.current) clearElementSelection()
      if (previousSelected !== screenId) {
        const screen = effectiveScreens.find((candidate) => candidate.id === screenId)
        if (screen) callbacksRef.current.onFrameSelectionChange?.(screen)
      }
      const bound = boundsRef.current.find((entry) => entry.screenId === screenId)
      if (bound) {
        dragGestureRef.current = {
          screenId,
          startClient,
          origin: { x: bound.x, y: bound.y },
          moved: false,
        }
        capturePointer(event)
      }
      return
    }

    // Empty canvas: deselect (§13).
    if (elementSelectionRef.current) clearElementSelection()
    selectedRef.current = null
    setSelectedId(null)
    callbacksRef.current.onCanvasDeselect?.()
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const panGesture = panGestureRef.current
    if (panGesture) {
      const current = viewRef.current
      if (!current) return
      setView({
        zoom: current.zoom,
        pan: {
          x: panGesture.startPan.x + (event.clientX - panGesture.startClient.x),
          y: panGesture.startPan.y + (event.clientY - panGesture.startClient.y),
        },
      })
      return
    }

    const drag = dragGestureRef.current
    const current = viewRef.current
    if (!drag || !current) return
    const delta = {
      x: event.clientX - drag.startClient.x,
      y: event.clientY - drag.startClient.y,
    }
    if (!drag.moved && Math.hypot(delta.x, delta.y) <= DRAG_THRESHOLD_PX) {
      return
    }
    drag.moved = true
    setDraggingId(drag.screenId)
    const canvasDelta = screenDeltaToCanvas(delta, current.zoom)
    setDragPositions((previous) => ({
      ...previous,
      [drag.screenId]: {
        x: drag.origin.x + canvasDelta.x,
        y: drag.origin.y + canvasDelta.y,
      },
    }))
  }

  function handlePointerEnd() {
    if (panGestureRef.current) {
      panGestureRef.current = null
      setPanning(false)
      return
    }
    const drag = dragGestureRef.current
    if (!drag) return
    dragGestureRef.current = null
    setDraggingId(null)
    if (drag.moved) {
      const finalPosition = dragPositions[drag.screenId]
      if (finalPosition) {
        setPositionOverrides((previous) => ({
          ...previous,
          [drag.screenId]: finalPosition,
        }))
        onPersistLayout({
          screens: [{ id: drag.screenId, position: finalPosition }],
        })
      }
    }
    setDragPositions({})
  }

  // ---- Zoom commands ----
  const zoomAtCenter = useCallback((nextZoom: number) => {
    const current = viewRef.current
    const currentSize = sizeRef.current
    if (!current || currentSize.width === 0) return
    setView(
      zoomAtPoint(
        current,
        { x: currentSize.width / 2, y: currentSize.height / 2 },
        clampZoom(nextZoom),
      ),
    )
  }, [])

  const applyFit = useCallback(() => {
    const currentSize = sizeRef.current
    if (currentSize.width === 0 || currentSize.height === 0) return
    setView(computeFitView(boundsRef.current, currentSize))
  }, [])

  const applyFocusToSelected = useCallback(() => {
    const currentSize = sizeRef.current
    const id = selectedRef.current
    if (!id || currentSize.width === 0 || currentSize.height === 0) return
    const bound = boundsRef.current.find((entry) => entry.screenId === id)
    if (!bound) return
    setView(computeFocusView(bound, currentSize))
  }, [])

  function focusBound(bound: FrameBounds) {
    const currentSize = sizeRef.current
    if (currentSize.width === 0 || currentSize.height === 0) return
    setView(computeFocusView(bound, currentSize))
  }

  function handleDeviceChange(screenId: string, device: DesignDevice) {
    setDeviceOverrides((previous) => ({ ...previous, [screenId]: device }))
    onPersistLayout({ screens: [{ id: screenId, device }] })
  }

  /**
   * Explicit Arrange frames (R38.35.1 §7/§11, viewport recovery
   * R38.37 §2): deterministic single-row arrangement from actual
   * display sizes, persisted layout-only (positions + viewport — no
   * content/version change; screen IDs, names, HTML and device
   * variants are untouched). The viewport is recomputed from the NEW
   * bounds in the same step — never from stale pre-arrangement state —
   * so frames can never be arranged off-screen: the selected frame
   * stays visible, otherwise the view anchors at the row beginning.
   * Manual drag stays free at all times; this is the recovery path
   * when a resize or older layout leaves frames off-screen.
   */
  const arrangeAllFrames = useCallback(() => {
    const positions = computeInitialPositions(
      effectiveScreens.map((screen) => {
        const size = displaySizes.get(screen.id) ?? resolveScreenViewport(screen)
        return { id: screen.id, width: size.width, height: size.height, groupKey: screen.name }
      }),
    )
    const overrides: Record<string, CanvasPoint> = {}
    const patch: { id: string; position: CanvasPoint }[] = []
    for (const screen of effectiveScreens) {
      const position = positions.get(screen.id)
      if (!position) continue
      overrides[screen.id] = position
      patch.push({ id: screen.id, position })
    }
    if (patch.length === 0) return
    setPositionOverrides(overrides)
    const arrangedBounds = resolveFrameBounds(effectiveScreens, displaySizes, positions)
    const nextView = computeArrangeView(arrangedBounds, sizeRef.current, selectedRef.current)
    setView(nextView)
    const canvasState = {
      viewport: { zoom: nextView.zoom, pan: { x: nextView.pan.x, y: nextView.pan.y } },
      selectedScreenId: selectedRef.current,
    }
    // The debounced viewport persist below would send the identical
    // payload once `view` changes; record it so it stays a no-op.
    lastPersistedRef.current = JSON.stringify({
      viewport: canvasState.viewport,
      selectedScreenId: canvasState.selectedScreenId,
    })
    onPersistLayout({ screens: patch, canvasState })
  }, [displaySizes, effectiveScreens, onPersistLayout])

  // One-time automatic-layout correction (R38.35.1 §7, R38.36.2 §6):
  // layouts identifiable as obsolete automatic placement — the
  // pre-R38.34 seed grid when overlapping, or the exact superseded
  // wrapped flow layout — are arranged once, layout-only. Anything
  // else is treated as intentional manual placement and is never
  // rewritten automatically; Arrange frames remains the explicit
  // recovery action for it.
  const layoutCorrectedRef = useRef(false)
  useEffect(() => {
    if (layoutCorrectedRef.current) return
    if (isLegacySeedLayout(artifact.screens)) {
      if (!hasOverlappingFrames(resolveFrameBounds(artifact.screens, displaySizes))) return
      layoutCorrectedRef.current = true
      arrangeAllFrames()
      return
    }
    // The wrapped-layout check needs measured display sizes to
    // recompute the obsolete placement exactly; wait until every
    // frame has been measured before latching the one-time check.
    if (displaySizes.size < artifact.screens.length) return
    layoutCorrectedRef.current = true
    if (isObsoleteWrappedLayout(artifact.screens, displaySizes)) {
      arrangeAllFrames()
    }
  }, [artifact.screens, arrangeAllFrames, displaySizes])

  // Deleted/unavailable frames leave no orphaned overlays (R38.36.3 §5):
  // selection, dialogs, and drag state referencing a screen that no
  // longer exists are cleared as soon as the artifact changes.
  useEffect(() => {
    const ids = new Set(artifact.screens.map((screen) => screen.id))
    if (selectedId && !ids.has(selectedId)) setSelectedId(null)
    if (previewSession && !ids.has(previewSession.activeScreenId)) setPreviewSession(null)
    if (codeId && !ids.has(codeId)) setCodeId(null)
    if (draggingId && !ids.has(draggingId)) {
      setDraggingId(null)
      setDragPositions({})
    }
    if (elementSelection && !ids.has(elementSelection.screenId)) {
      elementSelectionRef.current = null
      setElementSelection(null)
    }
    if (textEditing && !ids.has(textEditing.screenId)) {
      textEditingRef.current = null
      setTextEditing(null)
    }
  }, [
    artifact.screens,
    selectedId,
    previewSession,
    codeId,
    draggingId,
    elementSelection,
    textEditing,
  ])

  const screenById = useMemo(
    () => new Map(effectiveScreens.map((screen) => [screen.id, screen])),
    [effectiveScreens],
  )
  const codeScreen = codeId ? (screenById.get(codeId) ?? null) : null
  const currentZoom = view?.zoom ?? 1
  const selectedElementScreen = elementSelection
    ? (screenById.get(elementSelection.screenId) ?? null)
    : null
  const elementOverlay = (() => {
    if (!elementSelection || !view || !editingMode) return null
    if (size.width === 0 || size.height === 0) return null
    const baseBound = bounds.find((entry) => entry.screenId === elementSelection.screenId)
    if (!baseBound) return null
    const dragPosition = dragPositions[elementSelection.screenId]
    const bound = dragPosition ? { ...baseBound, x: dragPosition.x, y: dragPosition.y } : baseBound
    const rect = elementSelection.element.rect
    const x = view.pan.x + (bound.x + rect.left) * view.zoom
    const y = view.pan.y + (bound.y + DESIGN_FRAME_HEADER_PX + rect.top) * view.zoom
    const width = Math.max(2, rect.width * view.zoom)
    const height = Math.max(2, rect.height * view.zoom)
    const margin = 8
    const fallbackMenuWidth = elementSelection.element.textEditable ? 296 : 208
    const measuredWidth = elementMenuSize.width > 0 ? elementMenuSize.width : fallbackMenuWidth
    const menuWidth = Math.min(measuredWidth, Math.max(0, size.width - margin * 2))
    const menuHeight = elementMenuSize.height > 0 ? elementMenuSize.height : 42
    const maxLeft = Math.max(margin, size.width - menuWidth - margin)
    let left = x
    if (left + menuWidth > size.width - margin) {
      left = Math.max(margin, x + width - menuWidth)
    }
    left = Math.min(Math.max(margin, left), maxLeft)
    const maxTop = Math.max(margin, size.height - menuHeight - margin)
    const belowTop = y + height + 6
    const aboveTop = y - menuHeight - 6
    const preferredTop = belowTop + menuHeight <= size.height - margin ? belowTop : aboveTop
    const top = Math.min(Math.max(margin, preferredTop), maxTop)
    return {
      x,
      y,
      width,
      height,
      left,
      top,
      maxWidth: Math.max(0, size.width - margin * 2),
    }
  })()
  const showElementMenu = Boolean(editingMode && elementSelection && !textEditing)
  useLayoutEffect(() => {
    if (!showElementMenu) return
    const menu = elementMenuRef.current
    if (!menu) return
    const measured = { width: menu.offsetWidth, height: menu.offsetHeight }
    if (measured.width <= 0 && measured.height <= 0) return
    setElementMenuSize((previous) =>
      previous.width === measured.width && previous.height === measured.height
        ? previous
        : measured,
    )
  }, [
    showElementMenu,
    elementSelection?.screenId,
    elementSelection?.element.elementId,
    elementSelection?.element.signature,
    elementSelection?.element.textEditable,
  ])
  const directEditErrorMessage = pendingTextEdit?.error ?? editError

  const startPreview = useCallback((screenId: string) => {
    setPreviewSession({
      sessionId: createPrototypeSessionId(),
      initialScreenId: screenId,
      activeScreenId: screenId,
    })
  }, [])

  const navigatePreview = useCallback((screenId: string) => {
    setPreviewSession((current) =>
      current && current.activeScreenId !== screenId
        ? { ...current, activeScreenId: screenId }
        : current,
    )
  }, [])

  return (
    <div
      ref={containerRef}
      data-testid="design-canvas"
      data-tool-mode={panMode ? 'pan' : tool}
      className={`feature-canvas-surface relative h-full w-full overflow-hidden ${
        panMode ? (panning ? 'cursor-grabbing' : 'cursor-grab') : ''
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      <AdaptiveGridBackground
        viewport={view ? { x: view.pan.x, y: view.pan.y, zoom: view.zoom } : null}
      />

      <div
        className="absolute top-0 left-0 origin-top-left"
        style={
          view
            ? {
                transform: `translate(${view.pan.x}px, ${view.pan.y}px) scale(${view.zoom})`,
              }
            : undefined
        }
      >
        {bounds.map((bound) => {
          const screen = screenById.get(bound.screenId)
          if (!screen) return null
          const dragPosition = dragPositions[bound.screenId]
          const renderedBound: FrameBounds = dragPosition
            ? { ...bound, x: dragPosition.x, y: dragPosition.y }
            : bound
          // While an element is being edited, only that element is outlined;
          // the parent frame outline and frame toolbar step aside.
          const elementOwnsSelection = editingMode && elementSelection?.screenId === bound.screenId
          const selected = selectedId === bound.screenId && !elementOwnsSelection
          return (
            <DesignFrame
              key={bound.screenId}
              screen={screen}
              bounds={renderedBound}
              html={htmlByScreenId.get(bound.screenId) ?? ''}
              generation={plannedByScreenId.get(bound.screenId)?.status}
              selected={selected}
              dragging={draggingId === bound.screenId}
              panMode={panMode}
              editing={editingMode}
              editingHtml={editingMode ? editingHtmlByScreenId.get(bound.screenId) : undefined}
              onIframeRef={handleIframeRef}
            />
          )
        })}
      </div>

      {/* Screen-space frame overlays (R38.36.3 §5): header (device icon +
          screen name, no dimension labels §4) and the selected frame's
          toolbar live OUTSIDE the scaled layer, projected from each
          frame's rendered bounds so they follow pan/zoom/drag exactly
          and disappear when their frame leaves the viewport. */}
      {view ? (
        <div className="pointer-events-none absolute inset-0 z-10">
          {bounds.map((bound) => {
            const screen = screenById.get(bound.screenId)
            if (!screen) return null
            const dragPosition = dragPositions[bound.screenId]
            const renderedBound: FrameBounds = dragPosition
              ? { ...bound, x: dragPosition.x, y: dragPosition.y }
              : bound
            const elementOwnsSelection =
              editingMode && elementSelection?.screenId === bound.screenId
            const selected = selectedId === bound.screenId && !elementOwnsSelection
            const planned = plannedByScreenId.get(bound.screenId)
            return (
              <DesignFrameScreenOverlay
                key={bound.screenId}
                screen={screen}
                bound={renderedBound}
                view={view}
                viewportSize={size}
                selected={selected}
                panMode={panMode}
                headerScale={headerScaleForZoom(view.zoom)}
                onSelectRequest={() => {
                  selectedRef.current = bound.screenId
                  setSelectedId(bound.screenId)
                  if (elementSelectionRef.current) clearElementSelection(false)
                  if (!readOnlyRef.current) {
                    callbacksRef.current.onAttachFrameContext?.(screen)
                  }
                }}
                planned={planned}
                retryBlocked={draft?.active}
                onRetryFrame={draft?.onRetryFrame}
                toolbar={
                  <FrameToolbar
                    screenName={screen.name}
                    onPreview={planned ? undefined : () => startPreview(bound.screenId)}
                    onCode={planned ? undefined : () => setCodeId(bound.screenId)}
                    onFocus={() => focusBound(renderedBound)}
                  />
                }
              />
            )
          })}
        </div>
      ) : null}

      {/* Element selection outline and compact contextual actions. Both are
          projected through the live canvas transform so zoom/pan and iframe
          scroll updates stay aligned with the real element. */}
      {elementOverlay && elementSelection && selectedElementScreen ? (
        <div className="pointer-events-none absolute inset-0 z-30">
          <div
            data-testid="design-element-outline"
            aria-hidden="true"
            className="absolute rounded-[2px] border-2 border-accent shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-surface)_70%,transparent)]"
            style={{
              left: elementOverlay.x,
              top: elementOverlay.y,
              width: elementOverlay.width,
              height: elementOverlay.height,
            }}
          />
          {!textEditing ? (
            <div
              ref={elementMenuRef}
              role="menu"
              aria-label={`Element actions for ${elementSelection.element.label}`}
              data-testid="design-element-menu"
              data-selected-element-id={elementSelection.element.elementId ?? ''}
              className="pointer-events-auto absolute flex max-w-full flex-wrap items-center gap-0.5 rounded-[9px] border border-border bg-canvas-surface p-1 shadow-[var(--shadow-composer)]"
              style={{
                left: elementOverlay.left,
                top: elementOverlay.top,
                maxWidth: elementOverlay.maxWidth,
              }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                role="menuitem"
                className="inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
                onClick={() => {
                  const current = elementSelectionRef.current
                  if (!current) return
                  const screen = screenById.get(current.screenId) ?? selectedElementScreen
                  callbacksRef.current.onAttachElementContext?.(screen, current.element)
                }}
              >
                <MessageSquare className="size-3.5" aria-hidden="true" />
                Edit with AI
              </button>
              {elementSelection.element.textEditable ? (
                <button
                  type="button"
                  role="menuitem"
                  className="inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
                  onClick={() => postEditCommand(elementSelection.screenId, 'begin-text')}
                >
                  <PenLine className="size-3.5" aria-hidden="true" />
                  Edit text
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                disabled={savingEdit}
                className="inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[12px] font-medium text-danger-text transition-colors hover:bg-danger-soft/40 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40"
                onClick={() =>
                  void handleDeleteElement(selectedElementScreen, elementSelection.element)
                }
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Delete
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {directEditErrorMessage ? (
        <div
          role="alert"
          className="pointer-events-auto absolute top-4 left-1/2 z-40 flex max-w-[min(520px,calc(100%-2rem))] -translate-x-1/2 items-center gap-2 rounded-[9px] border border-danger/35 bg-danger-soft/30 px-3 py-2 text-[12px] text-foreground shadow-[var(--shadow-composer)]"
        >
          <span className="min-w-0">{directEditErrorMessage}</span>
          {pendingTextEdit ? (
            <span className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={savingEdit}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => retryTextEditRef.current()}
                className="rounded-[6px] border border-border px-2 py-1 text-[11px] font-medium text-foreground hover:bg-surface-hover disabled:opacity-40"
              >
                Retry
              </button>
              <button
                type="button"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => discardTextEditRef.current()}
                className="rounded-[6px] px-2 py-1 text-[11px] font-medium text-foreground-secondary hover:text-foreground"
              >
                Discard
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setEditError(null)}
              className="shrink-0 rounded-[6px] px-2 py-1 text-[11px] font-medium text-foreground-secondary hover:text-foreground"
            >
              Dismiss
            </button>
          )}
        </div>
      ) : null}

      {/* Unified floating canvas toolbar (Select/Hand/Edit, zoom, devices,
          Arrange) at the same bottom-centre position as the Features Map. */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 w-max max-w-[calc(100%-24px)] -translate-x-1/2">
        <div className="pointer-events-auto" onPointerDown={(event) => event.stopPropagation()}>
          <CanvasToolbar
            ariaLabel="Design canvas tools"
            toolMode={tool === 'hand' || panMode ? 'pan' : 'select'}
            onToolModeChange={(mode) => handleToolChange(mode === 'pan' ? 'hand' : 'select')}
            editActive={tool === 'edit'}
            onEditTool={readOnly ? undefined : () => handleToolChange('edit')}
            editDisabledReason={nothingToEdit ? DRAFT_EDIT_REASON : undefined}
            onArrangeFrames={arrangeAllFrames}
            zoom={currentZoom}
            minZoom={DESIGN_CANVAS_MIN_ZOOM}
            maxZoom={DESIGN_CANVAS_MAX_ZOOM}
            hasSelection={selectedId !== null}
            deviceControls
            selectedDevice={
              selectedId
                ? (() => {
                    const screen = screenById.get(selectedId)
                    if (!screen) return null
                    return screen.device ?? deviceForViewport(resolveScreenViewport(screen))
                  })()
                : null
            }
            onDeviceChange={(device) => {
              const id = selectedRef.current
              if (id) handleDeviceChange(id, device)
            }}
            onZoomIn={() => zoomAtCenter(currentZoom + 0.15)}
            onZoomOut={() => zoomAtCenter(currentZoom - 0.15)}
            onSelectZoomPreset={(preset) => zoomAtCenter(preset)}
            onFitToView={applyFit}
            onZoomToSelection={applyFocusToSelected}
          />
        </div>
      </div>

      {/* Design system reference (R38.35.2): labeled secondary control in the
          stationary canvas overlay; opens the visual design-system popover. */}
      <div className="pointer-events-none absolute top-4 right-4 z-20">
        <div
          className="pointer-events-auto flex items-center gap-2"
          onPointerDown={(event) => event.stopPropagation()}
        >
          {editingMode ? (
            <div
              role="group"
              aria-label="Design edit history"
              className="flex items-center gap-0.5 rounded-[10px] border border-border bg-canvas-surface p-1 shadow-[var(--shadow-composer)]"
            >
              <button
                type="button"
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
                disabled={undoStack.length === 0 || savingEdit}
                onClick={() => undoRef.current()}
                className="inline-flex size-8 items-center justify-center rounded-[7px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-40"
              >
                <Undo2 className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Redo"
                title="Redo (Ctrl+Shift+Z)"
                disabled={redoStack.length === 0 || savingEdit}
                onClick={() => redoRef.current()}
                className="inline-flex size-8 items-center justify-center rounded-[7px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-40"
              >
                <Redo2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
          <Popover open={designSystemOpen} onOpenChange={setDesignSystemOpen}>
            <PopoverTrigger
              type="button"
              aria-label="Design system"
              className={getButtonClassName({ variant: 'secondary', size: 'sm' })}
            >
              <Palette className="size-4" aria-hidden="true" />
              Design system
              <ChevronDown
                className={`size-3.5 shrink-0 text-foreground-muted transition-transform ${designSystemOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="end"
              sideOffset={8}
              onPointerDown={(event) => event.stopPropagation()}
              className="w-[320px] max-w-[calc(100vw-2rem)] p-4"
            >
              <DesignSystemPanel direction={artifact.designDirection} />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <DesignFramePreviewDialog
        session={previewSession}
        screens={previewableScreens}
        htmlByScreenId={htmlByScreenId}
        featureTitles={featureTitles}
        onNavigate={navigatePreview}
        onClose={() => setPreviewSession(null)}
      />
      <DesignFrameCodeDialog
        screen={codeScreen}
        html={codeScreen ? (htmlByScreenId.get(codeScreen.id) ?? '') : ''}
        onClose={() => setCodeId(null)}
      />
    </div>
  )
}

/**
 * Human-facing names for recorded design-system presets. Internal preset ids
 * (e.g. `web-app-default`) are never rendered to users (R38.35.2 §1).
 */
const PRESET_DISPLAY_NAMES: Record<string, string> = {
  'web-app-default': 'Web App',
  'mobile-app-default': 'Mobile App',
  'cross-platform-default': 'Cross-Platform',
  'app-default': 'App',
  'commerce-warm': 'Commerce',
  'booking-calm': 'Booking',
  editorial: 'Editorial',
  'finance-steady': 'Finance',
}

function humanizeIdentifier(identifier: string): string {
  const words = identifier
    .replace(/[-_]+/g, ' ')
    .split(' ')
    .map((word) => word.trim())
    .filter((word) => word.length > 0 && word.toLowerCase() !== 'default')
  if (words.length === 0) return 'Design system'
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

function designSystemDisplayName(presetId: string): string {
  return PRESET_DISPLAY_NAMES[presetId] ?? humanizeIdentifier(presetId)
}

/**
 * User-facing source presentation for the recorded direction (§9/§10):
 * never misrepresent an automatically resolved direction as a selected
 * preset, and never render internal preset/template ids raw.
 */
function designSystemSourcePresentation(direction: ProjectDesignDirection): {
  name: string
  caption: string
} {
  if (direction.websiteTemplate) {
    return { name: humanizeIdentifier(direction.websiteTemplate), caption: 'Website reference' }
  }
  if (direction.source === 'deterministic-default') {
    return { name: 'Automatic', caption: 'Project visual direction' }
  }
  return { name: designSystemDisplayName(direction.designSystemPreset), caption: 'Design system' }
}

function DesignSystemPanel({ direction }: { direction: ProjectDesignDirection }) {
  const sourcePresentation = designSystemSourcePresentation(direction)
  const { colorPalette, typography, tokens } = direction
  const fontFamily = typography.fallback
    ? `'${typography.primary}', ${typography.fallback}`
    : `'${typography.primary}', sans-serif`
  const radiusToken = tokens.radius ?? ''
  const radius = /^\d+(\.\d+)?(px|rem|%)$/.test(radiusToken) ? radiusToken : '8px'
  const baseSizeToken = tokens['font-size-base'] ?? ''
  const baseFontSize = /^\d+(\.\d+)?px$/.test(baseSizeToken) ? baseSizeToken : undefined
  const paletteRoles = [
    ['Primary', colorPalette.primary],
    ['Background', colorPalette.background],
    ['Surface', colorPalette.surface],
    ['Text', colorPalette.onSurface],
  ] as const
  const lineColor = `color-mix(in srgb, ${colorPalette.onSurface} 14%, ${colorPalette.surface})`

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[14px] font-semibold text-foreground">Design system</h2>
        <p className="mt-2 text-[15px] leading-5 font-semibold text-foreground">
          {sourcePresentation.name}
        </p>
        <p className="mt-0.5 text-[12px] leading-4 text-foreground-secondary">
          {sourcePresentation.caption}
        </p>
      </div>

      <div className="border-t border-border" aria-hidden="true" />

      <section aria-label="Typography">
        <h3 className="text-[12px] font-medium text-foreground-secondary">Typography</h3>
        <p
          aria-hidden="true"
          className="mt-2 text-[34px] leading-none text-foreground"
          style={{ fontFamily }}
        >
          Aa
        </p>
        <p className="mt-1.5 text-[13px] font-medium text-foreground">{typography.primary}</p>
      </section>

      <div className="border-t border-border" aria-hidden="true" />

      <section aria-label="Color palette">
        <h3 className="text-[12px] font-medium text-foreground-secondary">Color palette</h3>
        <ul className="mt-2 grid grid-cols-4 gap-2">
          {paletteRoles.map(([label, value]) => (
            <li key={label}>
              <span
                aria-hidden="true"
                className="block h-9 rounded-[6px] border border-border"
                style={{ backgroundColor: value }}
              />
              <span className="mt-1 block text-center text-[11px] leading-4 text-foreground-secondary">
                {label}
              </span>
              <span className="block text-center text-[11px] leading-4 text-foreground-muted">
                {value}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="border-t border-border" aria-hidden="true" />

      <section aria-label="Components">
        <h3 className="text-[12px] font-medium text-foreground-secondary">Components</h3>
        <div className="mt-2 flex items-center gap-2">
          <span
            className="inline-flex items-center px-3 py-1.5 text-[13px] leading-4 font-semibold"
            style={{
              fontFamily,
              backgroundColor: colorPalette.primary,
              color: '#ffffff',
              borderRadius: radius,
            }}
          >
            Primary
          </span>
          <span
            className="inline-flex items-center px-3 py-1.5 text-[13px] leading-4 font-semibold"
            style={{
              fontFamily,
              backgroundColor: colorPalette.surface,
              color: colorPalette.onSurface,
              border: `1px solid ${lineColor}`,
              borderRadius: radius,
            }}
          >
            Secondary
          </span>
        </div>
        <div
          aria-hidden="true"
          className="mt-2 px-3 py-2 text-[13px] leading-4"
          style={{
            fontFamily,
            fontSize: baseFontSize,
            backgroundColor: colorPalette.surface,
            color: `color-mix(in srgb, ${colorPalette.onSurface} 55%, ${colorPalette.surface})`,
            border: `1px solid ${lineColor}`,
            borderRadius: radius,
          }}
        >
          Input field
        </div>
      </section>
    </div>
  )
}
