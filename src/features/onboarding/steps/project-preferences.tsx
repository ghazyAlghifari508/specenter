import type { OnboardingPreferences, PlanningGoal, SoftwareType } from '@/schemas/auth-onboarding'
import { GoalChecklist, SoftwareTilesGrid } from '../components/selection-components'

interface ProjectPreferencesStepProps {
  preferences: OnboardingPreferences
  disabled?: boolean
  onToggleSoftwareType: (softwareType: SoftwareType) => void
  onToggleGoal: (goal: PlanningGoal) => void
}

export function ProjectPreferencesStep({
  preferences,
  disabled = false,
  onToggleSoftwareType,
  onToggleGoal,
}: ProjectPreferencesStepProps) {
  return (
    <div className="space-y-7">
      <SoftwareTilesGrid
        selectedTypes={preferences.softwareTypes}
        disabled={disabled}
        onToggleType={onToggleSoftwareType}
      />
      <GoalChecklist
        selectedGoals={preferences.planningGoals}
        disabled={disabled}
        onToggleGoal={onToggleGoal}
      />
    </div>
  )
}
