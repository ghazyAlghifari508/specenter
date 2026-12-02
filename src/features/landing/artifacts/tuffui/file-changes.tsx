// TUFFUI (https://tuffui.com) · MIT License · Copyright (c) 2026 TUFFUI contributors
// Free to use. If it helps you, you can support it: https://ko-fi.com/yurigokoryan
// Adapted for Specenter: compact read-only file change summary keyed by file
// type. Hunks, apply/discard controls and review state are omitted on purpose;
// this is a product illustration, not a functional diff review.
import { FileCode, FileJson, FileText, Folder } from 'lucide-react'
import type { SimulationFileChange } from '../agent-simulation'
import { cn } from '@/lib/cn'

/** Recent changes stay in view; the header keeps the full count. */
const MAX_VISIBLE_CHANGES = 5

const STATUS_TONE: Record<SimulationFileChange['status'], string> = {
  added: 'text-success',
  modified: 'text-accent',
  deleted: 'text-danger-text',
}

/** Changed files, adapted from TuffUI's FileChanges rows. */
export function AgentFileChanges({ changes }: { changes: readonly SimulationFileChange[] }) {
  const visible = changes.slice(-MAX_VISIBLE_CHANGES)
  if (visible.length === 0) {
    return null
  }

  const groups: Array<{ directory: string; files: SimulationFileChange[] }> = []
  for (const change of visible) {
    const separator = change.path.lastIndexOf('/')
    const directory = separator > 0 ? change.path.slice(0, separator) : 'project root'
    const current = groups[groups.length - 1]
    if (current && current.directory === directory) {
      current.files.push(change)
    } else {
      groups.push({ directory, files: [change] })
    }
  }

  return (
    <section aria-label="Changed files" className="mt-2">
      <p className="flex items-baseline justify-between text-[8.5px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
        Changed files
        <span className="font-mono text-[8px] normal-case tracking-normal">{changes.length}</span>
      </p>
      <div className="mt-1 max-h-[92px] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {groups.map((group) => (
          <div key={group.directory} className="not-first:mt-1.5">
            <p className="flex items-center gap-1 text-[8.5px] text-foreground-muted">
              <Folder className="size-2.5 shrink-0" aria-hidden="true" />
              <span dir="ltr" className="min-w-0 truncate font-mono">
                {group.directory}
              </span>
            </p>
            <ul className="mt-0.5 space-y-[2px] ps-3">
              {group.files.map((change) => {
                const separator = change.path.lastIndexOf('/')
                const name = separator >= 0 ? change.path.slice(separator + 1) : change.path
                const FileIcon = name.endsWith('.json')
                  ? FileJson
                  : name.endsWith('.md')
                    ? FileText
                    : FileCode
                return (
                  <li key={change.id} className="flex items-center gap-1.5">
                    <FileIcon
                      className={cn('size-2.5 shrink-0', STATUS_TONE[change.status])}
                      aria-hidden="true"
                    />
                    <span className="sr-only">{change.status}</span>
                    <span
                      dir="ltr"
                      className="min-w-0 flex-1 truncate font-mono text-[9px] text-foreground-secondary"
                    >
                      {name}
                    </span>
                    <span dir="ltr" className="shrink-0 font-mono text-[8px] tabular-nums">
                      <span className="text-success">+{change.additions}</span>{' '}
                      <span className="text-danger-text">−{change.deletions}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
