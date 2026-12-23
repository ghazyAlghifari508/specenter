import { describe, expect, it, vi } from 'vitest'
import { AnalyzeIdeaResultSchema } from '@/schemas/ai'
import type { ExecutionHooks } from '@/server/ai/execution'
import { AnalyzeIdeaModelOutputSchema } from '@/server/ai/discovery-schemas'

const modelOutput = {
  categoryKey: 'generic',
  inferredName: 'Workflow planner',
  analysisSummary: 'A focused workflow for planning records.',
}

vi.mock('@/server/ai/operation-runner', () => ({
  runInteractiveOperation: vi.fn(
    async (options: {
      operationId: string
      execute: (input: {
        operationId: string
        hooks: ExecutionHooks
        signal: AbortSignal
      }) => Promise<unknown>
    }) => {
      const hooks: ExecutionHooks = {
        beginAttempt: async () => ({
          attemptId: 'attempt-1',
          attemptNumber: 1,
          startedAtMs: 0,
          startedAtIso: new Date(0).toISOString(),
        }),
        finishAttempt: async () => undefined,
        isCancellationRequested: async () => false,
      }
      const result = await options.execute({
        operationId: options.operationId,
        hooks,
        signal: new AbortController().signal,
      })
      return { ok: true as const, operationId: options.operationId, result }
    },
  ),
}))

describe('idea analysis model contract', () => {
  it('does not require the model to define canonical Discovery questions', () => {
    expect(AnalyzeIdeaModelOutputSchema.safeParse(modelOutput).success).toBe(true)
  })

  it('rejects model-supplied canonical questions instead of accepting them as analysis', () => {
    const parsed = AnalyzeIdeaModelOutputSchema.safeParse({
      ...modelOutput,
      questions: [
        {
          id: 'BL01',
          code: 'BL01',
          sectionTitle: 'Project basics',
          prompt: 'A model-authored baseline question',
          helperText: '',
          type: 'short-text',
          presentation: 'rows',
          required: true,
          allowOther: false,
          allowAddFeature: false,
          allowNotSureYet: false,
          allowNothingElse: false,
          options: [],
        },
      ],
    })

    expect(parsed.success).toBe(false)
  })
})

describe('idea analysis execution boundary', () => {
  it('returns an empty adaptive question list after real structured analysis', async () => {
    const { executeAnalyzeIdeaForAccount } = await import('@/server/ai/discovery-operations')
    const structuredGenerator = vi.fn(async () => ({
      output: modelOutput,
      usage: undefined,
      text: JSON.stringify(modelOutput),
      finishReason: 'stop',
    }))

    const result = await executeAnalyzeIdeaForAccount(
      'account_test',
      { ideaText: 'A workflow planner for small teams' },
      { structuredGenerator, limits: { maxAttempts: 1, backoffBaseMs: 0 } },
    )

    expect(result).toMatchObject({
      ok: true,
      result: { ...modelOutput, questions: [] },
    })
    expect(structuredGenerator).toHaveBeenCalledTimes(1)
    expect(
      AnalyzeIdeaResultSchema.safeParse(
        result.ok ? result.result : { ...modelOutput, questions: [] },
      ).success,
    ).toBe(true)
    // CPU-bound structured-analysis boundary. The default 10 s is too tight
    // when the full suite runs many workers in parallel; assertions are
    // unchanged and the work itself is bounded by maxAttempts.
  }, 30_000)
})
