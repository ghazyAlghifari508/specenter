import { AlertTriangle, FileText, RefreshCw, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { cn } from '@/lib/cn'
import { ProjectHeader } from '@/components/layout/pre-workspace/project-header'
import { ReferencePageNavbar } from '@/components/layout/main-workspace/reference-page-navbar'
import type { CanvasSaveStatus } from '../store/feature-canvas-store'

export interface CanvasShellRecoveryBanner {
  kind: 'invalid-parent' | 'requirements-changed' | 'partial-generation' | 'save-error' | 'offline'
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  actionBusy?: boolean
}

export type ScopeView = 'map' | 'wireframe'

export interface CanvasShellProps {
  projectName: string
  saveStatus: CanvasSaveStatus
  scopeView: ScopeView
  banner?: CanvasShellRecoveryBanner | null
  inspectorAside?: ReactNode
  onScopeViewChange: (view: ScopeView) => void
  onSaveAndExit: () => void
  onGeneratePrd: () => void
  onRetrySave?: () => void
  onNavigateStage?: (stage: 'discovery' | 'tech-stack') => void
  isSavingAndExiting?: boolean
  isGeneratingPrd?: boolean
  /** True while the accepted Scope artifact is still being generated. */
  isScopePending?: boolean
  referenceMode?: boolean
  workspaceNavigation?: { label: string; onBack: () => void }
  children: ReactNode
}

export function CanvasShell({
  projectName,
  saveStatus,
  scopeView,
  banner,
  inspectorAside,
  onScopeViewChange,
  onSaveAndExit,
  onGeneratePrd,
  onRetrySave,
  onNavigateStage,
  isSavingAndExiting = false,
  isGeneratingPrd = false,
  isScopePending = false,
  referenceMode = false,
  workspaceNavigation,
  children,
}: CanvasShellProps) {
  const showGeneratePrd = !referenceMode && !workspaceNavigation

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background text-foreground">
      {referenceMode && workspaceNavigation ? (
        <ReferencePageNavbar onBack={workspaceNavigation.onBack} />
      ) : (
        <ProjectHeader
          projectLabel={projectName}
          mode="features"
          activeStage="features"
          completedStages={['idea', 'discovery', 'tech-stack']}
          persistenceStatus={saveStatus}
          persistenceNearProject
          hideStageIndicator={Boolean(workspaceNavigation)}
          workspaceNavigation={workspaceNavigation}
          onRetrySave={onRetrySave}
          onSaveAndExit={onSaveAndExit}
          isSavingExit={isSavingAndExiting}
          stageClassName="hidden lg:flex"
          onNavigateStage={(stage) => {
            if ((stage === 'discovery' || stage === 'tech-stack') && onNavigateStage) {
              onNavigateStage(stage)
            }
          }}
          rightExtra={
            showGeneratePrd ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onGeneratePrd}
                disabled={isGeneratingPrd || isSavingAndExiting || isScopePending}
                className="h-8 gap-1.5 text-[13px]"
              >
                <FileText className="size-3.5" aria-hidden="true" />
                <span>{isGeneratingPrd ? 'Generating Spec...' : 'Generate Spec'}</span>
              </Button>
            ) : null
          }
        />
      )}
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

      {/* Main Workspace Area: Features Map/Wireframe + Right Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-canvas-bg">
        {/* The view switcher is centered on the full workspace, not the canvas
            column, so opening the inspector never shifts it. */}
        <div className="pointer-events-none absolute top-3 left-1/2 z-20 -translate-x-1/2">
          <div className="pointer-events-auto rounded-[10px] border border-border bg-surface/95 p-0.5 shadow-[var(--shadow-composer)] backdrop-blur-sm">
            <SegmentedControl<ScopeView>
              ariaLabel="Scope view"
              size="sm"
              className="border-transparent bg-transparent"
              value={scopeView}
              onValueChange={onScopeViewChange}
              options={[
                { value: 'map', label: 'Features Map' },
                { value: 'wireframe', label: 'Wireframe' },
              ]}
            />
          </div>
        </div>
        <main className="relative min-w-0 flex-1 overflow-hidden">
          <div className="relative flex h-full w-full flex-col">{children}</div>
        </main>
        {inspectorAside}
      </div>
    </div>
  )
}
