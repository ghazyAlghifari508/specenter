import { BookOpen, Check, FileText, Layers, MessageSquare, Sparkles, Workflow } from 'lucide-react'
import claudeCodeLogoUrl from '@/assets/logos/claude-code.svg'
import codexLogoUrl from '@/assets/logos/codex.svg'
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
  CODING_TOOL_CHIPS,
  CODING_TOOL_TILES,
  EXPERIENCE_OPTIONS,
  PLANNING_GOAL_OPTIONS,
  PLANNING_HABIT_OPTIONS,
  ROLE_OPTIONS,
  SOFTWARE_TYPE_TILES,
  type PlanningHabitItem,
  type RoleOptionItem,
} from '../onboarding-options'
import { SoftwareIllustration } from './software-illustrations'

const ROLE_ICONS = {
  sparkles: Sparkles,
  layers: Layers,
  workflow: Workflow,
  'book-open': BookOpen,
  'file-text': FileText,
  'message-square': MessageSquare,
} as const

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

function RoleIcon({ name }: { name: RoleOptionItem['iconName'] }) {
  if (!name) {
    return null
  }
  const Icon = ROLE_ICONS[name]
  return (
    <Icon className="h-[15px] w-[15px] shrink-0 text-foreground-secondary" aria-hidden="true" />
  )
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
                  ? 'bg-accent-subtle font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                  : 'bg-surface font-normal text-foreground hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <RoleIcon name={option.iconName} />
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

const EXPERIENCE_BAR_HEIGHTS = [8, 12, 16, 22] as const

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
                'flex h-[84px] flex-col justify-between rounded-[10px] border p-3.5 text-left transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-background',
                isSelected
                  ? 'border-[1.5px] border-accent bg-accent-subtle font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                  : 'border-border bg-surface font-normal text-foreground hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
              )}
            >
              <span aria-hidden="true" className="flex h-[22px] items-end gap-1">
                {EXPERIENCE_BAR_HEIGHTS.map((heightPx, barIndex) => {
                  const isFilled = barIndex < option.activeBars
                  return (
                    <span
                      key={heightPx}
                      style={{ height: `${heightPx}px` }}
                      className={cn(
                        'w-1.5 rounded-[2px]',
                        isSelected
                          ? isFilled
                            ? 'bg-accent'
                            : 'bg-accent/25'
                          : isFilled
                            ? 'bg-foreground-secondary'
                            : 'bg-border-strong dark:bg-surface-secondary',
                      )}
                    />
                  )
                })}
              </span>
              <span className="text-[13px] leading-[1.3]">{option.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function CursorLogo() {
  return (
    <svg
      viewBox="0 0 32 32"
      width="32"
      height="32"
      fill="none"
      aria-hidden="true"
      className="h-8 w-8"
    >
      <path
        d="M13 0 L26 7.5 L26 22.5 L13 30 L0 22.5 L0 7.5 L13 0 Z"
        fill="currentColor"
        className="text-foreground"
        transform="translate(3 2)"
      />
      <path
        d="M13 0 L0 7.5 L0 22.5 L13 15 L13 0 Z"
        fill="currentColor"
        className="text-foreground-secondary"
        transform="translate(16 9.5)"
      />
      <path d="M0 0 L14 5.5 L7.5 8 L5 15 L0 0 Z" fill="var(--surface)" transform="translate(9 8)" />
    </svg>
  )
}

function GithubCopilotLogo() {
  return (
    <svg
      viewBox="0 0 32 32"
      width="32"
      height="32"
      fill="none"
      aria-hidden="true"
      className="h-8 w-8"
    >
      <path
        d="M14 0 C7.5 0 3 4 2 9.5 C0.8 10.5 0 12 0 14 C0 16.5 1.5 18.5 3.5 19.2 C5.5 22 9.5 24 14 24 C18.5 24 22.5 22 24.5 19.2 C26.5 18.5 28 16.5 28 14 C28 12 27.2 10.5 26 9.5 C25 4 20.5 0 14 0 Z"
        fill="currentColor"
        className="text-foreground"
        transform="translate(2 4)"
      />
      <rect
        width="20"
        height="10"
        rx="4"
        fill="var(--surface)"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-foreground"
        transform="translate(6 12)"
      />
      <rect
        width="2.5"
        height="4"
        rx="1"
        fill="currentColor"
        className="text-foreground"
        transform="translate(10 15)"
      />
      <rect
        width="2.5"
        height="4"
        rx="1"
        fill="currentColor"
        className="text-foreground"
        transform="translate(19.5 15)"
      />
    </svg>
  )
}

function CodingToolLogo({ tool }: { tool: Exclude<CodingTool, 'other' | 'none-yet'> }) {
  if (tool === 'cursor') {
    return <CursorLogo />
  }
  if (tool === 'github-copilot') {
    return <GithubCopilotLogo />
  }
  const srcMap = {
    'claude-code': claudeCodeLogoUrl,
    codex: codexLogoUrl,
    'google-antigravity': googleAntigravityLogoUrl,
    opencode: opencodeLogoUrl,
  } as const

  const hasDarkSquareBadge = tool === 'codex' || tool === 'opencode'

  return (
    <img
      src={srcMap[tool]}
      alt=""
      width={32}
      height={32}
      className={cn(
        'h-8 w-8 shrink-0',
        hasDarkSquareBadge ? 'rounded-[8px] ring-1 ring-border-subtle' : '',
      )}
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
      <div role="group" aria-labelledby="q3-tools-heading" className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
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
                  'flex h-[113px] flex-col items-center justify-between rounded-[10px] border p-3 transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-background',
                  isSelected
                    ? 'border-[1.5px] border-accent bg-accent-subtle font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                    : 'border-border bg-surface font-normal text-foreground hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
                )}
              >
                <div className="flex w-full justify-end">
                  <CheckboxBox checked={isSelected} />
                </div>
                <CodingToolLogo tool={tile.value} />
                <span className="w-full truncate text-center text-[13px] leading-[1.3]">
                  {tile.label}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CODING_TOOL_CHIPS.map((chip) => {
            const isSelected = selectedTools.includes(chip.value)
            return (
              <button
                key={chip.value}
                type="button"
                role="checkbox"
                aria-checked={isSelected}
                disabled={disabled}
                onClick={() => onToggleTool(chip.value)}
                className={cn(
                  'inline-flex h-[34px] items-center rounded-[8px] border px-3 text-[13px] transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isSelected
                    ? 'border-[1.5px] border-accent bg-accent-subtle font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                    : 'border-border bg-surface font-normal text-foreground-secondary hover:bg-surface-hover-solid hover:text-foreground dark:hover:bg-surface-hover',
                )}
              >
                {chip.label}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function PlanningHabitIcon({ name }: { name: PlanningHabitItem['iconName'] }) {
  const Icon = ROLE_ICONS[name]
  return (
    <Icon className="h-[15px] w-[15px] shrink-0 text-foreground-secondary" aria-hidden="true" />
  )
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
                  ? 'bg-accent-subtle font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                  : 'bg-surface font-normal text-foreground hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <PlanningHabitIcon name={option.iconName} />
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
      <div role="group" aria-labelledby="q5-software-heading" className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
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
                    ? 'border-[1.5px] border-accent bg-accent-subtle font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
                    : 'border-border bg-surface font-normal text-foreground hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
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
        </div>

        <button
          type="button"
          role="checkbox"
          aria-checked={isOtherSelected}
          disabled={disabled}
          onClick={() => onToggleType('other')}
          className={cn(
            'inline-flex h-[34px] items-center rounded-[8px] border px-3 text-[13px] transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            isOtherSelected
              ? 'border-[1.5px] border-accent bg-accent-subtle font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]'
              : 'border-border bg-surface font-normal text-foreground-secondary hover:bg-surface-hover-solid hover:text-foreground dark:hover:bg-surface-hover',
          )}
        >
          Other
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
      <div role="group" aria-labelledby="q6-goals-heading" className="flex flex-col gap-1.5">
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
