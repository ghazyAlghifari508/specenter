import { useMemo } from 'react'
import {
  Blocks,
  Check,
  ChevronDown,
  ClipboardCheck,
  Layers,
  Layers2,
  LayoutGrid,
  Rocket,
  Server,
  Workflow,
  type LucideIcon,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { getActivePhaseId, getTaskPhases, resolveTaskPhase } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

const ALL_PHASES_VALUE = 'all-phases'

/**
 * Icon per phase concept, matched only when the phase's own name clearly
 * carries that meaning (R38.25 §13). Declared phases without a recognizable
 * concept fall back to a consistent neutral icon.
 */
const PHASE_ICON_RULES: Array<{ keywords: string[]; icon: LucideIcon }> = [
  { keywords: ['foundation', 'setup'], icon: Blocks },
  { keywords: ['core', 'infrastructure'], icon: Server },
  { keywords: ['product', 'feature'], icon: LayoutGrid },
  { keywords: ['integration'], icon: Workflow },
  { keywords: ['verification', 'test'], icon: ClipboardCheck },
  { keywords: ['deploy'], icon: Rocket },
]

function getPhaseIcon(title: string): LucideIcon {
  const normalized = title.toLowerCase()
  return (
    PHASE_ICON_RULES.find((rule) => rule.keywords.some((keyword) => normalized.includes(keyword)))
      ?.icon ?? Layers2
  )
}

/**
 * Shared phase dropdown for List and Kanban (R38.25). Phases come from the
 * canonical R38.17 metadata (legacy workspaces derive them from task groups);
 * phases without tasks are never offered. Canvas ignores this selection.
 */
export function TaskPhaseNavigation() {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const phaseId = useTaskWorkspaceStore((state) => state.phaseId)
  const setPhaseId = useTaskWorkspaceStore((state) => state.setPhaseId)

  const phases = useMemo(() => {
    if (!workspace) return []
    const all = getTaskPhases(workspace)
    const populated = new Set(
      workspace.tasks.map((task) => resolveTaskPhase(task, all)?.id).filter(Boolean),
    )
    return all.filter((phase) => populated.has(phase.id))
  }, [workspace])

  if (!workspace || phases.length === 0) return null

  const activePhaseId = getActivePhaseId(phases, phaseId)
  const options: Array<{ id: string | null; label: string; icon: LucideIcon }> = [
    { id: null, label: 'All phases', icon: Layers },
    ...phases.map((phase) => ({
      id: phase.id,
      label: phase.title,
      icon: getPhaseIcon(phase.title),
    })),
  ]
  const activeOption = options.find((option) => option.id === activePhaseId) ?? options[0]!
  const ActiveIcon = activeOption.icon

  return (
    <div className="flex shrink-0 items-center border-b border-border bg-surface px-3 py-2 lg:px-5">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Implementation phase: ${activeOption.label}`}
          className="inline-flex h-9 w-[200px] max-w-full items-center gap-2 rounded-[8px] border border-border bg-surface px-3 text-left text-[13px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ActiveIcon className="size-4 shrink-0 text-foreground-secondary" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{activeOption.label}</span>
          <ChevronDown className="size-4 shrink-0 text-foreground-muted" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="task-list-scroll max-h-[min(320px,80vh)] w-[240px] overflow-y-auto"
        >
          <DropdownMenuRadioGroup
            value={activeOption.id ?? ALL_PHASES_VALUE}
            onValueChange={(value: unknown) =>
              setPhaseId(value === ALL_PHASES_VALUE ? null : String(value))
            }
          >
            {options.map((option) => {
              const Icon = option.icon
              const active = option.id === activePhaseId
              return (
                <DropdownMenuRadioItem
                  key={option.id ?? ALL_PHASES_VALUE}
                  value={option.id ?? ALL_PHASES_VALUE}
                  closeOnClick
                  className="flex h-9 cursor-default items-center gap-2 rounded-[6px] px-2.5 text-[13px] leading-[18px] text-foreground outline-none select-none data-checked:bg-surface-selected data-highlighted:bg-surface-hover"
                >
                  <Icon className="size-4 shrink-0 text-foreground-secondary" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {active ? (
                    <Check className="size-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <span className="inline-block size-4 shrink-0" aria-hidden="true" />
                  )}
                </DropdownMenuRadioItem>
              )
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
