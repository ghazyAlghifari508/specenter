import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getCategoryComparisonTable } from '@/features/tech-stack/content/technology-catalog'
import { TechnologyLogo } from './technology-logo'

export interface TechnologyComparisonProps {
  categoryId: string
  categoryName: string
  isFintrackProject: boolean
  pendingTechId: string | null
  onBack: () => void
  onSelectTechnology: (technologyId: string) => void
}

export function TechnologyComparison({
  categoryId,
  categoryName,
  isFintrackProject,
  pendingTechId,
  onBack,
  onSelectTechnology,
}: TechnologyComparisonProps) {
  const table = getCategoryComparisonTable({
    categoryId,
    isFintrackProject,
  })

  if (!table) {
    return (
      <div className="space-y-4">
        <p className="text-[14px] text-foreground-secondary">
          A side-by-side comparison table is unavailable for {categoryName.toLowerCase()} in this
          local catalog. Review available options or add a custom technology instead.
        </p>
        <div className="flex justify-start border-t border-border pt-4">
          <Button type="button" variant="secondary" size="sm" onClick={onBack}>
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back</span>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-[10px] border border-border">
        <table className="w-full min-w-[540px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-border bg-surface-subtle/60 dark:bg-[#222226]">
              <th
                scope="col"
                className="w-[150px] px-3 py-3 text-[12px] font-medium text-foreground-muted"
              >
                Dimension
              </th>
              {table.columns.map((col) => (
                <th
                  key={col.technologyId}
                  scope="col"
                  className="px-3 py-3 font-medium text-foreground"
                >
                  <div className="flex items-center gap-2">
                    <TechnologyLogo
                      logoKey={col.logoKey}
                      darkLogoKey={col.darkLogoKey}
                      name={col.name}
                      size={28}
                    />
                    <span>{col.name}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {table.rows.map((row) => (
              <tr key={row.dimension} className="bg-surface dark:bg-[#1C1C1C]">
                <th
                  scope="row"
                  className="px-3 py-2.5 text-[12px] font-medium text-foreground-muted"
                >
                  {row.dimension}
                </th>
                {row.values.map((val, colIdx) => (
                  <td
                    key={`${row.dimension}-${colIdx}`}
                    className="px-3 py-2.5 text-foreground-secondary"
                  >
                    {val}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>

          <tfoot>
            <tr className="border-t border-border bg-surface dark:bg-[#1C1C1C]">
              <td className="px-3 py-3" />
              {table.columns.map((col) => {
                const isSelected = pendingTechId === col.technologyId
                return (
                  <td key={col.technologyId} className="px-3 py-3">
                    <Button
                      type="button"
                      variant={isSelected ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={() => onSelectTechnology(col.technologyId)}
                    >
                      {isSelected ? 'Selected' : 'Select'}
                    </Button>
                  </td>
                )
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="flex items-center justify-between border-t border-border pt-3">
        <Button type="button" variant="secondary" size="sm" onClick={onBack}>
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to selection</span>
        </Button>
      </div>
    </div>
  )
}
