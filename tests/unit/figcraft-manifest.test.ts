import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

interface ManifestFrame {
  archive: string
  pageId: string
  frameId: string
  classification: string
  task: string
  notes?: string
}

interface Manifest {
  archives: Record<string, { pages: number; topLevelFrames: number; nodes: number }>
  pages: Array<{ archive: string; pageId: string }>
  frames: ManifestFrame[]
}

const ROOT = process.cwd()

describe('figcraft manifest & sanitized assets', () => {
  it('accounts for all 3 archives, 31 pages, and 694 top-level frames', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'docs/frontend/figcraft-manifest.json'), 'utf8'),
    ) as Manifest

    expect(manifest.archives.public?.pages).toBe(12)
    expect(manifest.archives.public?.topLevelFrames).toBe(195)
    expect(manifest.archives.user?.pages).toBe(11)
    expect(manifest.archives.user?.topLevelFrames).toBe(409)
    expect(manifest.archives.admin?.pages).toBe(8)
    expect(manifest.archives.admin?.topLevelFrames).toBe(90)

    expect(manifest.pages).toHaveLength(31)
    expect(manifest.frames).toHaveLength(694)
    expect(manifest.frames.every((f) => f.task !== 'UNMAPPED')).toBe(true)

    const lightPricing = manifest.frames.find((f) => f.archive === 'public' && f.frameId === '7778')
    const darkPricing = manifest.frames.find((f) => f.archive === 'public' && f.frameId === '31381')
    expect(lightPricing?.task).toBe('F05')
    expect(lightPricing?.notes).toContain('More usage. Same plan.')
    expect(darkPricing?.task).toBe('F05')
    expect(darkPricing?.notes).toContain('More usage. Same plan.')
  })

  it('stores sanitized SVG assets without script or event-handler markup', () => {
    const assetsDir = path.join(ROOT, 'src/assets')
    const svgFiles: string[] = []

    function collect(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) collect(full)
        else if (entry.name.endsWith('.svg')) svgFiles.push(full)
      }
    }
    collect(assetsDir)

    expect(svgFiles.length).toBeGreaterThanOrEqual(30)
    for (const file of svgFiles) {
      const content = fs.readFileSync(file, 'utf8')
      expect(content).toContain('<svg')
      expect(content.toLowerCase()).not.toContain('<script')
      expect(content).not.toMatch(/\son[a-z]+\s*=/i)
    }
  })
})
