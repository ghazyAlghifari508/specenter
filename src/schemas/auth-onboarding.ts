import { z } from 'zod'
import { AvatarReferenceSchema } from './account'

export const AuthProviderSchema = z.enum(['google', 'github'])
export type AuthProvider = z.infer<typeof AuthProviderSchema>

export const AuthOutcomeSchema = z.enum([
  'success',
  'authentication-error',
  'network-error',
  'account-conflict',
])
export type AuthOutcome = z.infer<typeof AuthOutcomeSchema>

export const OnboardingStepSchema = z.union([z.literal(1), z.literal(2), z.literal(3)])
export type OnboardingStep = z.infer<typeof OnboardingStepSchema>

export const RoleOptionSchema = z.enum([
  'vibe-coder',
  'software-developer',
  'founder-indie-hacker',
  'student',
  'product-designer',
  'product-manager',
  'other',
])
export type RoleOption = z.infer<typeof RoleOptionSchema>

export const ExperienceLevelSchema = z.enum([
  'just-getting-started',
  'basic-understanding',
  'intermediate',
  'experienced',
])
export type ExperienceLevel = z.infer<typeof ExperienceLevelSchema>

export const CodingToolSchema = z.enum([
  'claude-code',
  'codex',
  'cursor',
  'google-antigravity',
  'opencode',
  'github-copilot',
  'other',
  'none-yet',
])
export type CodingTool = z.infer<typeof CodingToolSchema>

export const PlanningHabitSchema = z.enum([
  'start-coding-directly',
  'write-prompts-or-notes',
  'create-structured-specifications',
  'use-ai-to-generate-a-plan',
  'other',
])
export type PlanningHabit = z.infer<typeof PlanningHabitSchema>

export const SoftwareTypeSchema = z.enum([
  'web-applications',
  'mobile-applications',
  'saas-products',
  'backend-apis',
  'internal-tools',
  'personal-projects',
  'other',
])
export type SoftwareType = z.infer<typeof SoftwareTypeSchema>

export const PlanningGoalSchema = z.enum([
  'define-project-requirements',
  'organize-features',
  'choose-technologies',
  'prepare-coding-agent-instructions',
  'plan-implementation-tasks',
])
export type PlanningGoal = z.infer<typeof PlanningGoalSchema>

export const OnboardingPreferencesSchema = z.object({
  role: RoleOptionSchema.nullable().default(null),
  experienceLevel: ExperienceLevelSchema.nullable().default(null),
  codingTools: z.array(CodingToolSchema).default([]),
  planningHabit: PlanningHabitSchema.nullable().default(null),
  softwareTypes: z.array(SoftwareTypeSchema).default([]),
  planningGoals: z.array(PlanningGoalSchema).default([]),
})
export type OnboardingPreferences = z.infer<typeof OnboardingPreferencesSchema>

export const DEFAULT_ONBOARDING_PREFERENCES: OnboardingPreferences = {
  role: null,
  experienceLevel: null,
  codingTools: [],
  planningHabit: null,
  softwareTypes: [],
  planningGoals: [],
}

export const MockSessionUserSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  email: z.string().email(),
  provider: AuthProviderSchema,
  /**
   * F18 canonical profile extensions. Optional so sessions persisted by
   * earlier features keep hydrating; missing values are derived on read.
   */
  avatar: AvatarReferenceSchema.nullable().optional(),
  providerAccountId: z.string().min(1).optional(),
  providerUsername: z.string().min(1).nullable().optional(),
  profileUpdatedAt: z.string().optional(),
  profileRevision: z.number().int().min(0).optional(),
})
export type MockSessionUser = z.infer<typeof MockSessionUserSchema>

export const OnboardingStatusSchema = z.enum(['not-started', 'in-progress', 'completed', 'skipped'])
export type OnboardingStatus = z.infer<typeof OnboardingStatusSchema>

export const PersistedMockSessionSchema = z.object({
  version: z.literal(1),
  user: MockSessionUserSchema.nullable(),
  onboardingStatus: OnboardingStatusSchema,
  currentStep: OnboardingStepSchema,
  draftPreferences: OnboardingPreferencesSchema,
  committedPreferences: OnboardingPreferencesSchema.nullable(),
  updatedAt: z.string(),
})
export type PersistedMockSession = z.infer<typeof PersistedMockSessionSchema>

const DISALLOWED_REDIRECT_PREFIXES = ['/login', '/register', '/onboarding']

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code < 32 || code === 127) {
      return true
    }
  }
  return false
}

export function sanitizeInternalRedirect(raw?: string | null): string | null {
  if (typeof raw !== 'string') {
    return null
  }

  const trimmed = raw.trim()
  if (
    trimmed.length === 0 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    hasControlCharacters(trimmed)
  ) {
    return null
  }

  try {
    const parsed = new URL(trimmed, 'https://specenter.local')
    if (parsed.origin !== 'https://specenter.local') {
      return null
    }
    if (
      DISALLOWED_REDIRECT_PREFIXES.some(
        (prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
      )
    ) {
      return null
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return null
  }
}

export function parseOnboardingStepParam(raw: unknown): OnboardingStep | undefined {
  if (raw === 1 || raw === '1') return 1
  if (raw === 2 || raw === '2') return 2
  if (raw === 3 || raw === '3') return 3
  return undefined
}
