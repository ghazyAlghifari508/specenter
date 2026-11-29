import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { PrdDocument } from '@/schemas/prd'
import type { AcCoverage, AcVersion, AcWorkspaceState, AcceptanceCriterion } from '@/schemas/ac'
import { createAcFilename, serializeAcToMarkdown } from '../domain/criteria'
export interface SourceRequirementDialogProps {
  open: boolean
  requirementId: string | null
  heading: string
  summary: string
  state?: 'current' | 'changed' | 'missing'
  onOpenChange: (open: boolean) => void
  onOpenInPrd: () => void
}

export function SourceRequirementDialog({
  open,
  requirementId,
  heading,
  summary,
  state = 'current',
  onOpenChange,
  onOpenInPrd,
}: SourceRequirementDialogProps) {
  const stateLabel =
    state === 'missing'
      ? 'Requirement no longer exists - review the AC source reference.'
      : state === 'changed'
        ? 'Source changed after these criteria were created - review current PRD content.'
        : 'Current PRD content.'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[420px]">
        <DialogHeader>
          <DialogTitle>Source requirement</DialogTitle>
          <DialogDescription>{requirementId ?? 'No linked requirement'}</DialogDescription>
        </DialogHeader>
        <div className="rounded-[9px] border border-border bg-surface-muted p-3">
          <p className="text-[13px] font-medium text-foreground">{heading}</p>
          <p className="mt-1.5 text-[12px] leading-[19px] text-foreground-secondary">{summary}</p>
          <p className="mt-2 text-[11px] text-foreground-muted">{stateLabel}</p>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={onOpenInPrd}>
            {state === 'missing' ? 'Open PRD' : 'Open in PRD →'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface CoverageReviewDialogProps {
  open: boolean
  coverage: AcCoverage
  onOpenChange: (open: boolean) => void
  onAddManually: (featureId: string | null) => void
  onGenerateMissing: () => void
}

export function CoverageReviewDialog({
  open,
  coverage,
  onOpenChange,
  onAddManually,
  onGenerateMissing,
}: CoverageReviewDialogProps) {
  const [featureId, setFeatureId] = useState('')
  const covered = coverage.totalFeatures - coverage.uncovered.length
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[440px]">
        <DialogHeader>
          <DialogTitle>Requirement coverage</DialogTitle>
          <DialogDescription>
            {coverage.totalFeatures === 0
              ? 'This project has no eligible features yet.'
              : `${covered} of ${coverage.totalFeatures} features have acceptance criteria.`}
          </DialogDescription>
        </DialogHeader>
        {coverage.uncovered.length > 0 ? (
          <div className="rounded-[9px] border border-amber-500/35 bg-amber-500/10 p-3">
            <p className="text-[12px] font-medium text-foreground">
              {coverage.uncovered.length} feature
              {coverage.uncovered.length === 1 ? '' : 's'} need criteria:
            </p>
            <ul className="mt-1.5 space-y-1 text-[12px] text-foreground-secondary">
              {coverage.uncovered.map((item) => (
                <li key={item.featureId}>
                  - {item.moduleTitle} / {item.title}
                </li>
              ))}
            </ul>
            <label
              className="mt-3 block text-[11px] text-foreground-secondary"
              htmlFor="coverage-feature"
            >
              Add criteria for
            </label>
            <select
              id="coverage-feature"
              aria-label="Uncovered feature"
              className="mt-1 h-9 w-full rounded-[7px] border border-border-input bg-input-bg px-2 text-[12px] text-foreground"
              value={featureId}
              onChange={(event) => setFeatureId(event.target.value)}
            >
              <option value="">Choose an uncovered feature</option>
              {coverage.uncovered.map((item) => (
                <option key={item.featureId} value={item.featureId}>
                  {item.moduleTitle} / {item.title}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="text-[12px] text-foreground-secondary">
            {coverage.totalFeatures === 0
              ? 'Add features in Feature Canvas before reviewing coverage.'
              : 'Every feature has at least one acceptance criterion.'}
          </p>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onAddManually(featureId || null)}>
            Add criteria manually
          </Button>
          <Button disabled={coverage.uncovered.length === 0} onClick={onGenerateMissing}>
            Generate missing criteria
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface MoveCriterionDialogProps {
  open: boolean
  criterion: AcceptanceCriterion | null
  features: Array<{ id: string; title: string }>
  onOpenChange: (open: boolean) => void
  onMove: (featureId: string | null) => void
}

export function MoveCriterionDialog({
  open,
  criterion,
  features,
  onOpenChange,
  onMove,
}: MoveCriterionDialogProps) {
  const [featureId, setFeatureId] = useState('')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[380px]">
        <DialogHeader>
          <DialogTitle>Move {criterion?.id ?? 'criterion'} to feature</DialogTitle>
          <DialogDescription>Review PRD requirement references after moving.</DialogDescription>
        </DialogHeader>
        <select
          aria-label="Target feature"
          value={featureId}
          onChange={(event) => setFeatureId(event.target.value)}
          className="h-10 w-full rounded-[8px] border border-border-input bg-input-bg px-3 text-[13px] text-foreground"
        >
          <option value="">Unlinked</option>
          {features.map((feature) => (
            <option key={feature.id} value={feature.id}>
              {feature.title}
            </option>
          ))}
        </select>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => onMove(featureId || null)}>Move criterion</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface DeleteCriterionDialogProps {
  open: boolean
  criterion: AcceptanceCriterion | null
  onOpenChange: (open: boolean) => void
  onDelete: () => void
}

export function DeleteCriterionDialog({
  open,
  criterion,
  onOpenChange,
  onDelete,
}: DeleteCriterionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[380px]">
        <DialogHeader>
          <DialogTitle>Delete {criterion?.id ?? 'criterion'}?</DialogTitle>
          <DialogDescription>
            This criterion will be removed from {criterion?.moduleTitle ?? 'its module'}. You can
            undo this action.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onDelete}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface LinkRequirementDialogProps {
  open: boolean
  criterion: AcceptanceCriterion | null
  requirements: Array<{ id: string; label: string }>
  onOpenChange: (open: boolean) => void
  onLink: (requirementId: string) => void
}

export function LinkRequirementDialog({
  open,
  criterion,
  requirements,
  onOpenChange,
  onLink,
}: LinkRequirementDialogProps) {
  const [requirementId, setRequirementId] = useState('')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[380px]">
        <DialogHeader>
          <DialogTitle>Link requirement to {criterion?.id ?? 'criterion'}</DialogTitle>
          <DialogDescription>Select a PRD requirement for traceability.</DialogDescription>
        </DialogHeader>
        <select
          aria-label="PRD requirement"
          value={requirementId}
          onChange={(event) => setRequirementId(event.target.value)}
          className="h-10 w-full rounded-[8px] border border-border-input bg-input-bg px-3 text-[13px] text-foreground"
        >
          <option value="">Select a requirement</option>
          {requirements.map((requirement) => (
            <option key={requirement.id} value={requirement.id}>
              {requirement.label}
            </option>
          ))}
        </select>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!requirementId} onClick={() => onLink(requirementId)}>
            Link requirement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface ExportAcDialogProps {
  open: boolean
  projectName: string
  prdDocument: PrdDocument | null
  featureNodes: FeatureHierarchyNode[]
  workspace: AcWorkspaceState
  onOpenChange: (open: boolean) => void
  onExportComplete?: (filename: string, markdown: string) => void
}

export function ExportAcDialog({
  open,
  projectName,
  workspace,
  prdDocument,
  featureNodes,
  onOpenChange,
  onExportComplete,
}: ExportAcDialogProps) {
  const filename = createAcFilename(projectName)

  function handleExport() {
    const markdown = serializeAcToMarkdown(
      projectName,
      workspace.criteria,
      prdDocument,
      featureNodes,
    )
    if (typeof window !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = filename
      anchor.style.display = 'none'
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 250)
    }
    onExportComplete?.(filename, markdown)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[340px]">
        <DialogHeader>
          <DialogTitle>Export</DialogTitle>
          <DialogDescription>Acceptance criteria as Markdown</DialogDescription>
        </DialogHeader>
        <div className="rounded-[9px] border border-accent bg-accent-soft/20 px-3 py-2.5">
          <p className="text-[13px] font-medium text-foreground">Markdown (.md)</p>
          <p className="text-[11px] text-foreground-secondary">{filename}</p>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleExport}>Export</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface RestoreVersionDialogProps {
  open: boolean
  version: AcVersion | null
  onOpenChange: (open: boolean) => void
  onRestore: () => void
}

export function RestoreVersionDialog({
  open,
  version,
  onOpenChange,
  onRestore,
}: RestoreVersionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[380px]">
        <DialogHeader>
          <DialogTitle>Restore version</DialogTitle>
          <DialogDescription>
            {version ? `${version.title} - revision ${version.revision}` : 'No version selected'}
          </DialogDescription>
        </DialogHeader>
        <p className="text-[12px] leading-[19px] text-foreground-secondary">
          Restoring replaces the current criteria. Earlier versions remain available, but proposals
          created from the current revision will be discarded.
        </p>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!version} onClick={onRestore}>
            Restore
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface TaskGenerationReviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onReviewCriteria: () => void
  onContinue: () => void
}

export function TaskGenerationReviewDialog({
  open,
  onOpenChange,
  onReviewCriteria,
  onContinue,
}: TaskGenerationReviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[420px]">
        <DialogHeader>
          <DialogTitle>Review source changes before generating tasks</DialogTitle>
          <DialogDescription>
            The PRD changed after these acceptance criteria were prepared.
          </DialogDescription>
        </DialogHeader>
        <p className="text-[12px] leading-[19px] text-foreground-secondary">
          You can review the affected criteria first, or continue with the current committed
          artifact. Incomplete coverage remains visible and does not block generation.
        </p>
        <DialogFooter>
          <Button variant="secondary" onClick={onReviewCriteria}>
            Review criteria
          </Button>
          <Button onClick={onContinue}>Continue anyway</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
