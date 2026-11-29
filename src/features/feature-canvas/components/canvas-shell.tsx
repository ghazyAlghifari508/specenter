import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  Check,
  LayoutGrid,
  ListTree,
  Loader2,
  Redo2,
  RefreshCw,
  Undo2,
  WifiOff,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { BrandMark } from '@/components/shared/brand-mark'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import type { FeatureHierarchyNode } from '../domain/hierarchy-schema'
import type { CanvasSaveStatus } from '../store/feature-canvas-store'
import { FeatureSearch } from './feature-search'

export interface CanvasShellRecoveryBanner {
  kind: 'invalid-parent' | 'requirements-changed' | 'partial-generation' | 'save-error' | 'offline'
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  actionBusy?: boolean
}

export interface CanvasShellProps {
  projectId: string
  projectName: string
  moduleCount: number
  featureCount: number
  nodes: readonly FeatureHierarchyNode[]
  saveStatus: CanvasSaveStatus
  saveErrorMessage?: string | null
  canUndo: boolean
  canRedo: boolean
  isAutoLayoutRunning: boolean
  searchQuery: string
  mobileView: 'canvas' | 'outline'
  banner?: CanvasShellRecoveryBanner | null
  inspectorAside?: ReactNode
  onSearchQueryChange: (query: string) => void
  onSelectSearchResult: (nodeId: string) => void
  onUndo: () => void
  onRedo: () => void
  onAutoLayout: () => void
  onToggleMobileView: (view: 'canvas' | 'outline') => void
  onSaveAndExit: () => void
  onGeneratePrd: () => void
  onRetrySave?: () => void
  onNavigateStage?: (stage: 'discovery' | 'tech-stack') => void
  isSavingAndExiting?: boolean
  children: ReactNode
}

function renderSaveLabel(status: CanvasSaveStatus, errorMessage?: string | null): string {
  switch (status) {
    case 'saving':
      return 'Saving...'
    case 'dirty':
      return 'Unsaved changes'
    case 'error':
      return errorMessage || "Couldn't save"
    default:
      return 'Saved.'
  }
}

