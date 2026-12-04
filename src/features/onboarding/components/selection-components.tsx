import { Check } from 'lucide-react'
import claudeLogoUrl from '@/assets/logos/claude.svg'
import codexLogoUrl from '@/assets/logos/codex.svg'
import cursorLogoUrl from '@/assets/logos/cursor.svg'
import githubCopilotLogoUrl from '@/assets/logos/github-copilot.svg'
import googleAntigravityLogoUrl from '@/assets/logos/google-antigravity.svg'
import opencodeLogoUrl from '@/assets/logos/opencode.svg'
import type {
  CodingTool,
  ExperienceLevel,
  PlanningGoal,
  PlanningHabit,
  RoleOption,
  SoftwareType,
} from '@/schemas/auth-onboarding'
import { cn } from '@/lib/cn'
import {
  CODING_TOOL_TILES,
  EXPERIENCE_OPTIONS,
  PLANNING_GOAL_OPTIONS,
  PLANNING_HABIT_OPTIONS,
  ROLE_OPTIONS,
  SOFTWARE_TYPE_TILES,
} from '../onboarding-options'
import { SoftwareIllustration } from './software-illustrations'
import { OnboardingAssetIcon, type OnboardingAssetName } from './onboarding-asset-icons'
const ROLE_ASSET: Record<RoleOption, OnboardingAssetName> = {
  'vibe-coder': 'role-vibe-coder',
  'software-developer': 'role-software-developer',
  'founder-indie-hacker': 'role-founder',
  student: 'role-student',
  'product-designer': 'role-product-designer',
  'product-manager': 'role-product-manager',
  other: 'role-other',
}

const HABIT_ASSET: Record<PlanningHabit, OnboardingAssetName> = {
  'start-coding-directly': 'habit-start-coding',
  'write-prompts-or-notes': 'habit-write-notes',
  'create-structured-specifications': 'habit-structured-specifications',
  'use-ai-to-generate-a-plan': 'habit-ai-generate-plan',
  other: 'habit-other',
}

const EXPERIENCE_ASSET: Record<ExperienceLevel, OnboardingAssetName> = {
  'just-getting-started': 'experience-just-getting-started',
  'basic-understanding': 'experience-basic-understanding',
  intermediate: 'experience-intermediate',
  experienced: 'experience-experienced',
}

function RadioDot({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'h-4 w-4 shrink-0 rounded-full transition-colors',
        selected
          ? 'border-[4.5px] border-accent bg-white dark:bg-[#141414]'
          : 'border-[1.5px] border-border-input bg-surface',
      )}
    />
  )
}

function CheckboxBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] transition-colors',
        checked
          ? 'border-accent bg-accent text-white dark:text-[#141414]'
          : 'border-border-input bg-surface',
      )}
    >
      {checked ? <Check className="h-3 w-3 stroke-[2.5]" /> : null}
    </span>
  )
}

function QuestionHeader({
  title,
  hint,
  headingId,
}: {
  title: string
  hint: 'Select one' | 'Select multiple'
  headingId: string
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={headingId} className="text-[15px] leading-[1.4] font-medium text-foreground">
        {title}
      </h2>
      <span className="shrink-0 text-[12px] leading-[1.35] text-foreground-muted">{hint}</span>
    </div>
  )
}

function RoleIcon({ value }: { value: RoleOption }) {
  return <OnboardingAssetIcon name={ROLE_ASSET[value]} className="h-7 w-7 shrink-0" />
}

