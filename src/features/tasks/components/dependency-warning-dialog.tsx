import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export function DependencyWarningDialog() {
  const warning = useTaskWorkspaceStore((state) => state.pendingWarning)
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const acknowledge = useTaskWorkspaceStore((state) => state.acknowledgeWarning)
  const cancel = useTaskWorkspaceStore((state) => state.cancelWarning)
  const byId = new Map((workspace?.tasks ?? []).map((task) => [task.id, task]))

  return (
    <Dialog open={Boolean(warning)} onOpenChange={(open) => !open && cancel()}>
      <DialogContent className="w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-warning-text" aria-hidden="true" />
            Unfinished prerequisites
          </DialogTitle>
          <DialogDescription>
            {warning?.message ?? 'Review the dependency order.'}
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-2 rounded-[8px] border border-border bg-surface p-3">
          {(warning?.unfinishedPrerequisiteIds ?? []).map((id) => {
            const task = byId.get(id)
            return (
              <li key={id} className="flex items-center justify-between text-[12px]">
                <span className="text-foreground-secondary">
                  {task?.displayId ?? id} — {task?.title ?? 'Missing task'}
                </span>
                <span className="rounded-full border border-border-subtle px-2 py-0.5 text-[10px] text-foreground-muted">
                  {task?.status ?? '—'}
                </span>
              </li>
            )
          })}
        </ul>
        <p className="text-[11px] text-foreground-muted">
          The status stays unchanged unless you deliberately confirm that the work was completed
          outside the planned order. A review flag remains on the task.
        </p>
        <DialogFooter>
          <Button variant="secondary" size="sm" onClick={cancel}>
            Keep current status
          </Button>
          <Button size="sm" onClick={acknowledge}>
            Mark Done anyway
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
