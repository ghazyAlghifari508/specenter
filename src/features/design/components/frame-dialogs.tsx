import { useEffect, useMemo, useRef, useState } from 'react'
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
import {
  preparePrototypePreviewHtml,
  validatePrototypeNavigationMessage,
  type PrototypePreviewSession,
} from '../domain/prototype-navigation'

export interface DesignFramePreviewDialogProps {
  session: PrototypePreviewSession | null
  screens: readonly DesignScreen[]
  htmlByScreenId: ReadonlyMap<string, string>
  featureTitles?: ReadonlyMap<string, string>
  onNavigate: (screenId: string) => void
  onClose: () => void
}

/**
 * Full-size Preview (p3 §20; R38.43): the active canonical document at its
 * actual device viewport inside the same dialog. Preview-only preparation
 * strips untrusted markup, resolves legacy labels, and injects one trusted
 * navigation bridge; the iframe keeps an opaque origin (`allow-scripts`
 * only, never `allow-same-origin`). Navigating swaps the document and its
 * metadata without touching the canvas, the artifact, or the app route.
 */
export function DesignFramePreviewDialog({
  session,
  screens,
  htmlByScreenId,
  featureTitles,
  onNavigate,
  onClose,
}: DesignFramePreviewDialogProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const activeScreen = session
    ? (screens.find((screen) => screen.id === session.activeScreenId) ?? null)
    : null
  const html = activeScreen ? (htmlByScreenId.get(activeScreen.id) ?? '') : ''
  const displayHtml = useMemo(() => prepareFrameHtmlForDisplay(html), [html])
  const allowedScreenIds = useMemo(() => new Set(screens.map((screen) => screen.id)), [screens])
  const preparedHtml = useMemo(() => {
    if (!session || !activeScreen) return ''
    return preparePrototypePreviewHtml({
      html: displayHtml,
      screens,
      sessionId: session.sessionId,
      activeScreenId: activeScreen.id,
      ...(featureTitles ? { featureTitles } : {}),
    })
  }, [session, activeScreen, displayHtml, screens, featureTitles])

  useEffect(() => {
    if (!session) return
    const { sessionId, activeScreenId } = session
    function handleMessage(event: MessageEvent) {
      if (event.source !== iframeRef.current?.contentWindow) return
      const target = validatePrototypeNavigationMessage({
        data: event.data,
        sessionId,
        activeScreenId,
        allowedScreenIds,
      })
      if (target && target !== activeScreenId) onNavigate(target)
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [session, allowedScreenIds, onNavigate])

  // Actual rendered size (R38.35.1 Part B): full-page height for
  // document-style screens, device viewport for app-shell screens.
  const displaySize = activeScreen ? resolveFrameDisplaySize(activeScreen, html) : null
  const deviceLabel = activeScreen
    ? DESIGN_DEVICE_LABELS[
        activeScreen.device ?? deviceForViewport(resolveScreenViewport(activeScreen))
      ]
    : ''

  return (
    <Dialog
      open={session !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        data-testid="frame-preview-dialog"
        className="max-h-[calc(100vh-3rem)] w-auto max-w-[calc(100vw-2rem)] overflow-hidden"
      >
        {activeScreen && displaySize ? (
          <>
            <DialogHeader>
              <DialogTitle>{activeScreen.name}</DialogTitle>
              <DialogDescription>
                {deviceLabel} · {displaySize.width}×{displaySize.height} · preview is isolated from
                the workspace
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 overflow-auto rounded-[8px] border border-border">
              <iframe
                key={activeScreen.id}
                ref={iframeRef}
                title={activeScreen.name}
                sandbox="allow-scripts"
                srcDoc={preparedHtml}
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
