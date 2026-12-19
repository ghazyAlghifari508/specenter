import { describe, it, expect, beforeEach, afterEach } from 'vitest'

// The db modules are guarded by `@tanstack/react-start/server-only`.
// We test the config module logic directly by manipulating process.env.
// Pool and Drizzle integration tests require a live PostgreSQL database
// and are covered by `scripts/verify-db.mjs`.

describe('Database Configuration', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    // Reset DATABASE_URL for each test
    delete process.env.DATABASE_URL
  })

  afterEach(() => {
    // Restore original environment
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) {
        delete process.env[key]
      }
    }
    for (const [key, value] of Object.entries(originalEnv)) {
      process.env[key] = value
    }
  })

  describe('validateDatabaseConfig', () => {
    it('returns null when DATABASE_URL is set', async () => {
      process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db'
      const { validateDatabaseConfig } = await import('@/db/config')
      expect(validateDatabaseConfig()).toBeNull()
    })

    it('returns error message when DATABASE_URL is missing', async () => {
      const { validateDatabaseConfig } = await import('@/db/config')
      const result = validateDatabaseConfig()
      expect(result).not.toBeNull()
      expect(result).toContain('DATABASE_URL')
    })

    it('returns error message when DATABASE_URL is empty string', async () => {
      process.env.DATABASE_URL = ''
      const { validateDatabaseConfig } = await import('@/db/config')
      const result = validateDatabaseConfig()
      expect(result).not.toBeNull()
      expect(result).toContain('DATABASE_URL')
    })

    it('returns error message when DATABASE_URL is whitespace only', async () => {
      process.env.DATABASE_URL = '   '
      const { validateDatabaseConfig } = await import('@/db/config')
      const result = validateDatabaseConfig()
      expect(result).not.toBeNull()
      expect(result).toContain('DATABASE_URL')
    })
  })

  describe('loadDatabaseConfig', () => {
    it('returns config object with url when DATABASE_URL is set', async () => {
      process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db'
      const { loadDatabaseConfig } = await import('@/db/config')
      const config = loadDatabaseConfig()
      expect(config).toHaveProperty('url')
      expect(config.url).toBe('postgresql://user:pass@localhost:5432/db')
    })

    it('throws when DATABASE_URL is missing', async () => {
      const { loadDatabaseConfig } = await import('@/db/config')
      expect(() => loadDatabaseConfig()).toThrow('DATABASE_URL')
    })
  })
})
