import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { ProjectHeader, type PersistenceStatus } from './project-header'
import { ProjectStageIndicator, type PreWorkspaceStage } from './project-stage-indicator'

export type { PersistenceStatus, PreWorkspaceStage }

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
  children,
}: PreWorkspaceLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <ProjectHeader
        projectLabel={projectLabel}
        mode={mode}
        persistenceStatus={persistenceStatus}
        onExit={onExit}
        onSaveAndExit={onSaveAndExit}
        isSavingExit={isSavingExit}
      />

      {!hideStageIndicator ? (
        <ProjectStageIndicator activeStage={activeStage} completedStages={completedStages} />
      ) : null}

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
