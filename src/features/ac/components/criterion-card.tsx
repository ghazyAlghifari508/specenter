import { ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import type { AcceptanceCriterion } from '@/schemas/ac'

export type AcSourceState = 'valid' | 'unlinked' | 'missing' | 'changed'

export interface CriterionCardProps {
  criterion: AcceptanceCriterion
  featureTitle?: string
  requirementLabel?: string
  sourceState?: AcSourceState
  isEditing?: boolean
  collapsed?: boolean
  readOnly?: boolean
  onToggleCollapse?: () => void
  onEdit: () => void
  onEditWithAi: () => void
  onDuplicate: () => void
  onMoveToFeature: () => void
  onLinkRequirement: () => void
  onCopyMarkdown: () => void
  onDelete: () => void
  onOpenRequirement: () => void
  children?: ReactNode
}

const STEP_LABELS = [
  { phase: 'given', key: 'givenText', label: 'GIVEN' },
  { phase: 'when', key: 'whenText', label: 'WHEN' },
  { phase: 'then', key: 'thenText', label: 'THEN' },
] as const

export function CriterionCard({
  criterion,
  featureTitle,
  requirementLabel,
  sourceState = 'valid',
  isEditing = false,
  collapsed = false,
  readOnly = false,
  onToggleCollapse,
  onEdit,
  onEditWithAi,
  onDuplicate,
  onMoveToFeature,
  onLinkRequirement,
  onCopyMarkdown,
  onDelete,
  onOpenRequirement,
  children,
}: CriterionCardProps) {
  const displayId = criterion.displayId || criterion.id
  const actions = (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions for ${displayId}`}
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
      >
        <SlidersHorizontal className="size-3.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-[190px]">
        <DropdownMenuItem onClick={onEdit}>Edit criterion</DropdownMenuItem>
        <DropdownMenuItem onClick={onEditWithAi}>Edit with AI</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onDuplicate}>Duplicate</DropdownMenuItem>
        <DropdownMenuItem onClick={onMoveToFeature}>Move to feature</DropdownMenuItem>
        <DropdownMenuItem onClick={onLinkRequirement}>Link requirement</DropdownMenuItem>
        <DropdownMenuItem onClick={onCopyMarkdown}>Copy as Markdown</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onClick={onDelete}>
          Delete criterion
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <article
      data-criterion-id={criterion.id}
      className={cn(
        'rounded-[10px] border bg-surface-elevated p-3.5',
        isEditing ? 'border-accent' : 'border-border',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-1.5">
          {onToggleCollapse ? (
            <button
              type="button"
              aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${displayId}`}
              aria-expanded={!collapsed}
              onClick={onToggleCollapse}
              className="mt-0.5 rounded-[5px] p-0.5 text-foreground-muted hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              {collapsed ? (
                <ChevronRight className="size-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-3.5" aria-hidden="true" />
              )}
            </button>
          ) : null}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground-secondary">
                {displayId}
              </span>
              {criterion.featureId && featureTitle ? (
                <span className="truncate text-[11px] text-foreground-muted">{featureTitle}</span>
              ) : null}
              {readOnly ? (
                <span className="text-[11px] text-foreground-muted">Read-only</span>
              ) : null}
            </div>
            <h3 className="mt-1.5 text-[13px] font-medium text-foreground">{criterion.title}</h3>
          </div>
        </div>
        {readOnly ? null : actions}
      </div>

      {collapsed
        ? null
        : (children ?? (
            <div className="mt-3 space-y-2">
              {STEP_LABELS.map((step) => {
                const additional = criterion.additionalConditions.filter(
                  (condition) => condition.phase === step.phase,
                )
                return (
                  <div key={step.key}>
                    <div className="grid grid-cols-[52px_1fr] gap-2">
                      <span className="pt-px text-[10px] font-semibold tracking-wide text-foreground-muted">
                        {step.label}
                      </span>
                      <p className="text-[12px] leading-[18px] text-foreground-secondary">
                        {criterion[step.key]}
                      </p>
                    </div>
                    {additional.map((condition) => (
                      <div
                        key={condition.id}
                        className="grid grid-cols-[52px_1fr] gap-2 text-[12px] leading-[18px] text-foreground-secondary"
                      >
                        <span className="pt-px text-[10px] font-semibold tracking-wide text-foreground-muted">
                          AND
                        </span>
                        <p>{condition.text}</p>
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          ))}

      {collapsed ? null : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {sourceState === 'unlinked' ? (
            <>
              <span className="text-[11px] text-foreground-muted">Unlinked requirement</span>
              {readOnly ? null : (
                <button
                  type="button"
                  onClick={onLinkRequirement}
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  Link requirement
                </button>
              )}
            </>
          ) : requirementLabel ? (
            <button
              type="button"
              onClick={onOpenRequirement}
              className="text-[11px] text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
            >
              {requirementLabel} - Open source
            </button>
          ) : null}
          {sourceState === 'missing' || sourceState === 'changed' ? (
            <span className="text-[11px] text-amber-700 dark:text-amber-200">
              {sourceState === 'missing'
                ? 'Source requirement missing - review'
                : 'Source changed - review'}
            </span>
          ) : null}
        </div>
      )}
    </article>
  )
}
