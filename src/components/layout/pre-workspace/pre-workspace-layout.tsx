import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { ReferencePageNavbar } from '@/components/layout/main-workspace/reference-page-navbar'
import { ProjectHeader, type PersistenceStatus, type PlanningStage } from './project-header'

export type { PersistenceStatus }
export type PreWorkspaceStage = PlanningStage

export interface PreWorkspaceLayoutProps {
  projectLabel: string
  mode: 'composer' | 'discovery' | 'tech-stack' | 'generation' | 'handoff'
  activeStage: PreWorkspaceStage
  completedStages?: readonly PreWorkspaceStage[]
  persistenceStatus?: PersistenceStatus
  onExit?: () => void
  onSaveAndExit?: () => void
  isSavingExit?: boolean
  hideStageIndicator?: boolean
  mainClassName?: string
  /** Read-only reference mode: replaces the planning navbar with Back to workspace. */
  referenceNavigation?: { onBack: () => void }
  children: ReactNode
}

export function PreWorkspaceLayout({
  projectLabel,
  mode,
  activeStage,
  completedStages = [],
  persistenceStatus = 'idle',
  onExit,
  onSaveAndExit,
  isSavingExit = false,
  hideStageIndicator = false,
  mainClassName,
  referenceNavigation,
  children,
}: PreWorkspaceLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {referenceNavigation ? (
        <ReferencePageNavbar onBack={referenceNavigation.onBack} />
      ) : (
        <ProjectHeader
          projectLabel={projectLabel}
          mode={mode}
          activeStage={activeStage}
          completedStages={completedStages}
          hideStageIndicator={hideStageIndicator}
          persistenceStatus={persistenceStatus}
          onExit={onExit}
          onSaveAndExit={onSaveAndExit}
          isSavingExit={isSavingExit}
        />
      )}

      <main
        className={cn(
          'mx-auto flex w-full flex-1 flex-col items-center px-4 py-8 sm:px-6 sm:py-10',
          mainClassName,
        )}
      >
        {children}
      </main>
    </div>
  )
}
