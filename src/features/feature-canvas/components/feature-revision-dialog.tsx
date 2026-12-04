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
import { Textarea } from '@/components/ui/textarea'
import { commandAddNode } from '../domain/hierarchy-commands'
import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '../domain/hierarchy-schema'

interface FeatureRevisionProposal {
  baseRevision: string
  nextState: ProjectFeatureCanvasState
  kind: Exclude<FeatureHierarchyNode['kind'], 'project'>
  nodeId: string
  parentTitle: string
  title: string
}

export interface FeatureRevisionDialogProps {
  open: boolean
  canvasState: ProjectFeatureCanvasState | null
  nodes: readonly FeatureHierarchyNode[]
  targetNodeId: string | null
  onOpenChange: (open: boolean) => void
  onApply: (nextState: ProjectFeatureCanvasState, addedNodeId: string) => void
}

function getProposedTitle(instruction: string): string {
  const match = instruction.match(
    /\b(?:add|create|include|introduce)\s+(.+?)(?:\s+(?:and|under|within|inside)\s+|[.!?]|$)/i,
  )
  const title = match?.[1]?.trim().replace(/^['"`]|['"`]$/g, '')
  if (!title) {
    return 'AI-proposed update'
  }
  return title.charAt(0).toLocaleUpperCase() + title.slice(1)
}

export function FeatureRevisionDialog({
  open,
  canvasState,
  nodes,
  targetNodeId,
  onOpenChange,
  onApply,
}: FeatureRevisionDialogProps) {
  const [instruction, setInstruction] = useState('')
  const [proposal, setProposal] = useState<FeatureRevisionProposal | null>(null)
  const [error, setError] = useState<string | null>(null)

  function resetAndClose() {
    setInstruction('')
    setProposal(null)
    setError(null)
    onOpenChange(false)
  }

  function createProposal() {
    if (!canvasState || !instruction.trim()) {
      return
    }

    const root = nodes.find((node) => node.kind === 'project')
    const target = nodes.find((node) => node.id === targetNodeId) ?? root
    if (!root || !target) {
      setError('The generated feature hierarchy is not available yet.')
      return
    }

    let kind: FeatureRevisionProposal['kind']
    let parentId: string
    if (target.kind === 'project') {
      kind = 'module'
      parentId = root.id
    } else if (target.kind === 'module') {
      kind = 'feature'
      parentId = target.id
    } else if (target.kind === 'feature') {
      kind = 'subfeature'
      parentId = target.id
    } else {
      kind = 'subfeature'
      parentId = target.parentId ?? root.id
    }

    const parent = nodes.find((node) => node.id === parentId)
    if (!parent) {
      setError('The selected feature context is no longer available.')
      return
    }

    const title = getProposedTitle(instruction.trim())
    const result = commandAddNode(canvasState, {
      kind,
      parentId,
      title,
      description: 'Added from a reviewed AI revision proposal.',
      priority: kind === 'feature' || kind === 'subfeature' ? 'must-have' : null,
    })

    if (!result.ok || !result.nextState) {
      setError(result.error ?? 'The proposal could not be prepared.')
      return
    }

    const addedNode = result.nextState.nodes.find(
      (node) => !canvasState.nodes.some((current) => current.id === node.id),
    )
    if (!addedNode) {
      setError('The proposal did not produce a feature change.')
      return
    }

    setError(null)
    setProposal({
      baseRevision: canvasState.hierarchyRevision,
      nextState: result.nextState,
      kind,
      nodeId: addedNode.id,
      parentTitle: parent.title,
      title,
    })
  }

  function applyProposal() {
    if (!proposal || !canvasState) {
      return
    }
    if (proposal.baseRevision !== canvasState.hierarchyRevision) {
      setProposal(null)
      setError('The feature hierarchy changed. Create a fresh proposal to review it.')
      return
    }
    onApply(proposal.nextState, proposal.nodeId)
    setInstruction('')
    setProposal(null)
    setError(null)
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? undefined : resetAndClose())}>
      <DialogContent className="w-[480px] max-w-[calc(100vw-2rem)]">
        <DialogHeader>
          <DialogTitle>Revise features with AI</DialogTitle>
          <DialogDescription>
            Describe a hierarchy change. Review the proposal before it updates this canvas.
          </DialogDescription>
        </DialogHeader>

        {proposal ? (
          <div
            data-testid="feature-revision-proposal"
            className="space-y-3 rounded-[9px] border border-border bg-surface-muted/50 p-3"
          >
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
              Demo proposal
            </p>
            <p className="text-[12px] leading-5 text-foreground-secondary">{instruction.trim()}</p>
            <p className="text-[13px] font-medium text-foreground">
              Add {proposal.kind}: {proposal.title}
            </p>
            <p className="text-[12px] text-foreground-secondary">Under {proposal.parentTitle}</p>
            <p className="text-[11px] text-foreground-muted">
              This local fixture previews the review flow; no AI request is sent.
            </p>
          </div>
        ) : (
          <label className="space-y-1.5 text-[12px] font-medium text-foreground">
            Describe the feature change
            <Textarea
              aria-label="Describe the feature change"
              value={instruction}
              onChange={(event) => {
                setInstruction(event.target.value)
                setError(null)
              }}
              placeholder="Add recurring expenses under Transactions..."
              rows={4}
            />
          </label>
        )}

        {error ? (
          <p role="alert" className="text-[12px] text-danger-text">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          {proposal ? (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setProposal(null)
                  setError(null)
                }}
              >
                Refine request
              </Button>
              <Button type="button" variant="secondary" onClick={resetAndClose}>
                Discard proposal
              </Button>
              <Button type="button" onClick={applyProposal}>
                Apply proposal
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="secondary" onClick={resetAndClose}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={createProposal}
                disabled={!instruction.trim() || !canvasState}
              >
                Generate proposal
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
