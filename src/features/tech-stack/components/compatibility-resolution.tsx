import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  buildResolutionOptions,
  type ConflictResolutionOption,
} from '@/features/tech-stack/compatibility-rules'
import { cn } from '@/lib/cn'
import type {
  CompatibilityIssue,
  StackSelectionItem,
  TechnologyDefinition,
} from '@/schemas/tech-stack'

export interface CompatibilityResolutionDialogProps {
  open: boolean
  selections: readonly StackSelectionItem[]
  customTechnologies: Record<string, TechnologyDefinition>
  issues?: readonly CompatibilityIssue[]
  onOpenChange: (open: boolean) => void
  onApplyChanges: (changes: { categoryId: string; technologyId: string | null }[]) => void
  onChooseCategory: (categoryId: string) => void
}

export function CompatibilityResolutionDialog({
  open,
  selections,
  customTechnologies,
  issues,
  onOpenChange,
  onApplyChanges,
  onChooseCategory,
}: CompatibilityResolutionDialogProps) {
  const { subtitle, choices } = buildResolutionOptions({
    selections,
    customTechnologies,
    issues,
  })
  const [selectedChoiceId, setSelectedChoiceId] = useState<ConflictResolutionOption['id']>(
    choices[0]?.id ?? 'keep-frontend',
  )

  const handleApply = () => {
    const activeChoice = choices.find((c) => c.id === selectedChoiceId) ?? choices[0]
    if (!activeChoice) {
      onOpenChange(false)
      return
    }
    if (activeChoice.id === 'choose-framework') {
      const targetCategory =
        issues?.find((issue) => (issue.severity ?? 'hard') === 'hard')?.affectedCategoryIds[0] ??
        'framework'
      onOpenChange(false)
      onChooseCategory(targetCategory)
      return
    }
    if (activeChoice.applyChanges) {
      onApplyChanges(activeChoice.applyChanges)
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-[520px]">
        <DialogHeader>
          <DialogTitle>Resolve technology choices</DialogTitle>
          <DialogDescription>{subtitle}</DialogDescription>
        </DialogHeader>

        <div role="radiogroup" aria-label="Conflict resolution options" className="space-y-2.5">
          {choices.map((choice) => {
            const isSelected = selectedChoiceId === choice.id
            return (
              <button
                key={choice.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setSelectedChoiceId(choice.id)}
                className={cn(
                  'flex w-full flex-col gap-0.5 rounded-[10px] border px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isSelected
                    ? 'border-accent bg-accent-subtle/40 dark:bg-[#0D2C36]/40'
                    : 'border-border bg-surface hover:border-border-strong dark:bg-[#1C1C1C]',
                )}
              >
                <span className="text-[14px] font-medium text-foreground">{choice.title}</span>
                <span className="text-[12px] text-foreground-secondary">{choice.description}</span>
              </button>
            )
          })}
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={handleApply}>
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
