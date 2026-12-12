import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  FileText,
  GitCompare,
  ListChecks,
  MessageSquare,
  PanelLeftClose,
  PanelsTopLeft,
  PenLine,
  Plus,
  Search,
  Square,
  Workflow,
  X,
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
import { EmptyState } from '@/components/ui/empty-state'
import type {
  ProjectAssistantArtifactTarget,
  ProjectAssistantConversation,
  ProjectAssistantMessage,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'
import {
  consumeArtifactCommand,
  findArtifactCommand,
  type ArtifactCommandRange,
} from '@/features/project-assistant/domain/project-assistant'
import {
  formatConversationLastActivity,
  resolveConversationTitle,
  sortConversationsByActivity,
} from '@/features/project-assistant/domain/conversation-title'
import type { ProjectAssistantFailure } from '@/features/project-assistant/project-assistant-provider'
import type { ProjectAssistantProposalView } from '@/features/project-assistant/domain/proposals'
import {
  COMPOSER_TEXTAREA_MAX_HEIGHT,
  COMPOSER_TEXTAREA_MIN_HEIGHT,
  resizeComposerTextarea,
  resolveComposerMaxHeight,
} from './composer-autosize'

interface AssistantShortcut {
  title: string
  description: string
  prompt: string
  icon: typeof Search
}

const TARGET_OPTIONS: Array<{
  target: ProjectAssistantArtifactTarget
  label: string
  description: string
  keywords?: string
  icon: typeof FileText
}> = [
  {
    target: 'prd',
    label: ARTIFACT_DISPLAY_LABELS.prd.label,
    description: ARTIFACT_DISPLAY_LABELS.prd.fullLabel,
    keywords: 'prd product specification requirements document',
    icon: FileText,
  },
  { target: 'ac', label: 'AC', description: 'Acceptance Criteria', icon: ListChecks },
  { target: 'design', label: 'Design', description: 'Design', icon: PanelsTopLeft },
  { target: 'tasks', label: 'Tasks', description: 'Implementation Tasks', icon: Workflow },
]

const SHORTCUTS: Record<ProjectAssistantArtifactTarget, AssistantShortcut[]> = {
  prd: [
    {
      title: 'Review requirements',
      description: 'Review the current Spec',
      prompt: 'Review the current Spec and identify unclear requirements.',
      icon: Search,
    },
    {
      title: 'Find missing requirements',
      description: 'Find gaps in the current scope',
      prompt: 'Find important gaps in the current product scope.',
      icon: ListChecks,
    },
    {
      title: 'Refine a section',
      description: 'Improve a specific section',
      prompt: 'Help me refine a specific section of the Spec.',
      icon: PenLine,
    },
    {
      title: 'Check consistency',
      description: 'Compare with confirmed project requirements',
      prompt: 'Check whether the Spec is consistent with the confirmed project requirements.',
      icon: GitCompare,
    },
  ],
  ac: [
    {
      title: 'Review criteria',
      description: 'Check whether criteria are specific and testable',
      prompt: 'Review whether the acceptance criteria are specific and testable.',
      icon: Search,
    },
    {
      title: 'Add edge cases',
      description: 'Find missing validation and failure scenarios',
      prompt: 'Identify relevant validation and failure scenarios that are missing.',
      icon: ListChecks,
    },
    {
      title: 'Refine a criterion',
      description: 'Improve one acceptance criterion',
      prompt: 'Help me improve a specific acceptance criterion.',
      icon: PenLine,
    },
    {
      title: 'Check alignment',
      description: 'Compare criteria with the current Spec',
      prompt: 'Compare the acceptance criteria with the current Spec.',
      icon: GitCompare,
    },
  ],
  // No design shortcuts: design revision with the assistant arrives in
  // R38.35; until then the Design target answers with an honest limitation.
  design: [],
  // No tasks shortcuts: the mock assistant only supports free-form requests
  // such as a split proposal for the selected task (R38.27).
  tasks: [],
}

export interface ProjectAssistantPanelProps {
  conversation: ProjectAssistantConversation | null
  conversations: ProjectAssistantConversation[]
  target: ProjectAssistantArtifactTarget
  availableTargets: Record<ProjectAssistantArtifactTarget, boolean>
  draft: string
  isGenerating: boolean
  error: ProjectAssistantFailure | null
  proposalViews: Record<string, ProjectAssistantProposalView>
  selectedContext: SelectedProjectAssistantContext | null
  contextLabel?: string | null
  contextualActions?: Array<{ label: string; action: string; prompt: string }>
  onDraftChange: (value: string) => void
  onTargetChange: (target: ProjectAssistantArtifactTarget) => void
  onSubmit: (
    message: string,
    options: {
      target: ProjectAssistantArtifactTarget
      context?: SelectedProjectAssistantContext | null
      contextualAction?: string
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
  onShortcutSelect?: (prompt: string) => void
}

export function ProjectAssistantPanel({
  conversation,
  conversations,
  target,
  availableTargets,
  draft,
  isGenerating,
  error,
  proposalViews,
  selectedContext,
  contextLabel,
  contextualActions = [],
  onDraftChange,
  onTargetChange,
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
  onShortcutSelect,
}: ProjectAssistantPanelProps) {
  const panelRef = useRef<HTMLElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const messageAreaRef = useRef<HTMLDivElement>(null)
  const commandMenuRef = useRef<HTMLDivElement>(null)
  const followsOutputRef = useRef(true)
  const previousMessageCountRef = useRef(0)
  const [commandRange, setCommandRange] = useState<ArtifactCommandRange | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [focusedOption, setFocusedOption] = useState(0)
  const [showScrollButton, setShowScrollButton] = useState(false)

  const shortcuts = SHORTCUTS[target]
  const taskContext = selectedContext?.target === 'tasks' ? selectedContext : null
  const taskContextKey = taskContext ? taskContext.context.selectedTaskIds.join(',') : null
  const previousTaskContextKeyRef = useRef<string | null>(null)
  const hasMessages = Boolean(conversation?.messages.length)
  const selectedTarget = TARGET_OPTIONS.find((option) => option.target === target)!
  const visibleTargets = useMemo(() => {
    const query = commandRange?.query.toLocaleLowerCase() ?? ''
    return TARGET_OPTIONS.filter((option) =>
      `${option.label} ${option.description} ${option.keywords ?? ''}`
        .toLocaleLowerCase()
        .includes(query),
    )
  }, [commandRange?.query])

  const sortedConversations = useMemo(
    () => sortConversationsByActivity(conversations),
    [conversations],
  )

  useEffect(() => {
    if (!menuOpen) return
    function dismissOutside(event: PointerEvent) {
      if (!commandMenuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false)
        setCommandRange(null)
      }
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [menuOpen])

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

  const focusedOptionIndex = Math.min(focusedOption, Math.max(visibleTargets.length - 1, 0))

  function focusComposerAtEnd() {
    window.setTimeout(() => {
      const textarea = textareaRef.current
      if (!textarea) return
      textarea.focus()
      textarea.setSelectionRange(textarea.value.length, textarea.value.length)
    }, 0)
  }

  useEffect(() => {
    const previousTaskContextKey = previousTaskContextKeyRef.current
    previousTaskContextKeyRef.current = taskContextKey
    if (taskContextKey && taskContextKey !== previousTaskContextKey) {
      focusComposerAtEnd()
    }
  }, [taskContextKey])

  function openTargetMenu(event?: MouseEvent<HTMLButtonElement>) {
    event?.stopPropagation()
    const caret = textareaRef.current?.selectionStart ?? draft.length
    const detected = findArtifactCommand(draft, caret)
    setCommandRange(detected)
    setFocusedOption(
      Math.max(
        0,
        visibleTargets.findIndex((option) => option.target === target),
      ),
    )
    setMenuOpen(true)
  }

  function chooseTarget(nextTarget: ProjectAssistantArtifactTarget) {
    if (!availableTargets[nextTarget]) return
    if (commandRange) {
      onDraftChange(consumeArtifactCommand(draft, commandRange))
    }
    onTargetChange(nextTarget)
    setMenuOpen(false)
    setCommandRange(null)
    focusComposerAtEnd()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (menuOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setFocusedOption((index) => (index + 1) % Math.max(visibleTargets.length, 1))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setFocusedOption(
          (index) =>
            (index - 1 + Math.max(visibleTargets.length, 1)) % Math.max(visibleTargets.length, 1),
        )
      } else if (event.key === 'Enter') {
        event.preventDefault()
        const option = visibleTargets[focusedOptionIndex]
        if (option && availableTargets[option.target]) chooseTarget(option.target)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        setMenuOpen(false)
        setCommandRange(null)
      }
      return
    }
    if (event.key === 'Escape') {
      return
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (isGenerating) {
        onStop()
      } else if (draft.trim()) {
        onSubmit(draft.trim(), {
          target,
          context: selectedContext,
        })
      }
    }
  }

  function handleComposerClick(event: MouseEvent<HTMLDivElement>) {
    const clicked = event.target
    if (!(clicked instanceof HTMLElement) || clicked.closest('button, [role="option"]')) return
    if (clicked instanceof HTMLTextAreaElement) return
    textareaRef.current?.focus()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isGenerating) {
      onStop()
      return
    }
    if (draft.trim()) {
      onSubmit(draft.trim(), { target, context: selectedContext })
    }
  }

  function selectShortcut(prompt: string) {
    if (draft.trim()) return
    onShortcutSelect?.(prompt)
    onDraftChange(prompt)
    focusComposerAtEnd()
  }

  function handleScroll() {
    const area = messageAreaRef.current
    if (!area) return
    const atBottom = area.scrollHeight - area.scrollTop - area.clientHeight <= 32
    followsOutputRef.current = atBottom
    setShowScrollButton(!atBottom && area.scrollHeight > area.clientHeight)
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
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3.5"
        data-testid="project-assistant-conversation"
      >
        {!hasMessages && !isGenerating ? (
          <div
            data-testid="project-assistant-empty-state"
            className="flex min-h-full flex-col justify-center gap-5 py-6"
          >
            <div className="text-center">
              <div className="mx-auto inline-flex items-center justify-center">
                <BrandMark size={52} />
              </div>
              <h3 className="mt-5 text-[20px] leading-[26px] font-[550] text-foreground">
                {emptyStateTitle(target)}
              </h3>
              <p className="mx-auto mt-2 max-w-[260px] text-[14px] leading-[22px] text-foreground-secondary">
                {emptyStateDescription(target)}
              </p>
            </div>
            <div className="flex flex-col items-center gap-2">
              {shortcuts.map((shortcut) => {
                const Icon = shortcut.icon
                return (
                  <button
                    key={shortcut.title}
                    type="button"
                    aria-label={`${shortcut.title}. ${shortcut.description}`}
                    disabled={Boolean(draft.trim())}
                    onClick={() => selectShortcut(shortcut.prompt)}
                    className="flex min-h-10 max-w-full items-center justify-center gap-2 rounded-[9px] border border-border bg-surface-elevated px-3 py-2 text-center text-[14px] leading-5 font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0">{shortcut.title}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        <div className="space-y-4">
          {conversation?.messages.map((message) => (
            <AssistantMessage
              key={message.id}
              message={message}
              proposal={message.proposalId ? proposalViews[message.proposalId] : undefined}
              onApplyProposal={onApplyProposal}
              onDiscardProposal={onDiscardProposal}
              onReviewProposal={onReviewProposal}
            />
          ))}
          {isGenerating ? (
            <div className="space-y-2 text-[14px] leading-[23px] text-foreground-secondary">
              <div className="flex items-center gap-1.5 text-[13px] leading-[18px] font-medium text-foreground-secondary">
                <BrandMark size={20} />
                <span>Specenter</span>
              </div>
              <p className="assistant-thinking text-[14px] text-foreground-muted">Thinking...</p>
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

      <form
        onSubmit={handleSubmit}
        className="relative z-10 shrink-0 bg-surface px-2.5 pb-2.5 pt-1"
      >
        {!taskContext && (selectedContext || contextLabel) ? (
          <div className="mb-1.5 flex min-w-0 items-center gap-1.5 px-1 text-[12px] text-foreground-muted">
            <span className="min-w-0 flex-1 truncate">
              {contextLabel ?? 'Selected project context'}
            </span>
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
                  })
                }
                className="shrink-0 rounded-[4px] px-1 py-0.5 text-[12px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              aria-label="Clear selected context"
              onClick={onClearContext}
              className="inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div
          onClick={handleComposerClick}
          className="relative rounded-[14px] bg-surface-secondary p-3"
          data-testid="project-assistant-composer"
        >
          {taskContext ? (
            <div className="mb-1.5 flex min-w-0 items-center gap-1.5 px-0.5 text-[13px] leading-[18px] text-foreground-secondary">
              <ListChecks className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate" title={contextLabel ?? undefined}>
                {contextLabel ?? 'Selected task'}
              </span>
              <button
                type="button"
                aria-label="Remove task context"
                onClick={onClearContext}
                className="inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </div>
          ) : null}
          <textarea
            ref={textareaRef}
            aria-label="Ask anything about your project"
            value={draft}
            onChange={(event) => {
              onDraftChange(event.target.value)
              const caret = event.currentTarget.selectionStart
              const range = findArtifactCommand(event.target.value, caret)
              if (range) {
                setCommandRange(range)
                setMenuOpen(true)
                setFocusedOption(0)
              } else if (menuOpen && commandRange) {
                setCommandRange(null)
                setMenuOpen(false)
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              taskContext ? 'What would you like to change?' : 'Ask anything about your project...'
            }
            rows={1}
            style={{
              minHeight: COMPOSER_TEXTAREA_MIN_HEIGHT,
              maxHeight: COMPOSER_TEXTAREA_MAX_HEIGHT,
            }}
            className="assistant-composer-textarea block w-full resize-none bg-transparent px-0.5 py-0 text-[14px] leading-[22px] text-foreground placeholder:text-foreground-muted focus:outline-none"
          />
          <div className="mt-2 flex min-h-8 items-center gap-2">
            <button
              type="button"
              aria-label={`Select artifact target, currently ${selectedTarget.label}`}
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => openTargetMenu(event)}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[4px] px-1 text-[13px] leading-[18px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span>@</span>
              <span>{selectedTarget.label}</span>
              <ChevronDown className="size-3 text-foreground-muted" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1" aria-hidden="true" />
            {isGenerating ? (
              <button
                type="button"
                aria-label="Stop generating"
                onClick={onStop}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-[7px] bg-foreground text-background hover:opacity-80 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <Square className="size-3 fill-current" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="submit"
                aria-label="Send message"
                disabled={!draft.trim() || !availableTargets[target]}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-[7px] bg-foreground text-background transition-opacity disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {menuOpen ? (
            <div
              ref={commandMenuRef}
              role="listbox"
              aria-label="Artifact target"
              className="absolute bottom-[calc(100%-4px)] left-2.5 z-50 w-[min(280px,calc(100%-20px))] overflow-hidden rounded-[9px] border border-border bg-surface-elevated py-1 shadow-[var(--shadow-composer)]"
            >
              {visibleTargets.map((option, index) => {
                const Icon = option.icon
                const unavailable = !availableTargets[option.target]
                return (
                  <button
                    key={option.target}
                    type="button"
                    role="option"
                    aria-selected={option.target === target}
                    disabled={unavailable}
                    onMouseEnter={() => setFocusedOption(index)}
                    onClick={() => chooseTarget(option.target)}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-surface-hover aria-selected:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Icon
                      className="size-4 shrink-0 text-foreground-secondary"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] leading-5 font-medium text-foreground">
                        {option.label}
                      </span>
                      <span className="block text-[12px] text-foreground-muted">
                        {unavailable ? `${option.description} · Not generated` : option.description}
                      </span>
                    </span>
                    {option.target === target ? (
                      <Check className="size-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                    {index === focusedOptionIndex ? <span className="sr-only">Focused</span> : null}
                  </button>
                )
              })}
              {visibleTargets.length === 0 ? (
                <EmptyState
                  size="inline"
                  align="start"
                  className="px-3 py-2"
                  title="No matching artifacts."
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </form>
    </aside>
  )
}

function AssistantMessage({
  message,
  proposal,
  onApplyProposal,
  onDiscardProposal,
  onReviewProposal,
}: {
  message: ProjectAssistantMessage
  proposal?: ProjectAssistantProposalView
  onApplyProposal: (proposalId: string) => void
  onDiscardProposal: (proposalId: string) => void
  onReviewProposal: (proposalId: string, target: ProjectAssistantArtifactTarget) => void
}) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[90%] rounded-[10px] bg-surface-selected px-3 py-2 text-[14px] leading-[23px] text-foreground">
          <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {message.content}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-2 text-[14px] leading-[23px] text-foreground-secondary">
      <div className="flex items-center gap-1.5 text-[13px] leading-[18px] font-medium text-foreground-secondary">
        <BrandMark size={20} />
        <span>Specenter</span>
      </div>
      <p className="whitespace-pre-wrap break-words text-foreground [overflow-wrap:anywhere]">
        {message.content}
      </p>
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
              <button
                type="button"
                onClick={() => onReviewProposal(proposal.id, proposal.target)}
                className="rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
              >
                Review
              </button>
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
          {proposal.status === 'outdated' ? (
            <button
              type="button"
              onClick={() => onReviewProposal(proposal.id, proposal.target)}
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

function targetLabel(target: ProjectAssistantArtifactTarget): string {
  if (target === 'prd') return ARTIFACT_DISPLAY_LABELS.prd.label
  if (target === 'ac') return 'Acceptance Criteria'
  if (target === 'design') return ARTIFACT_DISPLAY_LABELS.design.label
  return ARTIFACT_DISPLAY_LABELS.tasks.label
}

function emptyStateTitle(target: ProjectAssistantArtifactTarget): string {
  if (target === 'prd') return 'What are we writing?'
  if (target === 'ac') return 'What are we checking?'
  if (target === 'design') return 'What are we designing?'
  return 'What are we planning?'
}

function emptyStateDescription(target: ProjectAssistantArtifactTarget): string {
  if (target === 'prd') return 'Shape your Spec with a focused prompt, or ask your own question.'
  if (target === 'ac') return 'Make your criteria clearer, or ask your own question.'
  if (target === 'design')
    return 'Shape your screens and design system with a focused prompt, or ask your own question.'
  return 'Strengthen your task plan with a focused prompt, or ask your own question.'
}
