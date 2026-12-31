import { Search } from 'lucide-react'
import type { AcFilterState, AcScenarioType } from '@/schemas/ac'

export interface CriteriaFiltersProps {
  filters: AcFilterState
  modules: ReadonlyArray<{ id: string; title: string }>
  onChange: (filters: AcFilterState) => void
  onClear: () => void
}

const SCENARIO_OPTIONS: Array<{ value: AcScenarioType; label: string }> = [
  { value: 'happy-path', label: 'Happy path' },
  { value: 'validation', label: 'Validation' },
  { value: 'error-handling', label: 'Error handling' },
  { value: 'access-control', label: 'Access control' },
]

export function CriteriaFilters({ filters, modules, onChange, onClear }: CriteriaFiltersProps) {
  const activeTypes = filters.scenarioTypes ?? []
  const hasFilters = Boolean(
    filters.query || filters.moduleId || activeTypes.length > 0 || filters.unlinkedOnly,
  )

  function toggleType(type: AcScenarioType) {
    onChange({
      ...filters,
      scenarioTypes: activeTypes.includes(type)
        ? activeTypes.filter((item) => item !== type)
        : [...activeTypes, type],
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="ac-filters">
      <div className="relative min-w-[180px] flex-1">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-foreground-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          name="criteria-search"
          aria-label="Search criteria"
          placeholder="Search criteria..."
          value={filters.query ?? ''}
          onChange={(event) => onChange({ ...filters, query: event.target.value })}
          className="h-8 w-full rounded-[7px] border border-border-input bg-input-bg pl-8 pr-2 text-[12px] text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:border-accent"
        />
      </div>
      <select
        aria-label="Filter by module"
        value={filters.moduleId ?? ''}
        onChange={(event) => onChange({ ...filters, moduleId: event.target.value || null })}
        className="h-8 rounded-[7px] border border-border-input bg-input-bg px-2 text-[12px] text-foreground-secondary focus-visible:outline-none focus-visible:border-accent"
      >
        <option value="">All modules</option>
        {modules.map((module) => (
          <option key={module.id} value={module.id}>
            {module.title}
          </option>
        ))}
      </select>
      <div className="flex h-8 items-center gap-1 rounded-[7px] border border-border-input bg-input-bg px-2">
        <span className="text-[11px] text-foreground-muted">Scenario types</span>
        {SCENARIO_OPTIONS.map((option) => (
          <label
            key={option.value}
            className="flex items-center gap-1 text-[11px] text-foreground-secondary"
          >
            <input
              type="checkbox"
              name="criteria-type"
              checked={activeTypes.includes(option.value)}
              onChange={() => toggleType(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      <label className="flex h-8 items-center gap-1.5 text-[11px] text-foreground-secondary">
        <input
          type="checkbox"
          name="criteria-unlinked"
          checked={Boolean(filters.unlinkedOnly)}
          onChange={(event) => onChange({ ...filters, unlinkedOnly: event.target.checked })}
        />
        Unlinked requirements
      </label>
      {hasFilters ? (
        <button
          type="button"
          onClick={onClear}
          className="h-8 rounded-[7px] px-2 text-[11px] text-accent hover:bg-accent-soft"
        >
          Clear filters
        </button>
      ) : null}
    </div>
  )
}
