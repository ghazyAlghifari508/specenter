// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WorkspaceSuggestion } from '@/schemas/ai'
import type { ProjectRecord } from '@/schemas/project'
import type { SelectedProjectAssistantContext } from '@/schemas/project-assistant'
import { useWorkspaceSuggestions } from '@/features/project-assistant/use-workspace-suggestions'
import {
  WorkspaceSuggestionError,
  type WorkspaceSuggestionService,
} from '@/services/workspace-suggestions'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const NOW = '2026-12-17T10:00:00.000Z'

function named(label: string): WorkspaceSuggestion[] {
  return [{ label, prompt: `${label} so shoppers find the right piece sooner.`, icon: 'search' }]
}

function project(versionId: string | null): ProjectRecord {
  const base = createSourceProjectFixtures('owner_suggest')[0]!
  return {
    ...base,
    id: 'proj_suggest',
    designGenerationResult: versionId
      ? {
          id: 'design_1',
          projectId: 'proj_suggest',
          versionId,
          sourceReferences: {
            specificationVersionId: 'r1',
            acceptanceCriteriaVersionId: 'r1',
            designDirectionId: 'd1',
          },
          designDirection: {
            id: 'd1',
            source: 'deterministic-default',
            designSystemPreset: 'web-app-default',
            websiteTemplate: null,
            typography: { primary: 'Inter', fallback: 'sans-serif' },
            colorPalette: {
              primary: '#2563eb',
              background: '#ffffff',
              surface: '#f8fafc',
              onSurface: '#0f172a',
            },
            tokens: {},
            guidelines: [],
          },
          screens: [],
          createdAt: NOW,
          updatedAt: NOW,
        }
      : undefined,
  }
}

function selected(screenId: string): SelectedProjectAssistantContext {
  return {
    target: 'design',
    context: {
      projectId: 'proj_suggest',
      artifactId: 'design_1',
      versionId: 'v1',
      sourceRevision: 'r1',
      screenId,
      screenName: 'Catalog',
      scope: 'frame',
    },
  }
}

interface ProbeProps {
  project: ProjectRecord
  service: WorkspaceSuggestionService
  selectedContext?: SelectedProjectAssistantContext | null
  paused?: boolean
}

function Probe({ project: record, service, selectedContext = null, paused = false }: ProbeProps) {
  const shortcuts = useWorkspaceSuggestions({
    project: record,
    target: 'design',
    selectedContext,
    service,
    paused,
  })
  return <p>{shortcuts.map(({ label }) => label).join(', ')}</p>
}

describe('workspace suggestions in the assistant', () => {
  let container: HTMLDivElement
  let root: Root
  let client: QueryClient
  const suggest = vi.fn<WorkspaceSuggestionService['suggest']>()
  const service = { suggest }

  beforeEach(() => {
    vi.useFakeTimers()
    suggest.mockReset()
    container = document.createElement('div')
    root = createRoot(container)
    client = new QueryClient()
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    client.clear()
    vi.useRealTimers()
  })

  async function render(props: Omit<ProbeProps, 'service'> | null) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          {props ? <Probe service={service} {...props} /> : null}
        </QueryClientProvider>,
      )
    })
    await wait(0)
  }
  /** Advances time, then lets the requests that a rendered change started finish. */
  async function wait(ms: number) {
    for (const step of [ms, 1]) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(step)
      })
    }
  }

  it('does not ask again for unchanged content and refreshes once an edit settled', async () => {
    suggest.mockResolvedValueOnce(named('Filter by dimensions'))
    await render({ project: project('v1') })
    expect(container.textContent).toBe('Filter by dimensions')
    await render(null)
    await render({ project: { ...project('v1'), updatedAt: '2027-01-01T00:00:00.000Z' } })
    expect(container.textContent).toBe('Filter by dimensions')
    expect(suggest).toHaveBeenCalledTimes(1)

    suggest.mockResolvedValueOnce(named('Add product comparison'))
    await render({ project: project('v2') })
    await wait(4_000)
    await render({ project: project('v3') })
    await wait(8_000)
    expect(suggest).toHaveBeenCalledTimes(1)
    expect(container.textContent).toBe('Filter by dimensions')
    await wait(3_000)
    expect(suggest).toHaveBeenCalledTimes(2)
    expect(container.textContent).toBe('Add product comparison')
  })

  it('asks about a selection only when it stays, and returns to the artifact afterwards', async () => {
    suggest.mockImplementation(async ({ selection }) =>
      named(selection?.kind === 'screen' ? `Refine ${selection.screenId}` : 'Filter by dimensions'),
    )
    await render({ project: project('v1') })
    await render({ project: project('v1'), selectedContext: selected('home') })
    await wait(300)
    await render({ project: project('v1'), selectedContext: selected('catalog') })
    expect(container.textContent).toBe('Filter by dimensions')
    await wait(1_500)
    expect(container.textContent).toBe('Refine catalog')
    expect(suggest.mock.calls.map(([input]) => input.selection)).toEqual([
      undefined,
      { kind: 'screen', screenId: 'catalog' },
    ])
    await render({ project: project('v1') })
    expect(container.textContent).toBe('Filter by dimensions')
    expect(suggest).toHaveBeenCalledTimes(2)
  })

  it('waits for an artifact and for the work the user asked for', async () => {
    suggest.mockResolvedValue(named('Filter by dimensions'))
    await render({ project: project(null) })
    await render({ project: project('v1'), paused: true })
    await wait(60_000)
    expect(suggest).not.toHaveBeenCalled()
    await render({ project: project('v1') })
    expect(container.textContent).toBe('Filter by dimensions')
  })

  it('shows nothing when suggestions are unavailable and does not keep asking', async () => {
    suggest.mockRejectedValue(new WorkspaceSuggestionError('provider', 'Unavailable.'))
    await render({ project: project('v1') })
    await wait(120_000)
    await render(null)
    await render({ project: project('v1') })
    await wait(120_000)
    expect(container.textContent).toBe('')
    expect(suggest).toHaveBeenCalledTimes(1)
  })

  it('picks up suggestions another tab is already producing', async () => {
    suggest
      .mockRejectedValueOnce(new WorkspaceSuggestionError('in-progress', 'Running.'))
      .mockResolvedValueOnce(named('Filter by dimensions'))
    await render({ project: project('v1') })
    expect(container.textContent).toBe('')
    await wait(5_000)
    expect(container.textContent).toBe('Filter by dimensions')
  })
})
