import { ArrowLeft, Clipboard, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ProjectHandoffTopbar } from '@/components/layout/project-handoff/project-handoff-topbar'
import type { ExportArtifactKind, ExportSnapshot } from '../domain/export-snapshot'

export interface FilePreviewPageProps {
  projectName: string
  snapshot: ExportSnapshot
  activePath: string
  copying: boolean
  onSelect: (path: string) => void
  onBack: () => void
  onCopy: () => void
  onEditArtifact: (kind: ExportArtifactKind) => void
}

export function FilePreviewPage({
  projectName,
  snapshot,
  activePath,
  copying,
  onSelect,
  onBack,
  onCopy,
  onEditArtifact,
}: FilePreviewPageProps) {
  const activeFile = snapshot.files.find((file) => file.path === activePath) ?? snapshot.files[0]
  if (!activeFile) {
    return null
  }
  const editableKinds = snapshot.selectedArtifacts
  const isCombined = activeFile.artifactKind === 'combined'

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <ProjectHandoffTopbar projectName={projectName} backLabel="Back to export" onBack={onBack} />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="border-b border-border bg-surface px-3 py-3 lg:w-[260px] lg:shrink-0 lg:border-b-0 lg:border-r">
          <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-foreground-muted">
            Package files — {snapshot.fileCount}
          </p>
          <label className="mt-3 block text-[10px] text-foreground-muted lg:hidden">
            Choose package file
            <select
              value={activeFile.path}
              onChange={(event) => onSelect(event.target.value)}
              className="mt-1 h-8 w-full rounded-[6px] border border-border-strong bg-surface px-2 text-[11px] text-foreground"
            >
              {snapshot.files.map((file) => (
                <option key={file.path} value={file.path}>
                  {file.name}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-3 hidden space-y-1 lg:block">
            {snapshot.files.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() => onSelect(file.path)}
                aria-current={file.path === activeFile.path ? 'page' : undefined}
                className={`flex w-full items-center gap-1.5 rounded-[5px] px-2 py-1.5 text-left text-[11px] ${
                  file.path === activeFile.path
                    ? 'bg-accent-subtle text-accent-text'
                    : 'text-foreground-secondary hover:bg-surface-hover'
                }`}
              >
                <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{file.name}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onBack}
            className="mt-3 inline-flex items-center gap-1 text-[11px] text-foreground-secondary hover:text-foreground lg:hidden"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to export
          </button>
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <div className="min-w-0">
              <p className="truncate font-mono text-[12px] text-foreground">{activeFile.name}</p>
              <p className="text-[10px] text-foreground-muted">Read-only</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {isCombined ? (
                <select
                  aria-label="Edit source artifact"
                  defaultValue=""
                  onChange={(event) => {
                    const value = event.target.value
                    if (
                      value === 'prd' ||
                      value === 'ac' ||
                      value === 'design' ||
                      value === 'tasks'
                    ) {
                      onEditArtifact(value)
                    }
                  }}
                  className="h-8 rounded-[6px] border border-border-strong bg-surface px-2 text-[11px] text-foreground"
                >
                  <option value="" disabled>
                    Edit in workspace
                  </option>
                  {editableKinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind === 'prd'
                        ? 'Spec'
                        : kind === 'ac'
                          ? 'Acceptance Criteria'
                          : kind === 'design'
                            ? 'Design'
                            : 'Tasks'}
                    </option>
                  ))}
                </select>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-8 px-2.5 text-[11px]"
                  onClick={() => {
                    if (
                      activeFile.artifactKind === 'prd' ||
                      activeFile.artifactKind === 'ac' ||
                      activeFile.artifactKind === 'design' ||
                      activeFile.artifactKind === 'tasks'
                    ) {
                      onEditArtifact(activeFile.artifactKind)
                    }
                  }}
                >
                  Edit in workspace
                </Button>
              )}
              <Button
                size="sm"
                className="h-8 gap-1.5 px-2.5 text-[11px]"
                onClick={onCopy}
                loading={copying}
              >
                <Clipboard className="size-3.5" aria-hidden="true" />
                Copy Markdown
              </Button>
            </div>
          </header>
          <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap px-4 py-5 font-sans text-[12px] leading-[20px] text-foreground-secondary">
            {activeFile.content}
          </pre>
        </main>
      </div>
    </div>
  )
}
