import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { DesignScreen } from '@/schemas/design'
import {
  DESIGN_DEVICE_LABELS,
  deviceForViewport,
  resolveScreenViewport,
} from '../domain/canvas-layout'
import { prepareFrameHtmlForDisplay, resolveFrameDisplaySize } from '../domain/frame-document'

export interface DesignFramePreviewDialogProps {
  screen: DesignScreen | null
  html: string
  onClose: () => void
}

/**
 * Full-size Preview (p3 §20): the same canonical document, at the same
 * device viewport, in the same fully-sandboxed iframe — with safe local
 * scrolling/interaction (§23). The iframe receives the R38.36.3
 * display preparation (scrollbar chrome hidden, §6) while scrolling
 * stays functional; the canonical document shown in Code is untouched.
 * The dialog primitive restores focus to the trigger on close; canvas
 * state is untouched.
 */
export function DesignFramePreviewDialog({ screen, html, onClose }: DesignFramePreviewDialogProps) {
  // Actual rendered size (R38.35.1 Part B): full-page height for
  // document-style screens, device viewport for app-shell screens.
  const displaySize = screen ? resolveFrameDisplaySize(screen, html) : null
  const deviceLabel = screen
    ? DESIGN_DEVICE_LABELS[screen.device ?? deviceForViewport(resolveScreenViewport(screen))]
    : ''

  return (
    <Dialog
      open={screen !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        data-testid="frame-preview-dialog"
        className="max-h-[calc(100vh-3rem)] w-auto max-w-[calc(100vw-2rem)] overflow-hidden"
      >
        {screen && displaySize ? (
          <>
            <DialogHeader>
              <DialogTitle>{screen.name}</DialogTitle>
              <DialogDescription>
                {deviceLabel} · {displaySize.width}×{displaySize.height} · preview is isolated from
                the workspace
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 overflow-auto rounded-[8px] border border-border">
              <iframe
                title={screen.name}
                sandbox=""
                srcDoc={prepareFrameHtmlForDisplay(html)}
                data-testid="frame-preview-iframe"
                className="block border-0 bg-white"
                style={{ width: displaySize.width, height: displaySize.height }}
              />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export interface DesignFrameCodeDialogProps {
  screen: DesignScreen | null
  html: string
  onClose: () => void
}

/**
 * Read-only HTML inspection (p3 §22): the exact canonical document the
 * frame renders, monospace and scrollable, with a working Copy button.
 * No editor, no execution.
 */
export function DesignFrameCodeDialog({ screen, html, onClose }: DesignFrameCodeDialogProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    return () => {
      window.clearTimeout(timerRef.current ?? undefined)
    }
  }, [])

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(html)
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = html
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        textarea.remove()
      }
      setCopied(true)
      window.clearTimeout(timerRef.current ?? undefined)
      timerRef.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Dialog
      open={screen !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent data-testid="frame-code-dialog" className="w-[min(780px,calc(100vw-2rem))]">
        {screen ? (
          <>
            <DialogHeader>
              <DialogTitle>HTML source — {screen.name}</DialogTitle>
              <DialogDescription>
                The exact document rendered in this frame. Read-only.
              </DialogDescription>
            </DialogHeader>
            <pre
              data-testid="frame-html-source"
              className="max-h-[58vh] overflow-auto rounded-[8px] border border-border bg-background p-4 font-mono text-[11px] leading-relaxed whitespace-pre text-foreground"
            >
              {html}
            </pre>
            <div className="flex justify-end">
              <Button type="button" size="sm" onClick={() => void handleCopy()}>
                {copied ? (
                  <Check className="size-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
                {copied ? 'Copied' : 'Copy HTML'}
              </Button>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
