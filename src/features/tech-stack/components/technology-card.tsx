import { ChevronDown, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import type {
  CompatibilityIssue,
  StackCategoryDefinition,
  StackSelectionItem,
  TechnologyDefinition,
} from '@/schemas/tech-stack'
import type { CategoryRequirementStatus } from '../domain/stack-capabilities'
import { TechnologyLogo } from './technology-logo'

export interface TechnologyCardProps {
  category: StackCategoryDefinition
  selection: StackSelectionItem
  technology: TechnologyDefinition | null
  isModified: boolean
  requirementStatus?: CategoryRequirementStatus
  providerName?: string
  allowClearOverride?: boolean
  companionNote?: string
  conflictIssue?: CompatibilityIssue
  onChooseTechnology: () => void
  onClearSelection?: () => void
  onRetryCategory?: () => void
  isRetryingCategory?: boolean
  /** Reference mode: keep the original card but block every selection mutation. */
  disabled?: boolean
}

export function TechnologyCard({
  category,
  selection,
  technology,
  isModified,
  requirementStatus,
  providerName,
  allowClearOverride = false,
  companionNote,
  conflictIssue,
  onChooseTechnology,
  onClearSelection,
  onRetryCategory,
  isRetryingCategory = false,
  disabled = false,
}: TechnologyCardProps) {
  const isConflict = Boolean(conflictIssue && technology)
  const isCustom = Boolean(technology?.isCustom)
  const isUnavailable = !technology && selection.recommendationStatus === 'unavailable'
  const isUnselected = !technology && !isUnavailable
  const isOptional = !category.required || allowClearOverride
  const canClear = Boolean(technology && isOptional && onClearSelection && !disabled)

  const statusBadge = isConflict
    ? { label: 'Conflict', tone: 'danger' as const }
    : isCustom
      ? { label: 'Custom', tone: 'accent' as const }
      : isModified
        ? { label: 'Modified', tone: 'neutral' as const }
        : null

  const metaHint =
    !statusBadge && !technology && requirementStatus === 'satisfied-by-baas' && providerName
      ? `Provided by ${providerName}`
      : !statusBadge && !technology && requirementStatus === 'implied' && providerName
        ? `Implied by ${providerName}`
        : !statusBadge && isOptional && isUnselected
          ? 'Optional'
          : null

  const baasCapabilitiesLabel =
    technology?.baasCapabilities && technology.baasCapabilities.length > 0
      ? `Provides: ${technology.baasCapabilities.join(', ')}`
      : null

  // A manual pick stores the catalog description as its rationale; the card already shows it.
  const ownRationale =
    selection.rationale === technology?.shortDescription ? '' : selection.rationale
  const detailText = !technology
    ? ''
    : isConflict
      ? conflictIssue!.message
      : isCustom
        ? technology.customContext ||
          selection.customContext ||
          'Custom technology selected for this category.'
        : baasCapabilitiesLabel || companionNote || ownRationale

  return (
    <article
      className={cn(
        'flex flex-col justify-between overflow-hidden rounded-[12px] border bg-surface transition-[border-color] duration-150 dark:bg-[#1C1C1C]',
        isConflict
          ? 'border-amber-500/60 dark:border-amber-500/50'
          : 'border-border hover:border-border-strong',
      )}
    >
      <div className="space-y-3 p-4.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[12px] font-medium text-foreground-muted">{category.name}</h2>
          {statusBadge ? (
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium transition-opacity duration-150',
                statusBadge.tone === 'danger' &&
                  'bg-amber-500/15 text-amber-800 dark:text-amber-300',
                statusBadge.tone === 'accent' &&
                  'bg-accent-subtle text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]',
                statusBadge.tone === 'neutral' &&
                  'bg-surface-subtle text-foreground-secondary dark:bg-[#2A2A2D] dark:text-foreground',
              )}
            >
              {statusBadge.label}
            </span>
          ) : metaHint ? (
            <span className="text-[11px] text-foreground-muted">{metaHint}</span>
          ) : null}
        </div>

        {technology ? (
          <>
            <div className="flex items-center gap-3">
              {!isCustom ? <TechnologyLogo technology={technology} size={36} /> : null}
              <div className="min-w-0">
                <p className="truncate text-[15px] font-medium text-foreground">
                  {technology.name}
                </p>
                <p className="truncate text-[12px] text-foreground-secondary">
                  {isCustom ? 'Custom technology' : technology.shortDescription}
                </p>
              </div>
            </div>

            {detailText ? (
              <p className="text-[13px] leading-[1.5] text-foreground-secondary">{detailText}</p>
            ) : null}
          </>
        ) : isUnavailable ? (
          <>
            <p className="text-[15px] font-medium text-foreground">Recommendation unavailable</p>
            <p className="text-[13px] leading-[1.5] text-foreground-secondary">
              {selection.rationale ||
                `Couldn't load ${category.name.toLowerCase()} recommendation. Retry or choose manually.`}
            </p>
          </>
        ) : (
          <>
            <p className="text-[15px] font-medium text-foreground">No technology selected</p>
            <p className="text-[13px] leading-[1.5] text-foreground-secondary">
              {requirementStatus === 'satisfied-by-baas' && providerName
                ? `${providerName} covers this capability. Override with a dedicated provider only if needed.`
                : requirementStatus === 'implied' && providerName
                  ? `Already implied by ${providerName}. Override only if targeting a different runtime.`
                  : selection.rationale || category.description}
            </p>
          </>
        )}
      </div>

      {isUnavailable ? (
        <div className="flex h-[38px] items-center justify-between border-t border-border/80 bg-surface-subtle/40 px-4 dark:bg-[#19191B]">
          <button
            type="button"
            onClick={onRetryCategory}
            disabled={isRetryingCategory || disabled}
            className="text-[12px] font-medium text-accent-text hover:underline disabled:opacity-50"
          >
            {isRetryingCategory ? 'Retrying...' : 'Retry'}
          </button>
          <button
            type="button"
            onClick={onChooseTechnology}
            disabled={disabled}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-foreground-secondary transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-foreground-secondary"
          >
            <span>Choose manually</span>
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex h-[38px] items-center border-t border-border/80">
          <button
            type="button"
            onClick={onChooseTechnology}
            disabled={disabled}
            aria-label={
              isUnselected
                ? `Choose technology for ${category.name}`
                : `Change technology for ${category.name}`
            }
            className="flex h-full min-w-0 flex-1 items-center justify-between px-4 text-[12px] font-medium text-foreground-secondary transition-colors hover:bg-surface-subtle/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-foreground-secondary"
          >
            <span>{isUnselected ? 'Choose technology' : 'Change technology'}</span>
            <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
          {canClear ? (
            <button
              type="button"
              onClick={onClearSelection}
              aria-label={`Clear ${category.name} selection`}
              className="inline-flex h-full shrink-0 items-center gap-1 border-l border-border/80 px-3 text-[12px] font-medium text-foreground-muted transition-colors hover:bg-surface-subtle/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
            >
              <X className="size-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          ) : null}
        </div>
      )}
    </article>
  )
}
