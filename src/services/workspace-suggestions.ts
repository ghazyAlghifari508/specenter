import {
  WorkspaceSuggestResultSchema,
  type AiFailureReason,
  type WorkspaceSuggestInput,
  type WorkspaceSuggestion,
} from '@/schemas/ai'
import { suggestWorkspaceFn } from '@/services/ai-functions'

export interface WorkspaceSuggestionService {
  /** Suggestions for the saved artifact. Unchanged content returns the stored ones. */
  suggest: (input: WorkspaceSuggestInput) => Promise<WorkspaceSuggestion[]>
}

export class WorkspaceSuggestionError extends Error {
  readonly reason: AiFailureReason
  constructor(reason: AiFailureReason, message: string) {
    super(message)
    this.name = 'WorkspaceSuggestionError'
    this.reason = reason
  }
}

export const serverWorkspaceSuggestionService: WorkspaceSuggestionService = {
  async suggest(input) {
    const response = await suggestWorkspaceFn({ data: input })
    if (!response.ok) throw new WorkspaceSuggestionError(response.reason, response.message)
    const parsed = WorkspaceSuggestResultSchema.safeParse(response.result)
    if (!parsed.success) {
      throw new WorkspaceSuggestionError('invalid-output', 'The suggestions are unreadable.')
    }
    return parsed.data.suggestions
  },
}
