import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clipboard,
  ExternalLink,
  Loader2,
  Sparkles,
  Terminal,
} from 'lucide-react'
import { ProjectHandoffTopbar } from '@/components/layout/project-handoff/project-handoff-topbar'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/cn'
import { copyText } from '@/lib/clipboard'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { computeImplementationProgress } from '@/features/tasks/domain/implementation-progress'
import {
  getExportAvailability,
  getImplementationReadiness,
} from '@/features/tasks/domain/implementation-readiness'
import type { ProjectService } from '@/services/projects'
import {
  buildCliSetupInstructions,
  buildImplementationPrompt,
  projectPromptPreview,
} from '../domain/implementation-prompt'
import {
  initialConnectionForProject,
  mockCliConnectionService,
  writeMockCliConnection,
  type MockCliConnection,
  type MockCliConnectionService,
} from '../domain/cli-connection'
import {
  hasOpenedImplementationHandoff,
  markImplementationHandoffOpened,
} from '../domain/returning-user'

export interface ImplementPageProps {
  projectId: string
  projectService?: ProjectService
  connectionService?: MockCliConnectionService
}

export function ImplementPage({
  projectId,
  projectService,
  connectionService = mockCliConnectionService,
}: ImplementPageProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const ownerId = useMockSessionStore((state) => state.user?.id ?? 'user_demo')
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data ?? null
  const tasks = project?.taskWorkspaceState?.tasks ?? []
  const readiness =
    project?.lifecycle === 'archived'
      ? {
          available: false,
          reasons: ['Project is archived. Restore it before implementation handoff.'],
        }
      : getImplementationReadiness(project, tasks)
  const progress = computeImplementationProgress(tasks)
  const exportAvailability = getExportAvailability(project)
  const prompt = useMemo(
    () => buildImplementationPrompt(project?.name ?? 'Project'),
    [project?.name],
  )
  const setupInstructions = useMemo(
    () => buildCliSetupInstructions(project?.name ?? 'Project'),
    [project?.name],
  )

  const returningUser = useSyncExternalStore(
    () => () => undefined,
    () => hasOpenedImplementationHandoff(projectId),
    () => false,
  )
  const [setupOpen, setSetupOpen] = useState<boolean | null>(null)
  const [promptExpanded, setPromptExpanded] = useState(false)
  const [connection, setConnection] = useState<MockCliConnection | null>(null)
  const [checking, setChecking] = useState(false)
  const [copied, setCopied] = useState<'setup' | 'prompt' | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
  const operationRef = useRef(0)
  const setupExpanded = setupOpen ?? !returningUser
  const effectiveConnection =
    connection ??
    initialConnectionForProject(
      projectId,
      project?.taskWorkspaceState?.cli.status ?? 'disconnected',
    )

  useEffect(() => {
    markImplementationHandoffOpened(projectId)
    return () => {
      operationRef.current += 1
    }
  }, [projectId])

  function goWorkspace() {
    void navigate({ to: '/projects/$projectId/tasks', params: { projectId } })
  }

  function goKanban() {
    void navigate({
      to: '/projects/$projectId/tasks',
      params: { projectId },
      search: { view: 'kanban' },
    })
  }

  async function performCopy(kind: 'setup' | 'prompt', text: string) {
    setCopyError(null)
    try {
      await copyText(text)
      setCopied(kind)
      toast.add({
        title: kind === 'setup' ? 'Setup instructions copied.' : 'Prompt copied.',
        timeout: 4000,
      })
      window.setTimeout(() => setCopied(null), 2500)
    } catch (error) {
      setCopied(null)
      setCopyError(error instanceof Error ? error.message : 'Clipboard operation failed.')
      toast.add({
        type: 'error',
        title: "Couldn't copy to clipboard.",
        description: 'The text remains selectable on this page.',
        timeout: 6000,
      })
    }
  }

  async function checkStatus() {
    if (!project || checking) {
      return
    }
    const operationId = String(++operationRef.current)
    setChecking(true)
    setConnection({
      projectId,
      state: 'awaiting-authorization',
      operationId,
      simulated: true,
    })
    try {
      const result = await connectionService.checkAuthorization({
        projectId,
        operationId,
      })
      if (operationRef.current !== Number(operationId) || result.projectId !== projectId) {
        return
      }
      setConnection(result)
      writeMockCliConnection(result)
    } catch (error) {
      if (operationRef.current !== Number(operationId)) {
        return
      }
      setConnection({
        projectId,
        state: 'authorization-failed',
        simulated: true,
        message: error instanceof Error ? error.message : 'Connection check failed.',
      })
    } finally {
      if (operationRef.current === Number(operationId)) {
        setChecking(false)
      }
    }
  }

  function retrySetup() {
    operationRef.current += 1
    setChecking(false)
    setSetupOpen(true)
    setConnection({ projectId, state: 'not-connected', simulated: true })
    writeMockCliConnection({ projectId, state: 'not-connected', simulated: true })
  }

  function reconnect() {
    setSetupOpen(true)
    void checkStatus()
  }

  function resolveMismatch() {
    operationRef.current += 1
    setChecking(false)
    setConnection({ projectId, state: 'not-connected', simulated: true })
    writeMockCliConnection({ projectId, state: 'not-connected', simulated: true })
    setSetupOpen(true)
  }

  const projectName = project?.name ?? 'Project'
  const topbar = <ProjectHandoffTopbar projectName={projectName} onBack={goWorkspace} />

  if (projectQuery.isLoading && !project) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        {topbar}
        <div className="flex min-h-0 flex-1 items-center justify-center gap-2 text-[13px] text-foreground-secondary">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          Loading implementation handoff...
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        {topbar}
        <main className="mx-auto flex w-full max-w-[840px] flex-1 flex-col items-center justify-center gap-3 px-5 text-center">
          <AlertTriangle className="size-5 text-warning" aria-hidden="true" />
          <h1 className="text-[18px] font-semibold text-foreground">Project unavailable</h1>
          <p className="max-w-[460px] text-[12px] text-foreground-secondary">
            The project may have been deleted or archived. Implementation handoff cannot be restored
            from stale data.
          </p>
          <Button size="sm" onClick={() => void navigate({ to: '/app' })}>
            Back to projects
          </Button>
        </main>
      </div>
    )
  }

  const prdAvailable = Boolean(project.prdWorkspaceState?.document)
  const acAvailable = (project.acWorkspaceState?.criteria.length ?? 0) > 0

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {topbar}
      <main className="mx-auto flex w-full max-w-[840px] flex-1 flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <header>
          <h1 className="text-[22px] font-semibold tracking-[-0.01em] text-foreground">
            Implement with AI
          </h1>
          <p className="mt-1 text-[13px] text-foreground-secondary">
            {returningUser
              ? `Resume implementation with your coding agent — ${progress.done} of ${progress.total} tasks done.`
              : 'Use your project plan with your coding agent.'}
          </p>
        </header>

        <ProjectContextSummary
          prdAvailable={prdAvailable}
          acAvailable={acAvailable}
          taskCount={tasks.length}
        />

        {!readiness.available ? (
          <section className="rounded-[10px] border border-warning/40 bg-warning-subtle p-4">
            <h2 className="flex items-center gap-2 text-[13px] font-semibold text-warning-text">
              <AlertTriangle className="size-4" aria-hidden="true" />
              Implementation plan is not ready yet
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-foreground-secondary">
              {readiness.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={goWorkspace}>
                Return to workspace
              </Button>
              {exportAvailability.available ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void navigate({
                      to: '/projects/$projectId/export',
                      params: { projectId },
                    })
                  }
                >
                  Export project
                </Button>
              ) : null}
            </div>
          </section>
        ) : promptExpanded ? (
          <ExpandedPrompt
            prompt={prompt}
            copied={copied === 'prompt'}
            onCopy={() => void performCopy('prompt', prompt)}
            onCollapse={() => setPromptExpanded(false)}
            onKanban={goKanban}
            copyError={copyError}
          />
        ) : (
          <>
            <section className="space-y-2" aria-labelledby="setup-heading">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-foreground-muted">
                    Step 1
                  </p>
                  <h2 id="setup-heading" className="text-[14px] font-semibold text-foreground">
                    Set up Specenter CLI
                  </h2>
                </div>
                {returningUser ? (
                  <button
                    type="button"
                    className="text-[11px] text-accent-text hover:underline"
                    onClick={() => setSetupOpen((current) => !(current ?? setupExpanded))}
                  >
                    {setupExpanded ? 'Hide setup' : 'Show setup'}
                  </button>
                ) : null}
              </div>
              {setupExpanded ? (
                <CliSetupSnippet
                  instructions={setupInstructions}
                  copied={copied === 'setup'}
                  onCopy={() => void performCopy('setup', setupInstructions)}
                  copyError={copyError}
                />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border bg-surface px-4 py-3">
                  <p className="text-[12px] text-foreground-secondary">
                    CLI setup instructions are hidden.
                  </p>
                  <Button variant="secondary" size="sm" onClick={() => setSetupOpen(true)}>
                    Show setup
                  </Button>
                </div>
              )}
            </section>

            <ConnectionStateCard
              projectName={project.name}
              connection={effectiveConnection}
              checking={checking}
              onCheck={() => void checkStatus()}
              onRetrySetup={retrySetup}
              onReconnect={reconnect}
              onResolveMismatch={resolveMismatch}
              onShowSetup={() => setSetupOpen(true)}
            />

            <section className="space-y-2" aria-labelledby="prompt-heading">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-foreground-muted">
                  Step 2
                </p>
                <h2 id="prompt-heading" className="text-[14px] font-semibold text-foreground">
                  Copy the implementation prompt
                </h2>
              </div>
              <ImplementationPromptCard
                prompt={prompt}
                copied={copied === 'prompt'}
                onCopy={() => void performCopy('prompt', prompt)}
                onExpand={() => setPromptExpanded(true)}
                copyError={copyError}
              />
            </section>

            <OpenKanbanBar
              onOpen={goKanban}
              progressLabel={`${progress.done} of ${progress.total} tasks done. Manual Kanban tracking remains available without CLI connectivity.`}
            />
          </>
        )}

        <p className="text-[10px] text-foreground-muted">
          Implementation prompt and setup instructions are deterministic local content. No AI
          request, billing deduction, real CLI installation, or external code execution occurs here.
        </p>
      </main>
    </div>
  )
}

