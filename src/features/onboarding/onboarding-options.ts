import type {
  CodingTool,
  ExperienceLevel,
  OnboardingStep,
  PlanningGoal,
  PlanningHabit,
  RoleOption,
  SoftwareType,
} from '@/schemas/auth-onboarding'

export interface StepMetadata {
  step: OnboardingStep
  label: string
  shortLabel: string
  title: string
  subtitle: string
}

export const ONBOARDING_STEPS: readonly StepMetadata[] = [
  {
    step: 1,
    label: '1. About you',
    shortLabel: 'About you',
    title: 'Tell us about yourself',
    subtitle: 'Help us tailor your planning workspace.',
  },
  {
    step: 2,
    label: '2. Your workflow',
    shortLabel: 'Workflow',
    title: 'Your coding workflow',
    subtitle: 'Select the AI coding tools and planning habits you use.',
  },
  {
    step: 3,
    label: '3. Project preferences',
    shortLabel: 'Preferences',
    title: 'Project preferences',
    subtitle: 'Tell us what you build and where you want help.',
  },
] as const

export function getOnboardingStepMeta(step: OnboardingStep): StepMetadata {
  if (step === 2) return ONBOARDING_STEPS[1] as StepMetadata
  if (step === 3) return ONBOARDING_STEPS[2] as StepMetadata
  return ONBOARDING_STEPS[0] as StepMetadata
}

export interface RoleOptionItem {
  value: RoleOption
  label: string
  iconName: 'sparkles' | 'layers' | 'workflow' | 'book-open' | 'file-text' | 'message-square' | null
}

export const ROLE_OPTIONS: readonly RoleOptionItem[] = [
  { value: 'vibe-coder', label: 'Vibe coder', iconName: 'sparkles' },
  { value: 'software-developer', label: 'Software developer', iconName: 'layers' },
  { value: 'founder-indie-hacker', label: 'Founder / Indie hacker', iconName: 'workflow' },
  { value: 'student', label: 'Student', iconName: 'book-open' },
  { value: 'product-designer', label: 'Product designer', iconName: 'file-text' },
  { value: 'product-manager', label: 'Product manager', iconName: 'message-square' },
  { value: 'other', label: 'Other', iconName: null },
] as const

export interface ExperienceOptionItem {
  value: ExperienceLevel
  label: string
  activeBars: 1 | 2 | 3 | 4
}

export const EXPERIENCE_OPTIONS: readonly ExperienceOptionItem[] = [
  { value: 'just-getting-started', label: 'Just getting started', activeBars: 1 },
  { value: 'basic-understanding', label: 'Basic understanding', activeBars: 2 },
  { value: 'intermediate', label: 'Intermediate', activeBars: 3 },
  { value: 'experienced', label: 'Experienced', activeBars: 4 },
] as const

export interface CodingToolTileItem {
  value: Exclude<CodingTool, 'other' | 'none-yet'>
  label: string
}

export const CODING_TOOL_TILES: readonly CodingToolTileItem[] = [
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'codex', label: 'Codex' },
  { value: 'cursor', label: 'Cursor' },
  { value: 'google-antigravity', label: 'Google Antigravity' },
  { value: 'opencode', label: 'OpenCode' },
  { value: 'github-copilot', label: 'GitHub Copilot' },
] as const

export interface AdditionalChipOption<T extends string> {
  value: T
  label: string
}

export const CODING_TOOL_CHIPS: readonly AdditionalChipOption<'other' | 'none-yet'>[] = [
  { value: 'other', label: 'Other' },
  { value: 'none-yet', label: 'None yet' },
] as const

export interface PlanningHabitItem {
  value: PlanningHabit
  label: string
  iconName: 'layers' | 'file-text' | 'book-open' | 'sparkles' | 'message-square'
}

export const PLANNING_HABIT_OPTIONS: readonly PlanningHabitItem[] = [
  { value: 'start-coding-directly', label: 'Start coding directly', iconName: 'layers' },
  { value: 'write-prompts-or-notes', label: 'Write prompts or notes', iconName: 'file-text' },
  {
    value: 'create-structured-specifications',
    label: 'Create structured specifications',
    iconName: 'book-open',
  },
  { value: 'use-ai-to-generate-a-plan', label: 'Use AI to generate a plan', iconName: 'sparkles' },
  { value: 'other', label: 'Other', iconName: 'message-square' },
] as const

export interface SoftwareTypeTileItem {
  value: Exclude<SoftwareType, 'other'>
  label: string
}

export const SOFTWARE_TYPE_TILES: readonly SoftwareTypeTileItem[] = [
  { value: 'web-applications', label: 'Web applications' },
  { value: 'mobile-applications', label: 'Mobile applications' },
  { value: 'saas-products', label: 'SaaS products' },
  { value: 'backend-apis', label: 'Backend & APIs' },
  { value: 'internal-tools', label: 'Internal tools' },
  { value: 'personal-projects', label: 'Personal projects' },
] as const

export interface PlanningGoalItem {
  value: PlanningGoal
  label: string
}

export const PLANNING_GOAL_OPTIONS: readonly PlanningGoalItem[] = [
  { value: 'define-project-requirements', label: 'Define project requirements' },
  { value: 'organize-features', label: 'Organize features' },
  { value: 'choose-technologies', label: 'Choose technologies' },
  {
    value: 'prepare-coding-agent-instructions',
    label: 'Prepare coding agent instructions',
  },
  { value: 'plan-implementation-tasks', label: 'Plan implementation tasks' },
] as const
