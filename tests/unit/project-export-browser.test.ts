// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { copyText } from '@/lib/clipboard'
import { downloadMarkdown } from '@/features/project-export/domain/file-generation'
import {
  readExportPreference,
  writeExportPreference,
} from '@/features/project-export/domain/export-preference'
import {
  clearMockCliConnection,
  initialConnectionForProject,
  writeMockCliConnection,
} from '@/features/project-handoff/domain/cli-connection'
import {
  clearReturningUserForTests,
  hasOpenedImplementationHandoff,
  markImplementationHandoffOpened,
} from '@/features/project-handoff/domain/returning-user'

describe('F17 clipboard and download helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
  })

  it('copies with the Clipboard API when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const result = await copyText('complete prompt')
    expect(writeText).toHaveBeenCalledWith('complete prompt')
    expect(result.copied).toBe(true)
    expect(result.method).toBe('clipboard-api')
  })

  it('falls back to a selectable textarea and reports actual failure', async () => {
    const execCommand = vi.fn().mockReturnValue(true)
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    })
    const copied = await copyText('fallback text')
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(copied).toMatchObject({ copied: true, method: 'fallback' })

    execCommand.mockReturnValue(false)
    await expect(copyText('will fail')).rejects.toThrow(/rejected/i)
  })

  it('downloads a Markdown Blob with the exact generated content', async () => {
    let captured: Blob | null = null
    const createObjectURL = vi.fn((blob: Blob) => {
      captured = blob
      return 'blob:f17-markdown'
    })
    const revokeObjectURL = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)

    downloadMarkdown('fintrack-plan.md', '# Fintrack\n\nExact content.\n')

    expect(click).toHaveBeenCalled()
    expect(createObjectURL).toHaveBeenCalled()
    expect(captured).not.toBeNull()
    expect(captured!.type).toBe('text/markdown;charset=utf-8')
    expect(await captured!.text()).toBe('# Fintrack\n\nExact content.\n')
  })

  it('persists export selection and format per project', () => {
    window.sessionStorage.clear()
    writeExportPreference('proj_a', { selected: ['prd', 'tasks'], requestedFormat: 'markdown' })
    expect(readExportPreference('proj_a')).toEqual({
      selected: ['prd', 'tasks'],
      requestedFormat: 'markdown',
    })
    expect(readExportPreference('proj_b')).toBeNull()
  })

  it('keeps simulated connection and returning-user state project-scoped', () => {
    clearReturningUserForTests()
    clearMockCliConnection('proj_state')
    expect(hasOpenedImplementationHandoff('proj_state')).toBe(false)
    expect(initialConnectionForProject('proj_state', 'failed').state).toBe('expired')
    expect(initialConnectionForProject('proj_state', 'disconnected').state).toBe('not-connected')

    markImplementationHandoffOpened('proj_state', '2026-11-29T10:00:00.000Z')
    expect(hasOpenedImplementationHandoff('proj_state')).toBe(true)
    expect(hasOpenedImplementationHandoff('proj_other')).toBe(false)
    expect(initialConnectionForProject('proj_state', 'failed').state).toBe('expired')

    writeMockCliConnection({
      projectId: 'proj_state',
      state: 'authorized',
      connectedProjectId: 'proj_state',
      simulated: true,
    })
    expect(initialConnectionForProject('proj_state', 'failed').state).toBe('authorized')
  })
})
