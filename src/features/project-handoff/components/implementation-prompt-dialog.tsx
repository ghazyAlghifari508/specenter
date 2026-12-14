import { useState } from 'react'
import type { RefObject } from 'react'
import { Clipboard, Loader2 } from 'lucide-react'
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

export interface ImplementationPromptDialogProps {
  open: boolean
  prompt: string | null
  preparationError: string | null
  preparing?: boolean
  finalFocus?: RefObject<HTMLElement | null>
  onOpenChange: (open: boolean) => void
  onRetry: () => void
  title?: string
}

export function ImplementationPromptDialog({
  open,
  prompt,
  preparationError,
  preparing = false,
  finalFocus,
  onOpenChange,
  onRetry,
  title = 'Implement with AI',
}: ImplementationPromptDialogProps) {
  const toast = useToast()
  const [copyError, setCopyError] = useState<string | null>(null)
  const [copying, setCopying] = useState(false)

  async function handleCopy() {
    if (!prompt || preparing || copying) {
      return
    }
    setCopying(true)
    setCopyError(null)
    try {
      await copyText(prompt)
      toast.add({ title: 'Prompt copied.', timeout: 3500 })
      onOpenChange(false)
    } catch {
      setCopyError('Could not copy the prompt. Select the text and try copying again.')
    } finally {
      setCopying(false)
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
        className="!w-[660px] !max-w-[calc(100vw-2rem)] !max-h-[80dvh] !gap-4 overflow-hidden p-6"
      >
        <DialogHeader className="!gap-1">
          <DialogTitle className="!text-[18px] !leading-6 !font-semibold">{title}</DialogTitle>
          <DialogDescription>
            Copy this prompt into your preferred AI coding agent.
          </DialogDescription>
        </DialogHeader>

        {prompt ? (
          <pre
            aria-label="Implementation prompt"
            tabIndex={0}
            className="max-h-[min(360px,45dvh)] min-h-[min(280px,32dvh)] overflow-auto rounded-[8px] border border-border bg-surface px-4 py-3 font-mono text-[12px] leading-[19px] whitespace-pre-wrap text-foreground-secondary [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-accent"
          >
            {prompt}
          </pre>
        ) : preparing ? (
          <div
            className="flex min-h-[min(280px,32dvh)] items-center justify-center rounded-[8px] border border-border bg-surface text-[12px] text-foreground-secondary"
            role="status"
          >
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Preparing implementation prompt...
            </span>
          </div>
        ) : null}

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

        <DialogFooter className="pt-0">
          <Button
            type="button"
            size="sm"
            className="h-9 gap-1.5 px-3.5"
            disabled={!prompt || preparing || copying}
            loading={copying}
            onClick={() => void handleCopy()}
          >
            <Clipboard className="size-3.5" aria-hidden="true" />
            Copy prompt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
