import type { CodingTool, OnboardingPreferences, PlanningHabit } from '@/schemas/auth-onboarding'
import { BrandTilesGrid, PlanningHabitRows } from '../components/selection-components'

interface CodingWorkflowStepProps {
  preferences: OnboardingPreferences
  disabled?: boolean
  onToggleTool: (tool: CodingTool) => void
  onSelectHabit: (habit: PlanningHabit) => void
}

export function CodingWorkflowStep({
  preferences,
  disabled = false,
  onToggleTool,
  onSelectHabit,
}: CodingWorkflowStepProps) {
  return (
    <div className="space-y-7">
      <BrandTilesGrid
        selectedTools={preferences.codingTools}
        disabled={disabled}
        onToggleTool={onToggleTool}
      />
      <PlanningHabitRows
        value={preferences.planningHabit}
        disabled={disabled}
        onChange={onSelectHabit}
      />
    </div>
  )
}
