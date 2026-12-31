import {
  ArrowDown,
  ArrowUp,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  CreditCard,
  Database,
  FileText,
  Gauge,
  House,
  Image,
  ListChecks,
  ListFilter,
  MessageSquare,
  PanelLeftClose,
  PanelsTopLeft,
  Pencil,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Square,
  Type,
  Users,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { BrandMark } from '@/components/shared/brand-mark'
import { ARTIFACT_DISPLAY_LABELS } from '@/lib/artifact-display'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type {
  ProjectAssistantArtifactTarget,
  ProjectAssistantConversation,
  ProjectAssistantGenerationStatus,
  ProjectAssistantMessage,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'
import { ASSISTANT_MAX_INSTRUCTION_LENGTH } from '@/schemas/ai'
import type { ContextualShortcut } from '@/features/project-assistant/domain/contextual-shortcuts'
import {
  formatConversationLastActivity,
  resolveConversationTitle,
  sortConversationsByActivity,
} from '@/features/project-assistant/domain/conversation-title'
import type { ProjectAssistantFailure } from '@/features/project-assistant/project-assistant-provider'
import type { ProjectAssistantProposalView } from '@/features/project-assistant/domain/proposals'
import { resolveProjectAssistantGenerationKind } from '@/features/project-assistant/domain/project-assistant'
import { Link } from '@tanstack/react-router'
import { retryGeneration } from '@/features/generation/generation-manager'
import {
  GENERATION_SOURCES,
  resolveGenerationFailureAction,
} from '@/features/generation/domain/generation-failure'
import { UsageLimitAction } from '@/features/billing/components/usage-limit-action'
import { useLiveGenerationAnswer } from '@/features/generation/generation-workflow'
import { AiAnswer, type AiAnswerStatus } from './ai-answer'
import { GeneratedArtifactCard } from './generated-artifact-card'
import {
  COMPOSER_TEXTAREA_MAX_HEIGHT,
  COMPOSER_TEXTAREA_MIN_HEIGHT,
  resizeComposerTextarea,
  resolveComposerMaxHeight,
} from './composer-autosize'

const SHORTCUT_ICONS: Record<ContextualShortcut['icon'], LucideIcon> = {
  add: Plus,
  edit: Pencil,
  flow: Workflow,
  content: FileText,
  search: Search,
  filter: ListFilter,
  notification: Bell,
  security: ShieldCheck,
  performance: Gauge,
  media: Image,
  people: Users,
  payment: CreditCard,
  schedule: CalendarDays,
  data: Database,
  settings: Settings2,
}

function composerPlaceholder(target: ProjectAssistantArtifactTarget): string {
  if (target === 'prd') return 'Ask about the Spec...'
  if (target === 'ac') return 'Ask about acceptance criteria...'
  if (target === 'design') return 'Describe a design change...'
  return 'Ask about the build plan...'
}

function contextChipLabel(
  context: SelectedProjectAssistantContext | null,
  contextLabel: string | null | undefined,
): string {
  const cleaned = (contextLabel ?? '')
    .replace(/^Selected(?:\s+[^:·]+)?\s*[:·]\s*/i, '')
    .replace(/^Selected\s+/i, '')
    .replace(/^frame\s*:\s*/i, '')
    .trim()
  if (cleaned) {
    const segments = cleaned.split('·').map((segment) => segment.trim())
    return segments[segments.length - 1] || cleaned
  }
  if (!context) return 'Context'
  if (context.target === 'prd') return context.context.sectionTitle
  if (context.target === 'ac') return context.context.title
  if (context.target === 'design') {
    return context.context.scope === 'element'
      ? context.context.elementLabel || context.context.screenName
      : context.context.screenName
  }
  return context.context.selectedTaskIds[0] ?? 'Task'
}

const TEXT_ELEMENT_KINDS: Record<string, true> = {
  heading: true,
  paragraph: true,
  button: true,
  link: true,
  label: true,
  input: true,
}

function contextChipIcon(context: SelectedProjectAssistantContext, className: string) {
  if (context.target === 'prd') {
    return <FileText className={className} aria-hidden="true" />
  }
  if (context.target === 'ac') {
    return <ListChecks className={className} aria-hidden="true" />
  }
  if (context.target === 'design') {
    if (context.context.scope === 'frame') {
      return <House className={className} aria-hidden="true" />
    }
    const kind = context.context.elementKind
    if (!kind || TEXT_ELEMENT_KINDS[kind]) {
      return <Type className={className} aria-hidden="true" />
    }
    return <PanelsTopLeft className={className} aria-hidden="true" />
  }
  return <Workflow className={className} aria-hidden="true" />
}

export interface ProjectAssistantPanelProps {
  conversation: ProjectAssistantConversation | null
  conversations: ProjectAssistantConversation[]
  target: ProjectAssistantArtifactTarget
  availableTargets: Record<ProjectAssistantArtifactTarget, boolean>
  draft: string
  isGenerating: boolean
  /** Artifact whose generation can be stopped from the composer. */
  generatingArtifact?: ProjectAssistantArtifactTarget | null
  onStopArtifact?: (target: ProjectAssistantArtifactTarget) => void
  error: ProjectAssistantFailure | null
  proposalViews: Record<string, ProjectAssistantProposalView>
  selectedContext: SelectedProjectAssistantContext | null
  projectId?: string
  projectName?: string
  onOpenArtifact?: (target: ProjectAssistantArtifactTarget) => void
  contextLabel?: string | null
  contextualActions?: Array<{ label: string; action: string; prompt: string }>
  shortcuts?: ContextualShortcut[]
  onDraftChange: (value: string) => void
  onTargetChange?: (target: ProjectAssistantArtifactTarget) => void
  onSubmit: (
    message: string,
    options: {
      target: ProjectAssistantArtifactTarget
      context?: SelectedProjectAssistantContext | null
      contextualAction?: string
      quickAction?: string
      keepTarget?: boolean
    },
  ) => void
  onClose: () => void
  onNewConversation: () => void
  onSelectConversation: (conversationId: string) => void
  onStop: () => void
  onRetry: () => void
  onDismissError: () => void
  onApplyProposal: (proposalId: string) => void
  onDiscardProposal: (proposalId: string) => void
  onReviewProposal: (proposalId: string, target: ProjectAssistantArtifactTarget) => void
  onClearContext: () => void
}

export function ProjectAssistantPanel({
  conversation,
  conversations,
  target,
  availableTargets,
  draft,
  isGenerating,
  generatingArtifact = null,
  onStopArtifact,
  error,
  proposalViews,
  selectedContext,
  projectId,
  projectName,
  onOpenArtifact,
  contextLabel,
  contextualActions = [],
  shortcuts = [],
  onDraftChange,
  onSubmit,
  onClose,
  onNewConversation,
  onSelectConversation,
  onStop,
  onRetry,
  onDismissError,
  onApplyProposal,
  onDiscardProposal,
  onReviewProposal,
  onClearContext,
}: ProjectAssistantPanelProps) {
  const panelRef = useRef<HTMLElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const messageAreaRef = useRef<HTMLDivElement>(null)
  const followsOutputRef = useRef(true)
  const contentRef = useRef<HTMLDivElement>(null)
  const lastScrollTopRef = useRef(0)
  const liveOutputRef = useRef(false)
  const previousMessageCountRef = useRef(0)
  const [showScrollButton, setShowScrollButton] = useState(false)

  const hasMessages = Boolean(conversation?.messages.length)
  const contextKey = selectedContext ? contextChipLabel(selectedContext, contextLabel) : null
  const insertedShortcutRef = useRef<ContextualShortcut | null>(null)
  const previousContextRef = useRef<SelectedProjectAssistantContext | null>(null)
  const showShortcuts = shortcuts.length > 0 && draft.trim().length === 0 && !isGenerating

  // One Stop control serves both kinds of work; the reply the user is waiting
  // for in this conversation takes precedence over the artifact.
  const stoppableArtifact = !isGenerating && onStopArtifact ? generatingArtifact : null
  const canStop = isGenerating || stoppableArtifact !== null
  liveOutputRef.current = canStop
  const canCompose = !canStop || (stoppableArtifact !== null && draft.trim().length > 0)
  const overLimit = Math.max(0, draft.trim().length - ASSISTANT_MAX_INSTRUCTION_LENGTH)

  const sortedConversations = useMemo(
    () => sortConversationsByActivity(conversations),
    [conversations],
  )

  useLayoutEffect(() => {
    const area = messageAreaRef.current
    if (!area || !conversation) return
    const messages = conversation.messages
    const hasNewMessage = messages.length > previousMessageCountRef.current
    const lastMessage = messages[messages.length - 1]
    if (hasNewMessage && lastMessage?.role === 'user') {
      followsOutputRef.current = true
    }
    previousMessageCountRef.current = messages.length
    if (followsOutputRef.current) {
      area.scrollTop = area.scrollHeight
      setShowScrollButton(false)
    } else {
      setShowScrollButton(area.scrollHeight - area.scrollTop - area.clientHeight > 32)
    }
  }, [conversation, conversation?.messages, isGenerating, proposalViews])

  useEffect(() => {
    const area = messageAreaRef.current
    if (!area || typeof ResizeObserver === 'undefined') return
    // The area shrinks when suggestions or the composer grow; the content grows
    // by itself while a reply or an artifact is being written.
    const observer = new ResizeObserver((entries) => {
      if (!followsOutputRef.current) return
      if (liveOutputRef.current || entries.some((entry) => entry.target === area)) {
        area.scrollTop = area.scrollHeight
      }
    })
    observer.observe(area)
    if (contentRef.current) observer.observe(contentRef.current)
    return () => observer.disconnect()
  }, [])

  const resizeComposer = useCallback(() => {
    // The assistant panel height drives the responsive cap; before the first
    // measurement the normal 240px cap applies.
    resizeComposerTextarea(
      textareaRef.current,
      resolveComposerMaxHeight(panelRef.current?.clientHeight ?? 0),
    )
  }, [])

  useLayoutEffect(() => {
    resizeComposer()
  }, [draft, resizeComposer])

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel || typeof ResizeObserver === 'undefined') {
      return
    }
    // The panel resizes when the sidebar or the viewport changes, which changes
    // both the wrapping width and the responsive maximum height.
    const observer = new ResizeObserver(() => resizeComposer())
    observer.observe(panel)
    return () => observer.disconnect()
  }, [resizeComposer])

  function focusComposerAtEnd() {
    window.setTimeout(() => {
      const textarea = textareaRef.current
      if (!textarea) return
      textarea.focus()
      textarea.setSelectionRange(textarea.value.length, textarea.value.length)
    }, 0)
  }

  useEffect(() => {
    const previous = previousContextRef.current
    previousContextRef.current = selectedContext
    if (selectedContext && selectedContext !== previous) {
      focusComposerAtEnd()
    }
  }, [selectedContext])

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      return
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (isGenerating) {
        onStop()
      } else if (draft.trim()) {
        submitDraft()
      }
    }
  }

  function handleComposerClick(event: MouseEvent<HTMLDivElement>) {
    const clicked = event.target
    if (!(clicked instanceof HTMLElement) || clicked.closest('button')) return
    if (clicked instanceof HTMLTextAreaElement) return
    textareaRef.current?.focus()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isGenerating) {
      onStop()
      return
    }
    submitDraft()
  }

  function submitDraft() {
    const message = draft.trim()
    if (!message || overLimit > 0) return
    const inserted = insertedShortcutRef.current
    // A suggestion belongs to its artifact whatever its wording mentions. Once
    // it was edited, the wording decides like for any other message.
    const keepTarget = inserted?.prompt === message && inserted.target === target
    onSubmit(message, { target, context: selectedContext, ...(keepTarget ? { keepTarget } : {}) })
  }

  function runShortcut(shortcut: ContextualShortcut) {
    if (draft.trim() || isGenerating) return
    // Shortcuts are editable starting points, not instant requests. Put the
    // prompt in the composer so the user can review and edit it before sending.
    insertedShortcutRef.current = shortcut
    onDraftChange(shortcut.prompt)
    const textarea = textareaRef.current
    textarea?.focus()
    window.requestAnimationFrame(() => {
      const current = textareaRef.current
      if (!current) return
      current.focus()
      const end = current.value.length
      current.setSelectionRange(end, end)
    })
  }

  function handleScroll() {
    const area = messageAreaRef.current
    if (!area) return
    const atBottom = area.scrollHeight - area.scrollTop - area.clientHeight <= 32
    // Growing output fires scroll events too; only moving up stops following.
    const movedUp = area.scrollTop < lastScrollTopRef.current
    lastScrollTopRef.current = area.scrollTop
    if (atBottom) followsOutputRef.current = true
    else if (movedUp) followsOutputRef.current = false
    setShowScrollButton(!followsOutputRef.current && area.scrollHeight > area.clientHeight)
  }

  return (
    <aside
      ref={panelRef}
      aria-label="AI assistant"
      className="relative flex h-full min-h-0 flex-col bg-surface text-foreground"
      data-testid="project-assistant-panel"
    >
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3.5">
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex min-w-0 items-center gap-1.5 rounded-[5px] text-left text-[15px] leading-[22px] font-medium text-foreground focus-visible:outline-2 focus-visible:outline-accent">
            <span className="truncate">AI assistant</span>
            {conversations.length > 1 ? (
              <ChevronDown className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
            ) : null}
          </DropdownMenuTrigger>
          {conversations.length > 1 ? (
            <DropdownMenuContent
              align="start"
              sideOffset={8}
              className="flex max-h-[380px] w-[300px] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-[12px] p-2"
            >
              <div className="px-3 pt-1.5 pb-2 text-[13px] leading-[18px] font-medium text-foreground-secondary">
                Conversations
              </div>
              <div className="conversation-menu-scroll flex min-h-0 flex-1 flex-col gap-1 overflow-x-hidden overflow-y-auto">
                {sortedConversations.map((item) => {
                  const isActive = item.id === conversation?.id
                  const title = resolveConversationTitle(item)
                  return (
                    <DropdownMenuItem
                      key={item.id}
                      aria-current={isActive ? true : undefined}
                      onClick={() => onSelectConversation(item.id)}
                      className={`!h-auto !items-start !gap-2.5 !px-3 min-h-[52px] rounded-[8px] py-2.5 ${isActive ? 'bg-surface-selected' : ''}`}
                    >
                      <MessageSquare
                        className="mt-[3px] size-4 shrink-0 text-foreground-secondary"
                        aria-hidden="true"
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                        <span
                          title={title}
                          className={`line-clamp-2 text-[14px] leading-[20px] break-words ${isActive ? 'font-medium' : 'font-normal'} text-foreground`}
                        >
                          {title}
                        </span>
                        <span className="text-[12px] leading-[16px] text-foreground-muted">
                          {formatConversationLastActivity(item.updatedAt || item.createdAt)}
                        </span>
                      </span>
                      {isActive ? (
                        <Check
                          className="mt-[3px] size-4 shrink-0 text-foreground"
                          aria-hidden="true"
                        />
                      ) : null}
                    </DropdownMenuItem>
                  )
                })}
              </div>
              <DropdownMenuSeparator className="my-2 shrink-0" />
              <DropdownMenuItem
                onClick={onNewConversation}
                className="!h-auto !gap-2.5 !px-3 items-center rounded-[8px] py-2.5"
              >
                <Plus className="size-4 shrink-0 text-foreground-secondary" aria-hidden="true" />
                <span className="text-[14px] leading-[20px] font-medium">New chat</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          ) : null}
        </DropdownMenu>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="New conversation"
            onClick={onNewConversation}
            className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Close assistant sidebar"
            title="Close assistant sidebar"
            onClick={onClose}
            className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        ref={messageAreaRef}
        onScroll={handleScroll}
        className="assistant-conversation-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3.5"
        data-testid="project-assistant-conversation"
      >
        {!hasMessages && !isGenerating ? (
          <div
            data-testid="project-assistant-empty-state"
            className="flex min-h-full flex-col justify-center gap-3 py-6"
          >
            <div className="text-center">
              <div className="mx-auto inline-flex items-center justify-center">
                <BrandMark size={40} />
              </div>
              <h3 className="mt-4 text-[17px] leading-[24px] font-[550] text-foreground">
                {emptyStateTitle(target)}
              </h3>
              <p className="mx-auto mt-1.5 max-w-[240px] text-[13px] leading-[20px] text-foreground-secondary">
                {emptyStateDescription(target)}
              </p>
            </div>
          </div>
        ) : null}

        <div ref={contentRef} className="space-y-4">
          {conversation?.messages.map((message) => (
            <AssistantMessage
              key={message.id}
              message={message}
              proposal={message.proposalId ? proposalViews[message.proposalId] : undefined}
              projectId={projectId}
              projectName={projectName}
              onOpenArtifact={onOpenArtifact}
              onApplyProposal={onApplyProposal}
              onDiscardProposal={onDiscardProposal}
              onReviewProposal={onReviewProposal}
            />
          ))}
          {isGenerating && conversation?.messages.at(-1)?.role === 'user' ? (
            <div className="space-y-2">
              <AssistantByline />
              <AiAnswer text="" status="thinking" />
            </div>
          ) : null}
          {error ? (
            <div
              role="alert"
              className="space-y-2 rounded-[8px] bg-danger-soft/30 p-2.5 text-[13px] leading-5"
            >
              <p className="text-danger-text">{error.message}</p>
              {error.canTopUp ? (
                <p className="text-foreground-muted">Review your AI usage, then retry.</p>
              ) : null}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onRetry}
                  className="font-medium text-accent hover:underline"
                >
                  Try again
                </button>
                <button
                  type="button"
                  onClick={onDismissError}
                  className="text-foreground-muted hover:text-foreground"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {showScrollButton ? (
          <div className="sticky bottom-0 z-20 flex justify-center pt-2">
            <button
              type="button"
              aria-label="Scroll to latest message"
              onClick={() => {
                const area = messageAreaRef.current
                if (!area) return
                area.scrollTop = area.scrollHeight
                followsOutputRef.current = true
                setShowScrollButton(false)
              }}
              className="inline-flex size-8 items-center justify-center rounded-full bg-surface-elevated text-foreground-secondary shadow-sm hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ArrowDown className="size-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      {showShortcuts ? (
        <div
          data-testid="assistant-shortcut-strip"
          className="assistant-shortcut-strip flex shrink-0 items-center gap-1.5 overflow-x-auto overscroll-x-contain px-2.5 pb-1.5 pt-1"
        >
          {shortcuts.map((shortcut) => {
            const Icon = SHORTCUT_ICONS[shortcut.icon]
            return (
              <button
                key={shortcut.id}
                type="button"
                title={shortcut.prompt}
                aria-label={`${shortcut.label}. ${shortcut.prompt}`}
                disabled={isGenerating}
                onFocus={(event) =>
                  event.currentTarget.scrollIntoView?.({
                    block: 'nearest',
                    inline: 'nearest',
                  })
                }
                onClick={() => runShortcut(shortcut)}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-surface-secondary px-2.5 text-[12px] leading-4 font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
              >
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">{shortcut.label}</span>
              </button>
            )
          })}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="relative z-10 shrink-0 bg-surface px-2.5 pb-2.5 pt-1"
      >
        <div
          onClick={handleComposerClick}
          className="relative rounded-[14px] bg-surface-secondary p-3"
          data-testid="project-assistant-composer"
        >
          {selectedContext ? (
            <div className="mb-1.5 flex min-w-0 flex-wrap items-center gap-1.5 px-0.5">
              <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-surface-selected px-2 py-0.5 text-[12px] leading-[18px] font-medium text-foreground">
                {contextChipIcon(selectedContext, 'size-3.5 shrink-0 text-foreground-secondary')}
                <span
                  className="min-w-0 max-w-[150px] truncate"
                  title={contextLabel ?? contextKey ?? undefined}
                >
                  {contextKey}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${contextKey} context`}
                  onClick={onClearContext}
                  className="ml-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
              {contextualActions.length > 0 ? (
                <span className="flex min-w-0 items-center gap-0.5 overflow-hidden">
                  {contextualActions.map((item) => (
                    <button
                      key={item.action}
                      type="button"
                      disabled={isGenerating}
                      onClick={() =>
                        onSubmit(item.prompt, {
                          target,
                          context: selectedContext,
                          contextualAction: item.action,
                          keepTarget: true,
                        })
                      }
                      className="shrink-0 rounded-[4px] px-1.5 py-0.5 text-[11px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
                    >
                      {item.label}
                    </button>
                  ))}
                </span>
              ) : null}
            </div>
          ) : null}
          <textarea
            ref={textareaRef}
            name="assistant-message"
            aria-label="Ask anything about your project"
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={composerPlaceholder(target)}
            rows={1}
            style={{
              minHeight: COMPOSER_TEXTAREA_MIN_HEIGHT,
              maxHeight: COMPOSER_TEXTAREA_MAX_HEIGHT,
            }}
            className="assistant-composer-textarea block w-full resize-none bg-transparent px-0.5 py-0 text-[14px] leading-[22px] text-foreground placeholder:text-foreground-muted focus:outline-none"
          />
          <div className="mt-2 flex min-h-8 items-center gap-2">
            <p role="status" className="min-w-0 flex-1 text-[12px] leading-4 text-warning-text">
              {overLimit > 0
                ? `Shorten this message by ${overLimit} ${overLimit === 1 ? 'character' : 'characters'}.`
                : null}
            </p>
            {canStop ? (
              <button
                type="button"
                aria-label="Stop generating"
                title={
                  stoppableArtifact
                    ? `Stop generating ${ARTIFACT_DISPLAY_LABELS[stoppableArtifact].label}`
                    : 'Stop response'
                }
                onClick={() => {
                  if (stoppableArtifact) onStopArtifact?.(stoppableArtifact)
                  else onStop()
                }}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-[7px] bg-foreground text-background hover:opacity-80 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <Square className="size-3 fill-current" aria-hidden="true" />
              </button>
            ) : null}
            {canCompose ? (
              <button
                type="submit"
                aria-label="Send message"
                disabled={!draft.trim() || overLimit > 0 || !availableTargets[target]}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-[7px] bg-foreground text-background transition-opacity disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </form>
    </aside>
  )
}

const LONG_PROMPT_PREVIEW_CHARS = 220
const LONG_PROMPT_PREVIEW_LINES = 4

function isLongUserPrompt(content: string): boolean {
  return (
    content.length > LONG_PROMPT_PREVIEW_CHARS ||
    content.split('\n').length > LONG_PROMPT_PREVIEW_LINES
  )
}

function previewUserPrompt(content: string): string {
  if (!isLongUserPrompt(content)) return content
  const normalized = content.replace(/\r\n/g, '\n')
  let preview = normalized.split('\n').slice(0, LONG_PROMPT_PREVIEW_LINES).join('\n')
  if (preview.length > LONG_PROMPT_PREVIEW_CHARS) {
    preview = preview.slice(0, LONG_PROMPT_PREVIEW_CHARS)
  }
  const trimmed = preview.trimEnd()
  const lastSpace = trimmed.lastIndexOf(' ')
  const cut = lastSpace > 140 ? trimmed.slice(0, lastSpace) : trimmed
  return `${cut}…`
}

function UserPromptBubble({
  content,
  generationKind,
}: {
  content: string
  generationKind: string | null
}) {
  const [expanded, setExpanded] = useState(false)
  const long = isLongUserPrompt(content)
  return (
    <div className="flex justify-end" data-generation-kind={generationKind ?? undefined}>
      <div className="max-w-[90%] rounded-[10px] bg-surface-selected px-3 py-2 text-[14px] leading-[23px] text-foreground">
        <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
          {long && !expanded ? previewUserPrompt(content) : content}
        </p>
        {long ? (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
            className="mt-1.5 text-[12px] leading-[18px] font-medium text-accent-text hover:underline focus-visible:outline-2 focus-visible:outline-accent"
          >
            {expanded ? 'Show less' : 'Show more'}
          </button>
        ) : null}
      </div>
    </div>
  )
}

function AssistantMessage({
  message,
  proposal,
  projectId,
  projectName,
  onOpenArtifact,
  onApplyProposal,
  onDiscardProposal,
  onReviewProposal,
}: {
  message: ProjectAssistantMessage
  proposal?: ProjectAssistantProposalView
  projectId?: string
  projectName?: string
  onOpenArtifact?: (target: ProjectAssistantArtifactTarget) => void
  onApplyProposal: (proposalId: string) => void
  onDiscardProposal: (proposalId: string) => void
  onReviewProposal: (proposalId: string, target: ProjectAssistantArtifactTarget) => void
}) {
  const generation = message.generation
  const generationKind = resolveProjectAssistantGenerationKind(message)
  const reviewTarget = proposal && proposal.target !== 'scope' ? proposal.target : null
  if (generation?.kind === 'artifact') {
    if (!onOpenArtifact) return null
    if (projectId && generation.projectId !== projectId) return null
    const artifactTarget = generation.target
    return (
      <div data-generation-kind={generationKind ?? undefined}>
        <GeneratedArtifactCard
          target={artifactTarget}
          projectName={projectName ?? ''}
          onView={() => onOpenArtifact(artifactTarget)}
        />
      </div>
    )
  }
  if (message.role === 'user') {
    return <UserPromptBubble content={message.content} generationKind={generationKind} />
  }

  const generationStatus =
    generation?.kind === 'completion' ? (generation.status ?? 'complete') : null
  const answerStatus = mapGenerationAnswerStatus(generationStatus)
  const isActiveGeneration = generationStatus === 'thinking' || generationStatus === 'streaming'
  const isGenerationResponse =
    (generation?.kind === 'completion' || generation?.kind === 'preparation') &&
    generationStatus !== null
  const artifactTarget =
    generation?.kind === 'completion' &&
    generationStatus === 'complete' &&
    generation.artifactRevision &&
    onOpenArtifact &&
    (!projectId || !generation.projectId || generation.projectId === projectId)
      ? generation.target
      : null

  return (
    <div
      className="space-y-2 text-[14px] leading-[23px] text-foreground-secondary"
      data-generation-kind={generationKind ?? undefined}
      data-generation-status={generationStatus ?? undefined}
      aria-busy={isActiveGeneration || undefined}
    >
      <AssistantByline />
      {isGenerationResponse && projectId ? (
        <GenerationAnswer message={message} status={answerStatus} projectId={projectId} />
      ) : (
        <AiAnswer
          text={message.content}
          status={answerStatus}
          {...(generation?.kind === 'completion' && generation.steps
            ? { steps: generation.steps }
            : {})}
        />
      )}
      {artifactTarget && onOpenArtifact ? (
        <GeneratedArtifactCard
          target={artifactTarget}
          projectName={projectName ?? ''}
          onView={() => onOpenArtifact(artifactTarget)}
        />
      ) : null}
      {message.limited ? (
        <p className="text-[12px] text-foreground-muted">
          Limited response — no plan changes applied.
        </p>
      ) : null}
      {proposal && message.proposalId ? (
        <div className="rounded-[9px] border border-border bg-surface-elevated p-3 text-[13px] leading-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] leading-5 font-medium text-foreground">
              {proposal.label}
            </span>
            <span className="text-[12px] text-foreground-muted">
              {targetLabel(proposal.target)}
            </span>
          </div>
          <p className="mt-1.5 text-foreground-secondary">{proposal.summary}</p>
          {proposal.status === 'ready' || proposal.status === 'apply-failed' ? (
            <div className="mt-3 flex items-center justify-end gap-2">
              {reviewTarget ? (
                <button
                  type="button"
                  onClick={() => onReviewProposal(proposal.id, reviewTarget)}
                  className="rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
                >
                  Review
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onDiscardProposal(proposal.id)}
                className="rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
              >
                Discard
              </button>
              {proposal.status === 'ready' ? (
                <button
                  type="button"
                  onClick={() => onApplyProposal(proposal.id)}
                  className="rounded-[6px] bg-foreground px-2.5 py-1.5 text-[13px] font-medium text-background hover:opacity-85"
                >
                  Apply
                </button>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 font-medium text-foreground-muted">
              {proposal.status === 'applied'
                ? `Applied to ${targetLabel(proposal.target)}`
                : proposal.status === 'discarded'
                  ? 'Discarded'
                  : proposal.status === 'outdated'
                    ? 'Requires review — the artifact changed after this proposal.'
                    : 'The proposal needs attention.'}
            </p>
          )}
          {proposal.status === 'outdated' && reviewTarget ? (
            <button
              type="button"
              onClick={() => onReviewProposal(proposal.id, reviewTarget)}
              className="mt-2 text-[13px] font-medium text-accent hover:underline"
            >
              Review current artifact
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function mapGenerationAnswerStatus(
  status: ProjectAssistantGenerationStatus | null,
): AiAnswerStatus {
  if (status === 'complete' || status === null) return 'done'
  if (status === 'cancelled') return 'stopped'
  return status
}

function AssistantByline() {
  return (
    <div className="flex items-center gap-1.5 text-[13px] leading-[18px] font-medium text-foreground-secondary">
      <BrandMark size={20} />
      <span>Specenter</span>
    </div>
  )
}

/**
 * Renders the single evolving generation response. Retry is offered only when
 * the operation's own terminal state permits it, and it retries the correct
 * responsibility (acceptance save vs. provider execution).
 */
function GenerationAnswer({
  message,
  status,
  projectId,
}: {
  message: ProjectAssistantMessage
  status: AiAnswerStatus
  projectId: string
}) {
  const generation = message.generation
  const target = generation?.target
  const live = useLiveGenerationAnswer(projectId, target, message.id)
  const steps = live?.steps ?? (generation?.kind === 'completion' ? generation.steps : undefined)
  const answerStatus = live ? mapGenerationAnswerStatus(live.status) : status
  // The stored text follows a phase change with a delay. Until then the text of
  // the previous phase, such as an old failure, must not describe this one.
  const interrupted = (value: AiAnswerStatus) => value === 'error' || value === 'stopped'
  const text =
    live?.error ?? (interrupted(status) && !interrupted(answerStatus) ? '' : message.content)
  const interruption = target ? live?.interruption : undefined
  const recovery = interruption
    ? resolveGenerationFailureAction(interruption.failureKind, target)
    : null
  // A generation of a changed or missing source fails again until it is reviewed.
  const opensSource = recovery?.kind === 'review-source' || recovery?.kind === 'open-stage'
  return (
    <AiAnswer
      text={text}
      status={answerStatus}
      {...(steps ? { steps } : {})}
      {...(recovery && target && !opensSource
        ? {
            onRegenerate: () => void retryGeneration(projectId, target),
            regenerateLabel: recovery.label,
          }
        : {})}
      {...(recovery && target && opensSource
        ? {
            actions: (
              <Link
                to={GENERATION_SOURCES[target].route}
                params={{ projectId }}
                className="inline-flex items-center rounded-[6px] px-1.5 py-1 font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              >
                {recovery.label}
              </Link>
            ),
          }
        : {})}
      {...(interruption?.canUpgrade
        ? { actions: <UsageLimitAction label="View usage options" className="h-7 px-2.5" /> }
        : {})}
    />
  )
}

function targetLabel(target: ProjectAssistantArtifactTarget | 'scope'): string {
  if (target === 'scope') return 'Scope'
  if (target === 'prd') return ARTIFACT_DISPLAY_LABELS.prd.label
  if (target === 'ac') return 'Acceptance Criteria'
  if (target === 'design') return ARTIFACT_DISPLAY_LABELS.design.label
  return ARTIFACT_DISPLAY_LABELS.tasks.label
}

function emptyStateTitle(target: ProjectAssistantArtifactTarget): string {
  if (target === 'prd') return 'Spec assistant'
  if (target === 'ac') return 'Acceptance Criteria assistant'
  if (target === 'design') return 'Design assistant'
  return 'Build assistant'
}

function emptyStateDescription(target: ProjectAssistantArtifactTarget): string {
  if (target === 'prd') return 'Ask about the Spec or describe a change.'
  if (target === 'ac') return 'Ask about acceptance criteria.'
  if (target === 'design') return 'Describe a design change.'
  return 'Ask about the build plan.'
}
