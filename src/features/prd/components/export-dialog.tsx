import { Check, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { PrdJsonNode } from '@/schemas/prd'
import { createSafePrdFilename, serializePrdJsonToMarkdown } from '../editor/editor-extensions'

export interface ExportPrdDialogProps {
  open: boolean
  projectName: string
  getCurrentContent: () => PrdJsonNode
  onOpenChange: (open: boolean) => void
  onExportComplete?: (filename: string, markdown: string) => void
}

export function ExportPrdDialog({
  open,
  projectName,
  getCurrentContent,
  onOpenChange,
  onExportComplete,
}: ExportPrdDialogProps) {
  const filename = createSafePrdFilename(projectName)

  function handleExportConfirm() {
    const content = getCurrentContent()
    const markdown = serializePrdJsonToMarkdown(content)

    if (typeof window !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([`${markdown}\n`], { type: 'text/markdown;charset=utf-8' })
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = filename
      anchor.style.display = 'none'
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl)
      }, 250)
    }

    onExportComplete?.(filename, markdown)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[340px]">
        <DialogHeader>
          <DialogTitle>Export</DialogTitle>
          <DialogDescription>Product Requirements Document</DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between rounded-[9px] border border-accent bg-accent-soft/20 px-3 py-2.5">
          <div>
            <p className="text-[13px] font-medium text-foreground">Markdown (.md)</p>
            <p className="text-[11px] text-foreground-secondary">{filename}</p>
          </div>
          <span className="inline-flex size-5 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <Check className="size-3.5" aria-hidden="true" />
          </span>
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" variant="primary" onClick={handleExportConfirm} className="gap-1.5">
            <Download className="size-3.5" aria-hidden="true" />
            <span>Export</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
