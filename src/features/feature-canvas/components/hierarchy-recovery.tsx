import { Link } from '@tanstack/react-router'
import { AlertCircle, Layers, Plus, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { BrandMark } from '@/components/shared/brand-mark'
import { Button, getButtonClassName } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Select, type SelectOption } from '@/components/ui/select'
import type { FeatureHierarchyNode } from '../domain/hierarchy-schema'

export interface EmptyHierarchyStateProps {
  projectName: string
  onAddFirstModule: () => void
}

export function EmptyHierarchyState({ projectName, onAddFirstModule }: EmptyHierarchyStateProps) {
  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <div className="max-w-[420px] rounded-[14px] border border-border bg-surface-elevated p-6 text-center shadow-[var(--shadow-composer)]">
        <div className="mx-auto mb-3 inline-flex size-10 items-center justify-center rounded-[10px] bg-accent-soft text-accent">
          <Layers className="size-5" aria-hidden="true" />
        </div>
        <h2 className="text-[16px] font-medium text-foreground">No modules or features yet</h2>
        <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">
          Start mapping out <span className="font-medium text-foreground">{projectName}</span> by
          creating your first feature module.
        </p>
        <div className="mt-4 flex justify-center">
          <Button type="button" variant="primary" onClick={onAddFirstModule} className="gap-1.5">
            <Plus className="size-4" aria-hidden="true" />
            <span>Add module</span>
          </Button>
        </div>
      </div>
    </div>
  )
}

export interface FeatureLoadFailureStateProps {
  projectId: string
  projectName?: string
  message: string
  onRetry: () => void
}

export function FeatureLoadFailureState({
  projectId,
  projectName,
  message,
  onRetry,
}: FeatureLoadFailureStateProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-[50px] items-center justify-between border-b border-border bg-surface px-5">
        <Link to="/app" className="inline-flex items-center gap-2 text-[14px] font-medium">
          <BrandMark size={22} />
          <span>Specenter</span>
          {projectName ? (
            <>
              <span className="text-foreground-muted">/</span>
              <span className="text-foreground-secondary">{projectName}</span>
            </>
          ) : null}
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-[440px] rounded-[14px] border border-border bg-surface-elevated p-6 text-center shadow-[var(--shadow-composer)]">
          <div className="mx-auto mb-3 inline-flex size-10 items-center justify-center rounded-[10px] bg-danger-soft text-danger-text">
            <AlertCircle className="size-5" aria-hidden="true" />
          </div>
          <h1 className="text-[17px] font-medium text-foreground">
            Couldn&apos;t load your features
          </h1>
          <p className="mt-1.5 text-[13px] leading-[19px] text-foreground-secondary">{message}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Button type="button" variant="primary" onClick={onRetry} className="gap-1.5">
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Try again</span>
            </Button>
            <Link
              to="/projects/$projectId/tech-stack"
              params={{ projectId }}
              className={getButtonClassName({ variant: 'secondary' })}
            >
              Back to Tech Stack
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}

export interface InvalidParentRepairDialogProps {
  open: boolean
  nodes: readonly FeatureHierarchyNode[]
  invalidNodeIds: readonly string[]
  onOpenChange: (open: boolean) => void
  onCommitRepairs: (repairs: Record<string, string>) => string | null
}

function InvalidParentRepairInner({
  nodes,
  invalidNodeIds,
  onOpenChange,
  onCommitRepairs,
}: Omit<InvalidParentRepairDialogProps, 'open'>) {
  const root = nodes.find((n) => n.kind === 'project')
  const invalidNodes = useMemo(
    () => nodes.filter((n) => invalidNodeIds.includes(n.id)),
    [invalidNodeIds, nodes],
  )
  const moduleOptions: SelectOption[] = useMemo(
    () => nodes.filter((n) => n.kind === 'module').map((m) => ({ value: m.id, label: m.title })),
    [nodes],
  )
  const featureOptions: SelectOption[] = useMemo(
    () => nodes.filter((n) => n.kind === 'feature').map((f) => ({ value: f.id, label: f.title })),
    [nodes],
  )

  const [repairs, setRepairs] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const item of invalidNodes) {
      if (item.kind === 'module' && root) {
        initial[item.id] = root.id
      } else if (item.kind === 'feature' && moduleOptions[0]) {
        initial[item.id] = moduleOptions[0].value
      } else if (item.kind === 'subfeature' && featureOptions[0]) {
        initial[item.id] = featureOptions[0].value
      }
    }
    return initial
  })
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const submitError = onCommitRepairs(repairs)
    if (submitError) {
      setError(submitError)
      return
    }
    onOpenChange(false)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Repair hierarchy connections</DialogTitle>
        <DialogDescription>
          Assign a valid parent for each disconnected item before generating your PRD.
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[280px] space-y-3 overflow-y-auto pr-1">
        {invalidNodes.map((node) => {
          const options: SelectOption[] =
            node.kind === 'module' && root
              ? [{ value: root.id, label: root.title }]
              : node.kind === 'feature'
                ? moduleOptions
                : featureOptions

          return (
            <Field key={node.id} label={`${node.title} (${node.kind})`}>
              <Select
                options={options}
                value={repairs[node.id] ?? ''}
                onValueChange={(next) => {
                  if (!next) {
                    return
                  }
                  setRepairs((prev) => ({ ...prev, [node.id]: next }))
                  if (error) {
                    setError(null)
                  }
                }}
                placeholder="Choose parent"
              />
            </Field>
          )
        })}
      </div>

      {error ? <p className="text-[12px] text-danger-text">{error}</p> : null}

      <DialogFooter>
        <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" variant="primary">
          Apply fixes
        </Button>
      </DialogFooter>
    </form>
  )
}

export function InvalidParentRepairDialog({
  open,
  nodes,
  invalidNodeIds,
  onOpenChange,
  onCommitRepairs,
}: InvalidParentRepairDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <InvalidParentRepairInner
            key={invalidNodeIds.join(',')}
            nodes={nodes}
            invalidNodeIds={invalidNodeIds}
            onOpenChange={onOpenChange}
            onCommitRepairs={onCommitRepairs}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
