import { AlertTriangle, FileText, RefreshCw, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { cn } from '@/lib/cn'
import { ProjectHeader } from '@/components/layout/pre-workspace/project-header'
import { ReferencePageNavbar } from '@/components/layout/main-workspace/reference-page-navbar'
import type { FeatureHierarchyNode, ScopeExclusion } from '../domain/hierarchy-schema'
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

export type ScopeView = 'explorer' | 'map'

export interface CanvasShellProps {
  projectName: string
  nodes: readonly FeatureHierarchyNode[]
  exclusions?: readonly ScopeExclusion[]
  saveStatus: CanvasSaveStatus
  searchQuery: string
  scopeView: ScopeView
  banner?: CanvasShellRecoveryBanner | null
  inspectorAside?: ReactNode
  onSearchQueryChange: (query: string) => void
  onSelectSearchResult: (nodeId: string) => void
  onSelectExclusion?: (exclusionId: string) => void
  onScopeViewChange: (view: ScopeView) => void
  onSaveAndExit: () => void
  onGeneratePrd: () => void
  onRetrySave?: () => void
  onNavigateStage?: (stage: 'discovery' | 'tech-stack') => void
  isSavingAndExiting?: boolean
  referenceMode?: boolean
  workspaceNavigation?: { label: string; onBack: () => void }
  children: ReactNode
}

export function CanvasShell({
  projectName,
  nodes,
  exclusions = [],
  saveStatus,
  searchQuery,
  scopeView,
  banner,
  inspectorAside,
  onSearchQueryChange,
  onSelectSearchResult,
  onSelectExclusion,
  onScopeViewChange,
  onSaveAndExit,
  onGeneratePrd,
  onRetrySave,
  onNavigateStage,
  isSavingAndExiting = false,
  referenceMode = false,
  workspaceNavigation,
  children,
}: CanvasShellProps) {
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

      {/* Scope toolbar: Explorer/Map switcher, search, single Generate Spec */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2 sm:px-4">
        <SegmentedControl<ScopeView>
          ariaLabel="Scope view"
          size="sm"
          value={scopeView}
          onValueChange={onScopeViewChange}
          options={[
            { value: 'explorer', label: 'Explorer' },
            { value: 'map', label: 'Map' },
          ]}
        />
        <div className="flex items-center gap-2">
          <FeatureSearch
            nodes={nodes}
            exclusions={exclusions}
            query={searchQuery}
            onQueryChange={onSearchQueryChange}
            onSelectResult={onSelectSearchResult}
            onSelectExclusion={onSelectExclusion}
          />
          {!workspaceNavigation ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onGeneratePrd}
              className="h-8 gap-1.5 px-2.5 text-[12px]"
            >
              <FileText className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Generate Spec</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Main Workspace Area: Explorer/Map + Right Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-canvas-bg">
        <main className="relative min-w-0 flex-1 overflow-hidden">
          <div className="relative flex h-full w-full flex-col">{children}</div>
        </main>
        {inspectorAside}
      </div>
    </div>
  )
}
