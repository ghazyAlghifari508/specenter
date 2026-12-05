import { WorkspaceAssistantComposer } from '@/components/layout/main-workspace/workspace-assistant'
import type { SelectedPrdContext } from '@/schemas/prd'
import type { PrdContextualAction } from '@/services/prd-assistant'
import { SelectedContextChip } from './selected-context'

export interface AssistantComposerProps {
  value: string
  selectedContext: SelectedPrdContext | null
  isGenerating: boolean
  disabled?: boolean
  onChange: (value: string) => void
  onSubmit: (instruction: string) => void
  onClearContext: () => void
  onStopGenerating: () => void
  onRunContextualAction: (action: PrdContextualAction) => void
}

export function AssistantComposer({
  value,
  selectedContext,
  isGenerating,
  disabled = false,
  onChange,
  onSubmit,
  onClearContext,
  onStopGenerating,
  onRunContextualAction,
}: AssistantComposerProps) {
  return (
    <WorkspaceAssistantComposer
      value={value}
      ariaLabel="PRD Assistant instruction"
      placeholder={
        selectedContext ? 'Describe the changes you want...' : 'Ask anything about this PRD...'
      }
      isGenerating={isGenerating}
      disabled={disabled}
      onChange={onChange}
      onSubmit={onSubmit}
      onStop={onStopGenerating}
    >
      {selectedContext ? (
        <SelectedContextChip
          context={selectedContext}
          disabled={disabled || isGenerating}
          onClearContext={onClearContext}
          onRunContextualAction={onRunContextualAction}
        />
      ) : null}
    </WorkspaceAssistantComposer>
  )
}
