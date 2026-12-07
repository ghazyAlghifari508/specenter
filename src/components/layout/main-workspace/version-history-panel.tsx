import { PanelLeftClose } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface WorkspaceVersionSummary {
  id: string
  title: string
  createdAt: string
}

export type VersionHistoryArtifact = 'prd' | 'ac' | 'tasks'

const EMPTY_STATE_DESCRIPTION: Record<VersionHistoryArtifact, string> = {
  prd: 'Previous versions will appear here as you refine your document.',
  ac: 'Previous versions will appear here as you refine your acceptance criteria.',
  tasks: 'Previous versions will appear here as your task plan evolves.',
}

export interface VersionHistoryPanelProps {
  versions: readonly WorkspaceVersionSummary[]
  selectedVersionId: string | null
  artifact?: VersionHistoryArtifact
  onSelectCurrent: () => void
  onSelectVersion: (versionId: string) => void
  onClose: () => void
}

function timestampValue(value: string): number {
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed
}

export function formatVersionTimestamp(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function getDateHeading(value: string, now = new Date()): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Earlier'

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const versionDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())

  if (versionDay.getTime() === today.getTime()) return 'Today'
  if (versionDay.getTime() === yesterday.getTime()) return 'Yesterday'
  return date.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })
}

export function VersionHistoryPanel({
  versions,
  selectedVersionId,
  artifact = 'prd',
  onSelectCurrent,
  onSelectVersion,
  onClose,
}: VersionHistoryPanelProps) {
  const ordered = [...versions].sort(
    (left, right) => timestampValue(right.createdAt) - timestampValue(left.createdAt),
  )
  const groups = ordered.reduce<Array<{ heading: string; versions: WorkspaceVersionSummary[] }>>(
    (result, version) => {
      const heading = getDateHeading(version.createdAt)
      const previous = result[result.length - 1]
      if (previous?.heading === heading) previous.versions.push(version)
      else result.push({ heading, versions: [version] })
      return result
    },
    [],
  )

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-surface text-foreground">
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3.5">
        <h2 className="text-[15px] leading-[22px] font-medium text-foreground">Version history</h2>
        <button
          type="button"
          aria-label="Close version history sidebar"
          title="Close version history sidebar"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <PanelLeftClose className="size-4" aria-hidden="true" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
        {groups.length === 0 ? (
          <div
            data-testid="version-history-empty-state"
            className="flex min-h-full flex-col items-center justify-center px-3.5 py-6 text-center"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 112 112"
              fill="none"
              aria-hidden="true"
              className="history-empty-art size-[108px] shrink-0"
            >
              <path
                d="M31 15H65L83 33V87
                   C83 90.3 80.3 93 77 93
                   H31
                   C27.7 93 25 90.3 25 87
                   V21
                   C25 17.7 27.7 15 31 15Z"
                fill="var(--history-paper)"
                stroke="var(--history-outline)"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />

              <path
                d="M65 15V28
                   C65 30.8 67.2 33 70 33
                   H83"
                fill="var(--history-fold)"
                stroke="var(--history-outline)"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />

              <path
                d="M36 30H52"
                stroke="var(--history-heading)"
                strokeWidth="4"
                strokeLinecap="round"
              />

              <path
                d="M36 44H71
                   M36 53H66
                   M36 62H70
                   M36 71H56
                   M36 80H49"
                stroke="var(--history-line)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              <circle cx="82" cy="81" r="20" fill="var(--history-symbol-surface)" />

              <path
                d="M72 76
                   A11 11 0 1 1 73 88"
                stroke="var(--history-symbol)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />

              <path
                d="M71 70V77H78"
                stroke="var(--history-symbol)"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              <path
                d="M83 74V81L88 84"
                stroke="var(--history-symbol)"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <h3 className="mt-4 text-[18px] leading-[26px] font-medium text-foreground">
              No revisions yet
            </h3>
            <p className="mt-2 max-w-[250px] text-[14px] leading-[22px] text-foreground-secondary">
              {EMPTY_STATE_DESCRIPTION[artifact]}
            </p>
          </div>
        ) : (
          <>
            <button
              type="button"
              aria-pressed={selectedVersionId === null}
              onClick={onSelectCurrent}
              className={cn(
                'flex min-h-10 w-full items-center rounded-[7px] px-2.5 py-2 text-left text-[14px] leading-5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                selectedVersionId === null
                  ? 'bg-surface-selected text-foreground'
                  : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
              )}
            >
              Current version
            </button>

            <div className="mt-3 space-y-3">
              {groups.map((group) => (
                <section key={group.heading} aria-label={group.heading}>
                  <h3 className="px-2.5 pt-1 pb-1.5 text-[12px] font-medium text-foreground-muted">
                    {group.heading}
                  </h3>
                  <div className="space-y-0.5">
                    {group.versions.map((version) => (
                      <button
                        key={version.id}
                        type="button"
                        aria-pressed={selectedVersionId === version.id}
                        onClick={() => onSelectVersion(version.id)}
                        className={cn(
                          'flex min-h-12 w-full flex-col justify-center rounded-[7px] px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                          selectedVersionId === version.id
                            ? 'bg-surface-selected text-foreground'
                            : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
                        )}
                      >
                        <span className="w-full truncate text-[14px] leading-5 font-medium text-foreground">
                          {version.title}
                        </span>
                        <time
                          className="mt-0.5 text-[12px] text-foreground-secondary"
                          dateTime={version.createdAt}
                        >
                          {formatVersionTimestamp(version.createdAt)}
                        </time>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
