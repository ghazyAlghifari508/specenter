import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { TechnologyDefinition } from '@/schemas/tech-stack'
import { TechnologyLogo } from './technology-logo'

export interface TechnologyDetailsProps {
  technology: TechnologyDefinition
  onBack: () => void
  onSelect: (technologyId: string) => void
}

export function TechnologyDetails({ technology, onBack, onSelect }: TechnologyDetailsProps) {
  const details = technology.details

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        {!technology.isCustom ? <TechnologyLogo technology={technology} size={36} /> : null}
        <div>
          <h3 className="text-[18px] font-medium text-foreground">{technology.name}</h3>
          <p className="text-[13px] text-foreground-secondary">{technology.shortDescription}</p>
        </div>
      </div>

      {details ? (
        <div className="space-y-4 text-[13px] leading-[1.55]">
          <div>
            <h4 className="text-[12px] font-medium text-foreground-muted">
              Why it fits this project
            </h4>
            <p className="mt-1 text-foreground">{details.whyItFits}</p>
          </div>

          <div>
            <h4 className="text-[12px] font-medium text-foreground-muted">Advantages</h4>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground-secondary">
              {details.advantages.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-[12px] font-medium text-foreground-muted">Considerations</h4>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground-secondary">
              {details.considerations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          {details.relevantTo.length > 0 ? (
            <div>
              <h4 className="text-[12px] font-medium text-foreground-muted">Relevant to</h4>
              <p className="mt-1 text-foreground-secondary">{details.relevantTo.join(' / ')}</p>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="rounded-[10px] border border-border bg-surface-subtle p-3.5 text-[13px] text-foreground-secondary dark:bg-[#222226]">
          <p className="font-medium text-foreground">Catalog summary</p>
          <p className="mt-1">
            {technology.customContext || technology.shortDescription}. Extended comparison notes are
            not included in this local catalog entry.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
        <Button type="button" variant="secondary" size="sm" onClick={onBack}>
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to alternatives</span>
        </Button>

        <Button type="button" variant="primary" size="sm" onClick={() => onSelect(technology.id)}>
          Select {technology.name}
        </Button>
      </div>
    </div>
  )
}
