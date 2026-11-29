import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type {
  AcConditionPhase,
  AcScenarioType,
  AcceptanceCriterion,
  CriterionCondition,
} from '@/schemas/ac'

export interface CriterionEditorProps {
  criterion: AcceptanceCriterion
  featureOptions: Array<{ id: string; title: string }>
  requirementOptions: Array<{ id: string; label: string }>
  onSave: (criterion: AcceptanceCriterion) => void
  onCancel: () => void
  isNew?: boolean
}

const SCENARIO_OPTIONS: Array<{ value: AcScenarioType | ''; label: string }> = [
  { value: '', label: 'Unclassified' },
  { value: 'happy-path', label: 'Happy path' },
  { value: 'validation', label: 'Validation' },
  { value: 'error-handling', label: 'Error handling' },
  { value: 'access-control', label: 'Access control' },
]

const PHASE_OPTIONS: Array<{ value: AcConditionPhase; label: string }> = [
  { value: 'given', label: 'Given' },
  { value: 'when', label: 'When' },
  { value: 'then', label: 'Then' },
]

const FIELD_CLASS =
  'h-9 w-full rounded-[7px] border border-border-input bg-input-bg px-2.5 text-[12px] text-foreground outline-none focus:border-accent'

type TextField = 'title' | 'givenText' | 'whenText' | 'thenText'

const FIELD_NAMES: Record<TextField, string> = {
  title: 'Title',
  givenText: 'Given',
  whenText: 'When',
  thenText: 'Then',
}
const ERROR_CLASS = 'mt-1 text-[11px] text-danger-text'

