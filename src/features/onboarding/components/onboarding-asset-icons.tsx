import { useTheme } from '@/lib/theme/theme-provider'

import expBasicLight from '@/assets/onboarding-icons/light/experience-basic-understanding.svg'
import expExperiencedLight from '@/assets/onboarding-icons/light/experience-experienced.svg'
import expIntermediateLight from '@/assets/onboarding-icons/light/experience-intermediate.svg'
import expGettingStartedLight from '@/assets/onboarding-icons/light/experience-just-getting-started.svg'
import habitAiGenerateLight from '@/assets/onboarding-icons/light/habit-ai-generate-plan.svg'
import habitOtherLight from '@/assets/onboarding-icons/light/habit-other.svg'
import habitStartCodingLight from '@/assets/onboarding-icons/light/habit-start-coding.svg'
import habitSpecsLight from '@/assets/onboarding-icons/light/habit-structured-specifications.svg'
import habitWriteNotesLight from '@/assets/onboarding-icons/light/habit-write-notes.svg'
import roleFounderLight from '@/assets/onboarding-icons/light/role-founder.svg'
import roleOtherLight from '@/assets/onboarding-icons/light/role-other.svg'
import roleDesignerLight from '@/assets/onboarding-icons/light/role-product-designer.svg'
import roleManagerLight from '@/assets/onboarding-icons/light/role-product-manager.svg'
import roleDeveloperLight from '@/assets/onboarding-icons/light/role-software-developer.svg'
import roleStudentLight from '@/assets/onboarding-icons/light/role-student.svg'
import roleVibeLight from '@/assets/onboarding-icons/light/role-vibe-coder.svg'
import toolNoneYetLight from '@/assets/onboarding-icons/light/tool-none-yet.svg'
import toolOtherLight from '@/assets/onboarding-icons/light/tool-other.svg'

import expBasicDark from '@/assets/onboarding-icons/dark/experience-basic-understanding.svg'
import expExperiencedDark from '@/assets/onboarding-icons/dark/experience-experienced.svg'
import expIntermediateDark from '@/assets/onboarding-icons/dark/experience-intermediate.svg'
import expGettingStartedDark from '@/assets/onboarding-icons/dark/experience-just-getting-started.svg'
import habitAiGenerateDark from '@/assets/onboarding-icons/dark/habit-ai-generate-plan.svg'
import habitOtherDark from '@/assets/onboarding-icons/dark/habit-other.svg'
import habitStartCodingDark from '@/assets/onboarding-icons/dark/habit-start-coding.svg'
import habitSpecsDark from '@/assets/onboarding-icons/dark/habit-structured-specifications.svg'
import habitWriteNotesDark from '@/assets/onboarding-icons/dark/habit-write-notes.svg'
import roleFounderDark from '@/assets/onboarding-icons/dark/role-founder.svg'
import roleOtherDark from '@/assets/onboarding-icons/dark/role-other.svg'
import roleDesignerDark from '@/assets/onboarding-icons/dark/role-product-designer.svg'
import roleManagerDark from '@/assets/onboarding-icons/dark/role-product-manager.svg'
import roleDeveloperDark from '@/assets/onboarding-icons/dark/role-software-developer.svg'
import roleStudentDark from '@/assets/onboarding-icons/dark/role-student.svg'
import roleVibeDark from '@/assets/onboarding-icons/dark/role-vibe-coder.svg'
import toolNoneYetDark from '@/assets/onboarding-icons/dark/tool-none-yet.svg'
import toolOtherDark from '@/assets/onboarding-icons/dark/tool-other.svg'

export type OnboardingAssetName =
  | 'role-vibe-coder'
  | 'role-software-developer'
  | 'role-founder'
  | 'role-student'
  | 'role-product-designer'
  | 'role-product-manager'
  | 'role-other'
  | 'habit-start-coding'
  | 'habit-write-notes'
  | 'habit-structured-specifications'
  | 'habit-ai-generate-plan'
  | 'habit-other'
  | 'tool-other'
  | 'tool-none-yet'
  | 'experience-just-getting-started'
  | 'experience-basic-understanding'
  | 'experience-intermediate'
  | 'experience-experienced'

const ASSETS: Record<OnboardingAssetName, { light: string; dark: string }> = {
  'role-vibe-coder': { light: roleVibeLight, dark: roleVibeDark },
  'role-software-developer': { light: roleDeveloperLight, dark: roleDeveloperDark },
  'role-founder': { light: roleFounderLight, dark: roleFounderDark },
  'role-student': { light: roleStudentLight, dark: roleStudentDark },
  'role-product-designer': { light: roleDesignerLight, dark: roleDesignerDark },
  'role-product-manager': { light: roleManagerLight, dark: roleManagerDark },
  'role-other': { light: roleOtherLight, dark: roleOtherDark },
  'habit-start-coding': { light: habitStartCodingLight, dark: habitStartCodingDark },
  'habit-write-notes': { light: habitWriteNotesLight, dark: habitWriteNotesDark },
  'habit-structured-specifications': { light: habitSpecsLight, dark: habitSpecsDark },
  'habit-ai-generate-plan': { light: habitAiGenerateLight, dark: habitAiGenerateDark },
  'habit-other': { light: habitOtherLight, dark: habitOtherDark },
  'tool-other': { light: toolOtherLight, dark: toolOtherDark },
  'tool-none-yet': { light: toolNoneYetLight, dark: toolNoneYetDark },
  'experience-just-getting-started': { light: expGettingStartedLight, dark: expGettingStartedDark },
  'experience-basic-understanding': { light: expBasicLight, dark: expBasicDark },
  'experience-intermediate': { light: expIntermediateLight, dark: expIntermediateDark },
  'experience-experienced': { light: expExperiencedLight, dark: expExperiencedDark },
}

export function OnboardingAssetIcon({
  name,
  className,
}: {
  name: OnboardingAssetName
  className?: string
}) {
  const { resolvedTheme } = useTheme()
  return <img src={ASSETS[name][resolvedTheme]} alt="" aria-hidden="true" className={className} />
}
