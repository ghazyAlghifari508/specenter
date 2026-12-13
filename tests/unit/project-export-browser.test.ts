// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { copyText } from '@/lib/clipboard'
import {
  downloadMarkdown,
  downloadPreparedProjectArchive,
} from '@/features/project-export/domain/file-generation'
import type { ExportSnapshot } from '@/features/project-export/domain/export-snapshot'
import {
  readExportPreference,
  writeExportPreference,
} from '@/features/project-export/domain/export-preference'
import {
  clearMockCliConnection,
  initialConnectionForProject,
  writeMockCliConnection,
} from '@/features/project-handoff/domain/cli-connection'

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

  it('initiates the existing ZIP download only after a prepared archive is available', () => {
    const captured: Blob[] = []
    const createObjectURL = vi.fn((blob: Blob) => {
      captured.push(blob)
      return 'blob:f17-zip'
    })
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const snapshot: ExportSnapshot = {
      projectId: 'proj_zip',
      projectName: 'Archive',
      selectedArtifacts: ['prd', 'ac'],
      requestedFormat: 'zip',
      format: 'zip',
      filename: 'archive-plan.zip',
      rootDirectory: 'archive/',
      files: [
        { artifactKind: 'prd', name: 'prd.md', path: 'archive/prd.md', content: '# PRD\n' },
        {
          artifactKind: 'ac',
          name: 'acceptance-criteria.md',
          path: 'archive/acceptance-criteria.md',
          content: '# AC\n',
        },
      ],
      fileCount: 2,
      artifactRevisions: { prd: 'prd-1', ac: 'ac-1', design: null, tasks: null },
    }

    downloadPreparedProjectArchive({
      snapshot,
      zipBytes: new Uint8Array([0x50, 0x4b]),
      markdown: null,
    })

    expect(click).toHaveBeenCalledTimes(1)
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(captured[0]?.type).toBe('application/zip')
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

  it('keeps simulated connection state project-scoped', () => {
    clearMockCliConnection('proj_state')
    expect(initialConnectionForProject('proj_state', 'failed').state).toBe('expired')
    expect(initialConnectionForProject('proj_state', 'disconnected').state).toBe('not-connected')

    writeMockCliConnection({
      projectId: 'proj_state',
      state: 'authorized',
      connectedProjectId: 'proj_state',
      simulated: true,
    })
    expect(initialConnectionForProject('proj_state', 'failed').state).toBe('authorized')
  })
})