export function CriterionEditor({
  criterion,
  featureOptions,
  requirementOptions,
  onSave,
  onCancel,
  isNew = false,
}: CriterionEditorProps) {
  const [title, setTitle] = useState(criterion.title)
  const [givenText, setGivenText] = useState(criterion.givenText)
  const [whenText, setWhenText] = useState(criterion.whenText)
  const [thenText, setThenText] = useState(criterion.thenText)
  const [featureId, setFeatureId] = useState(criterion.featureId ?? '')
  const [scenarioType, setScenarioType] = useState<AcScenarioType | ''>(
    criterion.scenarioType ?? '',
  )
  const [sourceRequirementIds, setSourceRequirementIds] = useState([
    ...criterion.sourceRequirementIds,
  ])
  const [requirementToAdd, setRequirementToAdd] = useState('')
  const [conditions, setConditions] = useState<CriterionCondition[]>([
    ...criterion.additionalConditions,
  ])
  const [attemptedSave, setAttemptedSave] = useState(false)

  const values: Record<TextField, string> = { title, givenText, whenText, thenText }
  const fieldError = (field: TextField): string | null =>
    values[field].trim().length === 0 ? `${FIELD_NAMES[field]} is required.` : null
  const conditionErrors = conditions.map((condition) =>
    condition.text.trim().length === 0 ? 'Condition text is required.' : null,
  )
  const canSave =
    Object.values(values).every((value) => value.trim().length > 0) &&
    conditionErrors.every((error) => error === null)

  function handleSave() {
    setAttemptedSave(true)
    if (!canSave) {
      return
    }
    onSave({
      ...criterion,
      title: title.trim(),
      givenText: givenText.trim(),
      whenText: whenText.trim(),
      thenText: thenText.trim(),
      featureId: featureId || null,
      scenarioType: scenarioType || null,
      sourceRequirementIds: [...new Set(sourceRequirementIds)],
      additionalConditions: conditions.map((condition) => ({
        ...condition,
        text: condition.text.trim(),
      })),
    })
  }

  const textFields: Array<{ field: TextField; label: string; setValue: (value: string) => void }> =
    [
      { field: 'title', label: 'Criterion title', setValue: setTitle },
      { field: 'givenText', label: 'Given', setValue: setGivenText },
      { field: 'whenText', label: 'When', setValue: setWhenText },
      { field: 'thenText', label: 'Then', setValue: setThenText },
    ]

  return (
    <div className="space-y-3" data-testid="criterion-editor">
      {textFields.map(({ field, label, setValue }) => (
        <div key={field}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label
              className="text-[11px] font-medium text-foreground-secondary"
              htmlFor={`ac-${field}`}
            >
              {label}
            </label>
            {field === 'givenText' ? (
              <button
                type="button"
                onClick={() =>
                  setConditions((current) => [
                    ...current,
                    {
                      id: `cond_${criterion.id}_${current.length + 1}_${Date.now()}`,
                      phase: 'given',
                      text: '',
                    },
                  ])
                }
                className="text-[11px] text-accent hover:underline"
              >
                + Add condition
              </button>
            ) : null}
          </div>
          {field === 'title' ? (
            <input
              id={`ac-${field}`}
              aria-label={label}
              className={FIELD_CLASS}
              value={values[field]}
              onChange={(event) => setValue(event.target.value)}
            />
          ) : (
            <textarea
              id={`ac-${field}`}
              aria-label={label}
              className={`${FIELD_CLASS} min-h-[54px] resize-y`}
              value={values[field]}
              onChange={(event) => setValue(event.target.value)}
            />
          )}
          {attemptedSave && fieldError(field) ? (
            <p className={ERROR_CLASS}>{fieldError(field)}</p>
          ) : null}
        </div>
      ))}

      {conditions.length > 0 ? (
        <div className="space-y-2 rounded-[7px] border border-border p-2.5">
          <p className="text-[11px] font-medium text-foreground-secondary">Additional conditions</p>
          {conditions.map((condition, index) => (
            <div key={condition.id} className="grid grid-cols-[84px_1fr_auto] gap-2">
              <select
                aria-label={`Condition ${index + 1} phase`}
                className={FIELD_CLASS}
                value={condition.phase}
                onChange={(event) =>
                  setConditions((current) =>
                    current.map((item) =>
                      item.id === condition.id
                        ? { ...item, phase: event.target.value as AcConditionPhase }
                        : item,
                    ),
                  )
                }
              >
                {PHASE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Condition ${index + 1} text`}
                className={FIELD_CLASS}
                placeholder="And ..."
                value={condition.text}
                onChange={(event) =>
                  setConditions((current) =>
                    current.map((item) =>
                      item.id === condition.id ? { ...item, text: event.target.value } : item,
                    ),
                  )
                }
              />
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove condition ${index + 1}`}
                onClick={() =>
                  setConditions((current) => current.filter((item) => item.id !== condition.id))
                }
              >
                Remove
              </Button>
              {attemptedSave && conditionErrors[index] ? (
                <p className={`${ERROR_CLASS} col-span-3`}>{conditionErrors[index]}</p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label
            className="mb-1 block text-[11px] font-medium text-foreground-secondary"
            htmlFor="ac-feature"
          >
            Feature
          </label>
          <select
            id="ac-feature"
            aria-label="Feature"
            className={FIELD_CLASS}
            value={featureId}
            onChange={(event) => setFeatureId(event.target.value)}
          >
            <option value="">Unassigned</option>
            {featureOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            className="mb-1 block text-[11px] font-medium text-foreground-secondary"
            htmlFor="ac-scenario-type"
          >
            Scenario type
          </label>
          <select
            id="ac-scenario-type"
            aria-label="Scenario type"
            className={FIELD_CLASS}
            value={scenarioType}
            onChange={(event) => setScenarioType(event.target.value as AcScenarioType | '')}
          >
            {SCENARIO_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <span className="text-[11px] font-medium text-foreground-secondary">
          Source requirements
        </span>
        <div className="mt-1 flex flex-wrap gap-1">
          {sourceRequirementIds.map((id) => (
            <button
              key={id}
              type="button"
              aria-label={`Remove requirement ${id}`}
              onClick={() =>
                setSourceRequirementIds((current) => current.filter((item) => item !== id))
              }
              className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground-secondary hover:text-danger-text"
            >
              {id} - Remove
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex gap-2">
          <select
            aria-label="Link source requirement"
            className={FIELD_CLASS}
            value={requirementToAdd}
            onChange={(event) => setRequirementToAdd(event.target.value)}
          >
            <option value="">Select a PRD requirement</option>
            {requirementOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="secondary"
            disabled={!requirementToAdd}
            onClick={() => {
              if (!requirementToAdd || sourceRequirementIds.includes(requirementToAdd)) {
                return
              }
              setSourceRequirementIds((current) => [...current, requirementToAdd])
              setRequirementToAdd('')
            }}
          >
            Link
          </Button>
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-3">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" onClick={handleSave}>
          {isNew ? 'Save criterion' : 'Save changes'}
        </Button>
      </div>
    </div>
  )
}