function ProjectContextSummary({
  prdAvailable,
  acAvailable,
  taskCount,
}: {
  prdAvailable: boolean
  acAvailable: boolean
  taskCount: number
}) {
  const rows = [
    ['PRD', prdAvailable ? 'Available' : 'Not generated'],
    ['Acceptance Criteria', acAvailable ? 'Available' : 'Not generated'],
    ['Tasks', `${taskCount} task${taskCount === 1 ? '' : 's'}`],
  ] as const
  return (
    <section
      aria-label="Project context"
      className="rounded-[10px] border border-border bg-surface px-4 py-3"
    >
      <dl className="grid gap-2 text-[11px] sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-2">
            <dt className="text-foreground-muted">{label}</dt>
            <dd
              className={cn(
                'font-medium',
                value === 'Not generated' ? 'text-warning-text' : 'text-foreground-secondary',
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function CliSetupSnippet({
  instructions,
  copied,
  onCopy,
  copyError,
}: {
  instructions: string
  copied: boolean
  onCopy: () => void
  copyError: string | null
}) {
  return (
    <div className="rounded-[10px] border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
        <h3 className="flex items-center gap-2 text-[12px] font-medium text-foreground">
          <Terminal className="size-3.5 text-accent-text" aria-hidden="true" />
          Specenter CLI setup
        </h3>
        <Button
          variant="secondary"
          size="sm"
          className="h-8 gap-1.5 px-2.5 text-[11px]"
          onClick={onCopy}
        >
          {copied ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : (
            <Clipboard className="size-3.5" aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy setup instructions'}
        </Button>
      </div>
      <pre className="whitespace-pre-wrap px-4 py-3 font-mono text-[11px] leading-[18px] text-foreground-secondary">
        {instructions}
      </pre>
      {copyError ? <p className="px-4 pb-3 text-[11px] text-danger-text">{copyError}</p> : null}
    </div>
  )
}

function ConnectionStateCard({
  projectName,
  connection,
  checking,
  onCheck,
  onRetrySetup,
  onReconnect,
  onResolveMismatch,
  onShowSetup,
}: {
  projectName: string
  connection: MockCliConnection | null
  checking: boolean
  onCheck: () => void
  onRetrySetup: () => void
  onReconnect: () => void
  onResolveMismatch: () => void
  onShowSetup: () => void
}) {
  if (!connection || connection.state === 'not-connected') {
    return (
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border-subtle bg-surface-hover px-4 py-2.5 text-[11px] text-foreground-secondary">
        <span>No local CLI workspace is connected. This is a simulated frontend state.</span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-[11px]"
          onClick={onCheck}
          disabled={checking}
        >
          {checking ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
          Check status
        </Button>
      </section>
    )
  }

  if (connection.state === 'authorized') {
    return (
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-success/40 bg-success-subtle px-4 py-2.5 text-[11px] text-success-text">
        <span className="flex items-center gap-1.5">
          <Check className="size-3.5" aria-hidden="true" />
          Project access confirmed for {projectName} in this simulated CLI workspace.
        </span>
        <button type="button" className="underline" onClick={onShowSetup}>
          View setup
        </button>
      </section>
    )
  }

  const copy = {
    'awaiting-authorization': {
      title: 'Awaiting project authorization',
      body: 'The simulated CLI check is waiting for a result. No real workspace is connected.',
      action: 'Check status',
      run: onCheck,
    },
    'authorization-failed': {
      title: 'Authorization failed',
      body: connection.message ?? 'The simulated CLI authorization did not complete.',
      action: 'Retry setup',
      run: onRetrySetup,
    },
    expired: {
      title: 'CLI connection expired',
      body: 'Previously accepted task progress is preserved. Reconnect through the simulated boundary.',
      action: 'Reconnect',
      run: onReconnect,
    },
    'project-mismatch': {
      title: 'Project mismatch',
      body: `The simulated workspace is connected to another project (${connection.connectedProjectId ?? 'unknown'}). The current project was not changed.`,
      action: 'Switch project',
      run: onResolveMismatch,
    },
  }[connection.state]

  if (!copy) {
    return null
  }

  return (
    <section
      className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-warning/40 bg-warning-subtle px-4 py-2.5"
      aria-live="polite"
    >
      <div>
        <p className="text-[12px] font-medium text-warning-text">{copy.title}</p>
        <p className="mt-0.5 text-[11px] text-foreground-secondary">{copy.body}</p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="h-8 px-2.5 text-[11px]"
        onClick={copy.run}
        disabled={checking}
      >
        {checking ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
        {copy.action}
      </Button>
    </section>
  )
}

function ImplementationPromptCard({
  prompt,
  copied,
  onCopy,
  onExpand,
  copyError,
}: {
  prompt: string
  copied: boolean
  onCopy: () => void
  onExpand: () => void
  copyError: string | null
}) {
  return (
    <div className="rounded-[10px] border border-border bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
        <h3 className="text-[12px] font-medium text-foreground">Implementation prompt</h3>
        <button
          type="button"
          onClick={onExpand}
          className="inline-flex items-center gap-1 text-[11px] text-accent-text hover:underline"
        >
          Expand
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      <pre className="line-clamp-[8] whitespace-pre-wrap px-4 py-3 font-sans text-[11px] leading-[18px] text-foreground-secondary">
        {projectPromptPreview(prompt)}
      </pre>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle px-4 py-2.5">
        <p className="text-[10px] text-foreground-muted">
          One project-level prompt for your coding agent
        </p>
        <Button size="sm" className="h-8 gap-1.5 px-2.5 text-[11px]" onClick={onCopy}>
          {copied ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : (
            <Clipboard className="size-3.5" aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy prompt'}
        </Button>
      </div>
      {copyError ? <p className="px-4 pb-3 text-[11px] text-danger-text">{copyError}</p> : null}
    </div>
  )
}

function ExpandedPrompt({
  prompt,
  copied,
  onCopy,
  onCollapse,
  onKanban,
  copyError,
}: {
  prompt: string
  copied: boolean
  onCopy: () => void
  onCollapse: () => void
  onKanban: () => void
  copyError: string | null
}) {
  return (
    <section
      className="rounded-[10px] border border-border bg-surface"
      aria-labelledby="expanded-prompt-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-foreground-muted">
            Implementation prompt
          </p>
          <h2 id="expanded-prompt-heading" className="text-[14px] font-semibold text-foreground">
            Complete project prompt
          </h2>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          className="inline-flex items-center gap-1 text-[11px] text-accent-text hover:underline"
        >
          <ChevronUp className="size-3.5" aria-hidden="true" />
          Back to setup
        </button>
      </div>
      <pre className="max-h-[520px] overflow-y-auto whitespace-pre-wrap px-4 py-4 font-sans text-[12px] leading-[19px] text-foreground-secondary">
        {prompt}
      </pre>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle px-4 py-2.5">
        <p className="text-[10px] text-foreground-muted">Copy uses this complete prompt.</p>
        <Button size="sm" className="h-8 gap-1.5 px-2.5 text-[11px]" onClick={onCopy}>
          {copied ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : (
            <Clipboard className="size-3.5" aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy prompt'}
        </Button>
      </div>
      {copyError ? <p className="px-4 pb-3 text-[11px] text-danger-text">{copyError}</p> : null}
      <div className="border-t border-border-subtle px-4 py-2.5">
        <OpenKanbanBar
          onOpen={onKanban}
          progressLabel="Track implementation progress in the task Kanban."
        />
      </div>
    </section>
  )
}

function OpenKanbanBar({ onOpen, progressLabel }: { onOpen: () => void; progressLabel: string }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface px-4 py-3">
      <div>
        <h2 className="flex items-center gap-1.5 text-[12px] font-medium text-foreground">
          <Sparkles className="size-3.5 text-accent-text" aria-hidden="true" />
          Track implementation progress
        </h2>
        <p className="mt-0.5 text-[11px] text-foreground-secondary">{progressLabel}</p>
      </div>
      <Button variant="secondary" size="sm" className="gap-1.5" onClick={onOpen}>
        Open Kanban
        <ExternalLink className="size-3.5" aria-hidden="true" />
      </Button>
    </section>
  )
}
