import { useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Check, Clipboard, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { copyText } from '@/lib/clipboard'
import { getCliSetupView } from '@/features/project-handoff/domain/cli-capabilities'

export interface ImplementationPromptDialogProps {
  open: boolean
  /** Project name shown in the handoff header. */
  projectName?: string | null
  prompt: string | null
  preparationError: string | null
  preparing?: boolean
  finalFocus?: RefObject<HTMLElement | null>
  onOpenChange: (open: boolean) => void
  onRetry: () => void
  title?: string
}

function SetupSection({
  command,
  note,
  onCopy,
}: {
  command: string
  note: string | null
  onCopy: () => Promise<void>
}) {
  const [copied, setCopied] = useState(false)
  const [copying, setCopying] = useState(false)

  async function handleCopy() {
    if (copying) return
    setCopying(true)
    try {
      await onCopy()
      setCopied(true)
    } catch {
      // The prompt-level error surface reports clipboard failures; the setup row
      // simply keeps its copy control available for another attempt.
      setCopied(false)
    } finally {
      setCopying(false)
    }
  }

  return (
    <section aria-label="CLI setup" className="flex flex-col gap-1.5">
      <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
        CLI setup
      </p>
      <div className="flex items-center gap-2 rounded-[8px] border border-border bg-surface-muted px-3 py-2">
        <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground-secondary">
          {command}
        </code>
        <button
          type="button"
          aria-label="Copy CLI setup command"
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-surface px-2 text-[12px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => void handleCopy()}
        >
          {copied ? (
            <Check className="size-3.5 text-success" aria-hidden="true" />
          ) : (
            <Clipboard className="size-3.5" aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {note ? <p className="text-[12px] leading-4 text-foreground-muted">{note}</p> : null}
    </section>
  )
}

export function ImplementationPromptDialog({
  open,
  projectName,
  prompt,
  preparationError,
  preparing = false,
  finalFocus,
  onOpenChange,
  onRetry,
  title = 'Implement with AI',
}: ImplementationPromptDialogProps) {
  const toast = useToast()
  const setup = getCliSetupView()
  const copyLockRef = useRef(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [copying, setCopying] = useState(false)

  async function handleCopyPrompt() {
    if (!prompt || preparing || copying || copyLockRef.current) {
      return
    }
    copyLockRef.current = true
    setCopying(true)
    setCopyError(null)
    try {
      await copyText(prompt)
      toast.add({ title: 'Prompt copied.', timeout: 3500 })
      onOpenChange(false)
    } catch {
      setCopyError('Could not copy the prompt. Select the text and try copying again.')
    } finally {
      copyLockRef.current = false
      setCopying(false)
    }
  }

  async function handleCopySetup() {
    try {
      await copyText(setup.command)
      toast.add({ title: 'Install command copied.', timeout: 3500 })
    } catch {
      toast.add({
        type: 'error',
        title: 'Could not copy the install command.',
        description: 'Select the command and copy it manually.',
        timeout: 5000,
      })
      throw new Error('copy failed')
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setCopyError(null)
          setCopying(false)
        }
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent
        finalFocus={finalFocus}
        className="!w-[660px] !max-w-[calc(100vw-2rem)] !max-h-[85dvh] !gap-4 overflow-hidden p-6"
      >
        <DialogHeader className="!gap-1">
          <DialogTitle className="!text-[18px] !leading-6 !font-semibold">{title}</DialogTitle>
          <DialogDescription>Connect your coding agent to this project.</DialogDescription>
        </DialogHeader>

        <section aria-label="Project" className="flex flex-col gap-1">
          <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            Project
          </p>
          <p className="text-[14px] leading-5 text-foreground">
            {projectName?.trim() || 'This project'}
          </p>
        </section>

        <SetupSection command={setup.command} note={setup.note} onCopy={handleCopySetup} />

        <section aria-label="Agent instructions" className="flex min-h-0 flex-1 flex-col gap-1.5">
          <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            Agent instructions
          </p>
          {prompt ? (
            <pre
              aria-label="Implementation prompt"
              tabIndex={0}
              className="max-h-[min(300px,36dvh)] min-h-[min(200px,24dvh)] overflow-auto rounded-[8px] border border-border bg-surface px-4 py-3 font-mono text-[12px] leading-[19px] whitespace-pre-wrap text-foreground-secondary [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-accent"
            >
              {prompt}
            </pre>
          ) : preparing ? (
            <div
              className="flex min-h-[min(200px,24dvh)] items-center justify-center rounded-[8px] border border-border bg-surface text-[12px] text-foreground-secondary"
              role="status"
            >
              <span className="inline-flex items-center gap-2">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Preparing implementation prompt...
              </span>
            </div>
          ) : (
            <div className="min-h-[min(120px,16dvh)] rounded-[8px] border border-border bg-surface" />
          )}
        </section>

        {preparationError ? (
          <div className="flex items-center justify-between gap-3 text-[12px]" role="alert">
            <p className="text-danger-text">{preparationError}</p>
            <button
              type="button"
              className="shrink-0 font-medium text-accent-text underline underline-offset-2"
              onClick={onRetry}
            >
              Retry
            </button>
          </div>
        ) : null}
        {copyError ? (
          <p className="text-[12px] text-danger-text" role="alert" aria-live="polite">
            {copyError}
          </p>
        ) : null}

        <DialogFooter className="flex-row items-center justify-between gap-3 pt-0 sm:justify-between">
          <a
            href={setup.documentationPath}
            className="text-[13px] font-medium text-foreground-secondary underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-sm"
          >
            CLI documentation
          </a>
          <Button
            type="button"
            size="sm"
            className="h-9 gap-1.5 px-3.5"
            disabled={!prompt || preparing || copying}
            loading={copying}
            onClick={() => void handleCopyPrompt()}
          >
            <Clipboard className="size-3.5" aria-hidden="true" />
            Copy prompt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
