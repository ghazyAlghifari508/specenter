import type { RecommendationReasoningGroup } from '@/schemas/tech-stack'

export interface RecommendationReasoningProps {
  groups: readonly RecommendationReasoningGroup[]
  isModified?: boolean
}

export function RecommendationReasoning({
  groups,
  isModified = false,
}: RecommendationReasoningProps) {
  if (groups.length === 0) {
    return null
  }

  return (
    <div className="mt-3 space-y-2 border-t border-border/80 pt-3">
      {isModified ? (
        <p className="text-[12px] text-foreground-muted">
          Rationale below describes the original AI recommendation baseline prior to your manual
          modifications.
        </p>
      ) : null}

      <dl className="space-y-2">
        {groups.map((group) => (
          <div
            key={group.label}
            className="flex flex-col gap-0.5 text-[13px] leading-[1.45] sm:flex-row sm:gap-4"
          >
            <dt className="w-[160px] shrink-0 font-medium text-foreground">{group.label}</dt>
            <dd className="flex-1 text-foreground-secondary">{group.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
