import type { ExperienceLevel, OnboardingPreferences, RoleOption } from '@/schemas/auth-onboarding'
import { ConnectedRoleGrid, ExperienceScaleGrid } from '../components/selection-components'

interface AboutYouStepProps {
  preferences: OnboardingPreferences
  disabled?: boolean
  onSelectRole: (role: RoleOption) => void
  onSelectExperience: (experience: ExperienceLevel) => void
}

export function AboutYouStep({
  preferences,
  disabled = false,
  onSelectRole,
  onSelectExperience,
}: AboutYouStepProps) {
  return (
    <div className="space-y-7">
      <ConnectedRoleGrid value={preferences.role} disabled={disabled} onChange={onSelectRole} />
      <ExperienceScaleGrid
        value={preferences.experienceLevel}
        disabled={disabled}
        onChange={onSelectExperience}
      />
    </div>
  )
}