export function CanvasShell({
  projectId,
  projectName,
  moduleCount,
  featureCount,
  nodes,
  saveStatus,
  saveErrorMessage,
  canUndo,
  canRedo,
  isAutoLayoutRunning,
  searchQuery,
  mobileView,
  banner,
  inspectorAside,
  onSearchQueryChange,
  onSelectSearchResult,
  onUndo,
  onRedo,
  onAutoLayout,
  onToggleMobileView,
  onSaveAndExit,
  onGeneratePrd,
  onRetrySave,
  onNavigateStage,
  isSavingAndExiting = false,
  children,
}: CanvasShellProps) {
  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background text-foreground">
      {/* Topbar (50px) */}
      <header className="flex h-[50px] shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2 text-[14px]">
          <Link
            to="/app"
            aria-label="Back to projects"
            className="inline-flex shrink-0 items-center gap-2 font-medium text-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <BrandMark size={22} />
            <span className="hidden sm:inline">Specenter</span>
          </Link>
          <span className="hidden text-foreground-muted sm:inline" aria-hidden="true">
            /
          </span>
          <span
            title={projectName}
            className="max-w-[140px] truncate font-medium text-foreground-secondary sm:max-w-[240px]"
          >
            {projectName}
          </span>
        </div>

        {/* Desktop Stage Indicator (hidden on tablet/mobile matching FigCraft 36865/37171) */}
        <nav
          aria-label="Project planning stages"
          className="hidden items-center gap-2 text-[12px] text-foreground-secondary lg:flex"
        >
          <span className="inline-flex items-center gap-1 text-foreground-secondary">
            <Check className="size-3.5 text-accent" aria-hidden="true" />
            <span>Idea</span>
          </span>
          <span className="text-foreground-muted" aria-hidden="true">
            /
          </span>
          {onNavigateStage ? (
            <button
              type="button"
              onClick={() => onNavigateStage('discovery')}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <Check className="size-3.5 text-accent" aria-hidden="true" />
              <span>Discovery</span>
            </button>
          ) : (
            <Link
              to="/projects/$projectId/discovery"
              params={{ projectId }}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <Check className="size-3.5 text-accent" aria-hidden="true" />
              <span>Discovery</span>
            </Link>
          )}
          <span className="text-foreground-muted" aria-hidden="true">
            /
          </span>
          {onNavigateStage ? (
            <button
              type="button"
              onClick={() => onNavigateStage('tech-stack')}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <Check className="size-3.5 text-accent" aria-hidden="true" />
              <span>Tech stack</span>
            </button>
          ) : (
            <Link
              to="/projects/$projectId/tech-stack"
              params={{ projectId }}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <Check className="size-3.5 text-accent" aria-hidden="true" />
              <span>Tech stack</span>
            </Link>
          )}
          <span className="text-foreground-muted" aria-hidden="true">
            /
          </span>
          <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent">
            Features
          </span>
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <div className="hidden items-center gap-1.5 text-[12px] md:flex">
            <span
              className={cn(
                saveStatus === 'error'
                  ? 'text-danger-text font-medium'
                  : 'text-foreground-secondary',
              )}
            >
              {renderSaveLabel(saveStatus, saveErrorMessage)}
            </span>
            {saveStatus === 'error' && onRetrySave ? (
              <button
                type="button"
                onClick={onRetrySave}
                className="text-[12px] font-medium text-accent underline underline-offset-2"
              >
                Retry
              </button>
            ) : null}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isSavingAndExiting}
            onClick={onSaveAndExit}
            className="hidden h-8 px-2.5 text-[12px] sm:inline-flex"
          >
            {isSavingAndExiting ? 'Saving...' : 'Save & exit'}
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onGeneratePrd}
            className="h-8 px-3 text-[12px]"
          >
            Generate PRD
          </Button>
        </div>
      </header>

      {/* Canvas Toolbar (42px) */}
      <div className="flex h-[42px] shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="hidden text-[13px] font-medium text-foreground sm:inline">
            Feature Canvas
          </h1>
          <span className="hidden text-foreground-muted sm:inline" aria-hidden="true">
            |
          </span>
          <span
            data-testid="canvas-hierarchy-counts"
            className="truncate text-[12px] text-foreground-secondary"
          >
            {moduleCount} {moduleCount === 1 ? 'module' : 'modules'} - {featureCount}{' '}
            {featureCount === 1 ? 'feature' : 'features'}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <FeatureSearch
            nodes={nodes}
            query={searchQuery}
            onQueryChange={onSearchQueryChange}
            onSelectResult={onSelectSearchResult}
          />

          <button
            type="button"
            aria-label="Undo"
            title="Undo (Ctrl/Cmd+Z)"
            disabled={!canUndo}
            onClick={onUndo}
            className="inline-flex size-7 items-center justify-center rounded-[7px] border border-transparent text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Undo2 className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label="Redo"
            title="Redo (Ctrl/Cmd+Shift+Z)"
            disabled={!canRedo}
            onClick={onRedo}
            className="inline-flex size-7 items-center justify-center rounded-[7px] border border-transparent text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Redo2 className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={isAutoLayoutRunning}
            onClick={onAutoLayout}
            className="inline-flex h-7 items-center gap-1.5 rounded-[7px] border border-border bg-surface-elevated px-2 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
          >
            {isAutoLayoutRunning ? (
              <Loader2 className="size-3.5 animate-spin text-accent" aria-hidden="true" />
            ) : (
              <LayoutGrid className="size-3.5 text-foreground-secondary" aria-hidden="true" />
            )}
            <span className="hidden md:inline">Auto layout</span>
          </button>

          {/* Mobile Outline Switch + Save & Exit compact trigger */}
          <button
            type="button"
            aria-label={mobileView === 'outline' ? 'Show canvas' : 'Show hierarchy outline'}
            aria-pressed={mobileView === 'outline'}
            onClick={() => onToggleMobileView(mobileView === 'outline' ? 'canvas' : 'outline')}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-[7px] border px-2 text-[12px] font-medium transition-colors md:hidden',
              mobileView === 'outline'
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border bg-surface-elevated text-foreground',
            )}
          >
            <ListTree className="size-3.5" aria-hidden="true" />
            <span>Outline</span>
          </button>

          <button
            type="button"
            disabled={isSavingAndExiting}
            onClick={onSaveAndExit}
            className="inline-flex h-7 items-center rounded-[7px] border border-border px-2 text-[11px] font-medium text-foreground-secondary hover:bg-surface-hover hover:text-foreground sm:hidden"
          >
            Exit
          </button>
        </div>
      </div>

      {/* Inline Recovery Banner when present */}
      {banner ? (
        <div
          role="status"
          className={cn(
            'flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-[12px] sm:px-5',
            banner.kind === 'invalid-parent' || banner.kind === 'save-error'
              ? 'border-danger/30 bg-danger-soft/30 text-foreground'
              : 'border-amber-500/30 bg-amber-500/10 text-foreground',
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            {banner.kind === 'offline' ? (
              <WifiOff className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
            ) : banner.kind === 'requirements-changed' ? (
              <RefreshCw className="size-4 shrink-0 text-accent" aria-hidden="true" />
            ) : (
              <AlertTriangle
                className={cn(
                  'size-4 shrink-0',
                  banner.kind === 'invalid-parent' || banner.kind === 'save-error'
                    ? 'text-danger-text'
                    : 'text-amber-500',
                )}
                aria-hidden="true"
              />
            )}
            <div className="min-w-0">
              <span className="font-medium">{banner.title}</span>
              <span className="ml-2 text-foreground-secondary">{banner.description}</span>
            </div>
          </div>

          {banner.actionLabel && banner.onAction ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={banner.actionBusy}
              onClick={banner.onAction}
              className="h-7 shrink-0 px-2.5 text-[12px]"
            >
              {banner.actionBusy ? 'Working...' : banner.actionLabel}
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Main Workspace Area: Canvas + Right Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-canvas-bg">
        <main className="relative min-w-0 flex-1 overflow-hidden">{children}</main>
        {inspectorAside}
      </div>
    </div>
  )
}
