import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import { TECH_LOGO_MAP } from '@/features/tech-stack/content/technology-logo-map'
import {
  MOBILE_ARCHITECTURE_OPTIONS,
  WEB_ARCHITECTURE_OPTIONS,
} from '@/features/tech-stack/domain/architecture'
import type { ProjectTechStackDraft } from '@/schemas/tech-stack'
import { RecommendationReasoning } from './recommendation-reasoning'
import { TechnologyLogo } from './technology-logo'

const ARCHITECTURE_OPTIONS = [...WEB_ARCHITECTURE_OPTIONS, ...MOBILE_ARCHITECTURE_OPTIONS]

export interface RecommendationOverviewProps {
  draft: ProjectTechStackDraft
  modifiedCount: number
  onResetToRecommended: () => void
  isResetDisabled?: boolean
}

export function RecommendationOverview({
  draft,
  modifiedCount,
  onResetToRecommended,
  isResetDisabled = false,
}: RecommendationOverviewProps) {
  const [expanded, setExpanded] = useState(false)
  const baseline = draft.baseline

  // Manual-only mode must not fabricate an AI recommendation overview card.
  if (!baseline || baseline.mode === 'manual-only') {
    return null
  }

  const currentTechnologiesWithLogos = draft.selections
    .map((sel) => resolveTechnology(sel.technologyId, draft.customTechnologies))
    .filter(
      (tech): tech is NonNullable<typeof tech> =>
        tech !== null && !tech.isCustom && Boolean(tech.logoKey && TECH_LOGO_MAP[tech.logoKey]),
    )

  const originalNames = baseline.items
    .map((item) => resolveTechnology(item.technologyId, draft.customTechnologies)?.name)
    .filter((name): name is string => Boolean(name))

  // The baseline summary describes the architecture it was recommended for; after
  // a switch it must not read as a description of the current stack.
  const recommendedFor =
    baseline.architectureMode && baseline.architectureMode !== draft.architectureMode
      ? (ARCHITECTURE_OPTIONS.find((option) => option.mode === baseline.architectureMode)?.label ??
        'another architecture')
      : null
  const isModified = modifiedCount > 0 || recommendedFor !== null

  return (
    <section
      aria-label="Stack overview"
      className="w-full rounded-[12px] border border-border bg-surface p-5 dark:bg-[#1C1C1C]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-foreground-secondary">
          {modifiedCount > 0
            ? `Selected stack (${modifiedCount} modified)`
            : isModified
              ? 'Selected stack'
              : 'AI recommended stack'}
        </span>

        {isModified ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 px-2 text-[12px] font-medium text-accent-text hover:text-accent"
            onClick={onResetToRecommended}
            disabled={isResetDisabled}
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            <span>Reset to recommended</span>
          </Button>
        ) : null}
      </div>

      {currentTechnologiesWithLogos.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {currentTechnologiesWithLogos.map((tech, index) => (
            <TechnologyLogo key={`${tech.id}-${index}`} technology={tech} size={36} />
          ))}
        </div>
      ) : null}

      <p className="mt-3 text-[14px] leading-[1.5] text-foreground">
        {recommendedFor
          ? `The AI recommendation was made for ${recommendedFor}: ${originalNames.join(', ')}.`
          : isModified && originalNames.length > 0
            ? `Original AI recommendation: ${originalNames.join(', ')}.`
            : baseline.summary}
      </p>

      {baseline.reasoningGroups.length > 0 ? (
        <div className="mt-2.5">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span>Why this stack?</span>
            {expanded ? (
              <ChevronUp className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            )}
          </button>

          {expanded ? (
            <RecommendationReasoning groups={baseline.reasoningGroups} isModified={isModified} />
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
