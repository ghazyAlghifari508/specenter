import { describe, expect, it, vi } from 'vitest'

const { runInteractiveOperation } = vi.hoisted(() => ({
  runInteractiveOperation: vi.fn(),
}))

vi.mock('@/server/ai/operation-runner', () => ({ runInteractiveOperation }))

vi.mock('@/server/ai/transport-helpers', () => ({
  authenticateAiInput: vi.fn(async (input: unknown) => ({
    ok: true as const,
    accountId: '20000000-0000-4000-8000-000000000102',
    data: input,
  })),
}))

import { analyzeIdeaOperation } from '@/server/ai/discovery-operations'

describe('authenticated Discovery cancellation transport', () => {
  it('forwards the request abort signal to the interactive operation', async () => {
    const controller = new AbortController()
    const request = new Request('http://localhost:3000/_serverFn/ai', {
      signal: controller.signal,
    })
    runInteractiveOperation.mockResolvedValue({
      ok: true,
      operationId: '10000000-0000-4000-8000-000000000101',
      result: {
        categoryKey: 'generic',
        inferredName: 'Workflow planner',
        analysisSummary: 'A focused workflow for planning records.',
        questions: [],
      },
    })

    const result = await analyzeIdeaOperation(
      { ideaText: 'A workflow planner for small teams' },
      request,
      { structuredGenerator: vi.fn() },
    )

    expect(result.ok).toBe(true)
    expect(runInteractiveOperation).toHaveBeenCalledWith(
      expect.objectContaining({ signal: request.signal }),
    )
  })
})
