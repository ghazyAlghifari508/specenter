import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadProjectEnv, readEnvFile } from '../../scripts/lib/load-env.mjs'

describe('database CLI environment precedence', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'specenter-env-'))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('.env.local overrides .env', () => {
    writeFileSync(join(dir, '.env'), 'DATABASE_URL=postgres://env\nSHARED=from-env\n')
    writeFileSync(join(dir, '.env.local'), 'DATABASE_URL=postgres://local\n')

    const target: Record<string, string> = {}
    loadProjectEnv(dir, target)

    expect(target.DATABASE_URL).toBe('postgres://local')
    expect(target.SHARED).toBe('from-env')
  })

  it('explicit process environment variables override both files', () => {
    writeFileSync(join(dir, '.env'), 'DATABASE_URL=postgres://env\n')
    writeFileSync(join(dir, '.env.local'), 'DATABASE_URL=postgres://local\n')

    const target: Record<string, string> = { DATABASE_URL: 'postgres://explicit' }
    loadProjectEnv(dir, target)

    expect(target.DATABASE_URL).toBe('postgres://explicit')
  })

  it('preserves explicitly supplied empty values instead of treating them as missing', () => {
    writeFileSync(join(dir, '.env'), 'DATABASE_URL=postgres://env\n')
    writeFileSync(join(dir, '.env.local'), 'DATABASE_URL=postgres://local\n')

    const target: Record<string, string> = { DATABASE_URL: '' }
    loadProjectEnv(dir, target)

    expect(target.DATABASE_URL).toBe('')
  })

  it('parses quoted values and comments using the Node env parser', () => {
    writeFileSync(join(dir, '.env.local'), '# comment line\nQUOTED="hello world"\nSINGLE=\'a b\'\n')

    const parsed = readEnvFile(join(dir, '.env.local'))

    expect(parsed.QUOTED).toBe('hello world')
    expect(parsed.SINGLE).toBe('a b')
  })

  it('works when neither env file exists', () => {
    const target: Record<string, string> = { EXISTING: '1' }
    loadProjectEnv(dir, target)

    expect(target.EXISTING).toBe('1')
  })
})