export function ConnectedRoleGrid({
  value,
  disabled = false,
  onChange,
}: {
  value: RoleOption | null
  disabled?: boolean
  onChange: (next: RoleOption) => void
}) {
  return (
    <div className="space-y-3">
      <QuestionHeader
        headingId="q1-role-heading"
        title="What best describes you?"
        hint="Select one"
      />
      <div
        role="radiogroup"
        aria-labelledby="q1-role-heading"
        className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface md:grid-cols-2"
      >
        {ROLE_OPTIONS.map((option, index) => {
          const isSelected = value === option.value
          const isLastFullSpan = index === ROLE_OPTIONS.length - 1
          const isRightColDesktop = !isLastFullSpan && index % 2 === 1

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={cn(
                'flex min-h-[45px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left text-[14px] transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                isLastFullSpan ? 'md:col-span-2' : '',
                isRightColDesktop ? 'md:border-l md:border-border' : '',
                isSelected
                  ? 'bg-surface-selected font-medium text-foreground'
                  : 'bg-surface font-normal text-foreground hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <RoleIcon value={option.value} />
                <span className="truncate">{option.label}</span>
              </span>
              <RadioDot selected={isSelected} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function ExperienceScaleGrid({
  value,
  disabled = false,
  onChange,
}: {
  value: ExperienceLevel | null
  disabled?: boolean
  onChange: (next: ExperienceLevel) => void
}) {
  return (
    <div className="space-y-3">
      <QuestionHeader
        headingId="q2-experience-heading"
        title="What is your software development experience?"
        hint="Select one"
      />
      <div
        role="radiogroup"
        aria-labelledby="q2-experience-heading"
        className="grid grid-cols-2 gap-2.5 md:grid-cols-4"
      >
        {EXPERIENCE_OPTIONS.map((option) => {
          const isSelected = value === option.value

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={cn(
                'flex h-[92px] flex-col rounded-[10px] border p-3.5 text-left transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-background',
                isSelected
                  ? 'border-[1.5px] border-border-strong bg-surface-selected'
                  : 'border-border bg-surface hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
              )}
            >
              <span className="flex h-10 w-full items-end">
                <OnboardingAssetIcon
                  name={EXPERIENCE_ASSET[option.value]}
                  className="h-10 w-[60px] shrink-0"
                />
              </span>
              <span className="mt-1 text-[13px] leading-[1.3]">{option.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function CodingToolLogo({ tool }: { tool: Exclude<CodingTool, 'other' | 'none-yet'> }) {
  const srcMap = {
    'claude-code': claudeLogoUrl,
    codex: codexLogoUrl,
    cursor: cursorLogoUrl,
    'github-copilot': githubCopilotLogoUrl,
    'google-antigravity': googleAntigravityLogoUrl,
    opencode: opencodeLogoUrl,
  } as const

  const isAntigravity = tool === 'google-antigravity'

  return (
    <img
      src={srcMap[tool]}
      alt=""
      aria-hidden="true"
      className={cn('shrink-0', isAntigravity ? 'h-9 w-9' : 'h-8 w-8')}
    />
  )
}

export function BrandTilesGrid({
  selectedTools,
  disabled = false,
  onToggleTool,
}: {
  selectedTools: readonly CodingTool[]
  disabled?: boolean
  onToggleTool: (tool: CodingTool) => void
}) {
  return (
    <div className="space-y-3">
      <QuestionHeader
        headingId="q3-tools-heading"
        title="Which AI coding tools do you use?"
        hint="Select multiple"
      />
      <div
        role="group"
        aria-labelledby="q3-tools-heading"
        className="grid grid-cols-2 gap-2.5 md:grid-cols-4"
      >
        {CODING_TOOL_TILES.map((tile) => {
          const isSelected = selectedTools.includes(tile.value)

          return (
            <button
              key={tile.value}
              type="button"
              role="checkbox"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onToggleTool(tile.value)}
              className={cn(
                'flex h-[104px] flex-col gap-1.5 rounded-[10px] border p-2.5 text-left transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-background',
                isSelected
                  ? 'border-[1.5px] border-border-strong bg-surface-selected'
                  : 'border-border bg-surface hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
              )}
            >
              <span className="flex h-12 w-full items-center justify-center">
                {tile.value === 'other' ? (
                  <OnboardingAssetIcon name="tool-other" className="h-9 w-9 shrink-0" />
                ) : tile.value === 'none-yet' ? (
                  <OnboardingAssetIcon name="tool-none-yet" className="h-9 w-9 shrink-0" />
                ) : (
                  <CodingToolLogo tool={tile.value} />
                )}
              </span>
              <span className="flex min-w-0 flex-1 items-start justify-between gap-1.5">
                <span className="text-[12.5px] leading-[1.3]">{tile.label}</span>
                <CheckboxBox checked={isSelected} />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function PlanningHabitIcon({ value }: { value: PlanningHabit }) {
  return <OnboardingAssetIcon name={HABIT_ASSET[value]} className="h-7 w-7 shrink-0" />
}

export function PlanningHabitRows({
  value,
  disabled = false,
  onChange,
}: {
  value: PlanningHabit | null
  disabled?: boolean
  onChange: (next: PlanningHabit) => void
}) {
  return (
    <div className="space-y-3">
      <QuestionHeader
        headingId="q4-habit-heading"
        title="How do you usually plan your projects?"
        hint="Select one"
      />
      <div
        role="radiogroup"
        aria-labelledby="q4-habit-heading"
        className="divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface"
      >
        {PLANNING_HABIT_OPTIONS.map((option) => {
          const isSelected = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={cn(
                'flex min-h-[43px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[14px] transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                isSelected
                  ? 'bg-surface-selected font-medium text-foreground'
                  : 'bg-surface font-normal text-foreground hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <PlanningHabitIcon value={option.value} />
                <span className="truncate">{option.label}</span>
              </span>
              <RadioDot selected={isSelected} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function SoftwareTilesGrid({
  selectedTypes,
  disabled = false,
  onToggleType,
}: {
  selectedTypes: readonly SoftwareType[]
  disabled?: boolean
  onToggleType: (softwareType: SoftwareType) => void
}) {
  const isOtherSelected = selectedTypes.includes('other')

  return (
    <div className="space-y-3">
      <QuestionHeader
        headingId="q5-software-heading"
        title="What types of software do you usually build?"
        hint="Select multiple"
      />
      <div
        role="group"
        aria-labelledby="q5-software-heading"
        className="grid grid-cols-2 gap-2.5 md:grid-cols-3"
      >
        {SOFTWARE_TYPE_TILES.map((tile) => {
          const isSelected = selectedTypes.includes(tile.value)
          return (
            <button
              key={tile.value}
              type="button"
              role="checkbox"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onToggleType(tile.value)}
              className={cn(
                'flex flex-col justify-between gap-2 rounded-[10px] border p-2 md:p-2.5 text-left transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-background',
                isSelected
                  ? 'border-[1.5px] border-border-strong bg-surface-selected'
                  : 'border-border bg-surface hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
              )}
            >
              <SoftwareIllustration variant={tile.value} />
              <div className="flex w-full items-center justify-between gap-1.5 px-0.5">
                <span className="truncate text-[12px] leading-[1.35]">{tile.label}</span>
                <CheckboxBox checked={isSelected} />
              </div>
            </button>
          )
        })}

        <button
          type="button"
          role="checkbox"
          aria-checked={isOtherSelected}
          disabled={disabled}
          onClick={() => onToggleType('other')}
          className={cn(
            'flex flex-col justify-between gap-2 rounded-[10px] border p-2 md:p-2.5 text-left transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-background',
            isOtherSelected
              ? 'border-[1.5px] border-border-strong bg-surface-selected'
              : 'border-border bg-surface hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
          )}
        >
          <span className="flex h-[88px] w-full items-center justify-center rounded-[8px] bg-surface-subtle dark:bg-[#202020]">
            <OnboardingAssetIcon name="tool-other" className="h-9 w-9 shrink-0" />
          </span>
          <div className="flex w-full items-center justify-between gap-1.5 px-0.5">
            <span className="truncate text-[12px] leading-[1.35]">Other</span>
            <CheckboxBox checked={isOtherSelected} />
          </div>
        </button>
      </div>
    </div>
  )
}

export function GoalChecklist({
  selectedGoals,
  disabled = false,
  onToggleGoal,
}: {
  selectedGoals: readonly PlanningGoal[]
  disabled?: boolean
  onToggleGoal: (goal: PlanningGoal) => void
}) {
  return (
    <div className="space-y-2.5">
      <QuestionHeader
        headingId="q6-goals-heading"
        title="What would you like help with?"
        hint="Select multiple"
      />
      <div
        role="group"
        aria-labelledby="q6-goals-heading"
        className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
      >
        {PLANNING_GOAL_OPTIONS.map((goal) => {
          const isChecked = selectedGoals.includes(goal.value)
          return (
            <button
              key={goal.value}
              type="button"
              role="checkbox"
              aria-checked={isChecked}
              disabled={disabled}
              onClick={() => onToggleGoal(goal.value)}
              className={cn(
                'flex min-h-[32px] w-full items-center gap-2.5 rounded-[6px] py-1.5 pr-2 text-left text-[14px] transition-colors',
                'hover:bg-surface-hover/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                isChecked ? 'font-medium text-foreground' : 'font-normal text-foreground',
              )}
            >
              <CheckboxBox checked={isChecked} />
              <span>{goal.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
