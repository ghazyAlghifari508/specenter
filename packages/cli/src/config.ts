import { mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { AGENT_API_VERSION } from './contracts.js'
import { isRecord } from './guards.js'

/**
 * Configuration and credential storage.
 *
 * Secrets NEVER live in the repository. The API token and the authorized
 * account identity are stored under the user's config directory with
 * owner-only permissions where the platform supports it; the repository-local
 * binding file holds only non-secret values (project id, API URL, API version).
 *
 * Validation is hand-written so the published CLI has no runtime dependencies.
 */

export const PROJECT_CONFIG_FILE = 'specenter.json'

/** Repository-local, non-secret binding. */
export interface ProjectConfig {
  projectId: string
  apiUrl: string
  apiVersion: string
}

/** Owner-only credential record (never committed). */
export interface Credentials {
  apiUrl: string
  token: string
  tokenExpiresAt: string | null
  scopes: string[]
  accountId: string
  email: string
  displayName: string
}

export interface CredentialStore {
  load(): Promise<Credentials | null>
  save(credentials: Credentials): Promise<void>
  clear(): Promise<void>
  readonly path: string
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

function asHttpUrl(value: unknown): string | null {
  const text = asNonEmptyString(value)
  if (!text) return null
  try {
    const url = new URL(text)
    return url.protocol === 'http:' || url.protocol === 'https:' ? text : null
  } catch {
    return null
  }
}

export function parseProjectConfig(value: unknown): ProjectConfig | null {
  if (!isRecord(value)) return null
  const projectId = asNonEmptyString(value.projectId)
  const apiUrl = asHttpUrl(value.apiUrl)
  const apiVersion = asNonEmptyString(value.apiVersion)
  if (!projectId || !apiUrl || !apiVersion) return null
  return { projectId, apiUrl, apiVersion }
}

export function parseCredentials(value: unknown): Credentials | null {
  if (!isRecord(value)) return null
  const apiUrl = asHttpUrl(value.apiUrl)
  const token = asNonEmptyString(value.token)
  const accountId = asNonEmptyString(value.accountId)
  const email = asNonEmptyString(value.email)
  const displayName = asNonEmptyString(value.displayName)
  if (!apiUrl || !token || token.length < 16 || !accountId || !email || !displayName) {
    return null
  }
  const tokenExpiresAt =
    value.tokenExpiresAt === null || value.tokenExpiresAt === undefined
      ? null
      : asNonEmptyString(value.tokenExpiresAt)
  const scopes = Array.isArray(value.scopes)
    ? value.scopes.filter((item): item is string => typeof item === 'string')
    : []
  return { apiUrl, token, tokenExpiresAt, scopes, accountId, email, displayName }
}

/** Directory that holds the credential file for the current user. */
export function defaultConfigDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.SPECENTER_CONFIG_DIR) return resolve(env.SPECENTER_CONFIG_DIR)
  if (process.platform === 'win32') {
    return join(env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'specenter')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'specenter')
  }
  return join(env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'specenter')
}

export function createCredentialStore(
  options: {
    dir?: string
    env?: NodeJS.ProcessEnv
    /** Injectable for tests. */
    readFile?: typeof readFile
    writeFile?: typeof writeFile
    mkdir?: typeof mkdir
    rm?: typeof rm
  } = {},
): CredentialStore {
  const env = options.env ?? process.env
  const dir = options.dir ?? defaultConfigDir(env)
  const path = join(dir, 'credentials.json')
  const read = options.readFile ?? readFile
  const write = options.writeFile ?? writeFile
  const makeDir = options.mkdir ?? mkdir
  const remove = options.rm ?? rm

  return {
    path,
    async load() {
      let raw: string
      try {
        raw = await read(path, 'utf8')
      } catch {
        return null
      }
      try {
        const parsed: unknown = JSON.parse(raw)
        return parseCredentials(parsed)
      } catch {
        return null
      }
    },
    async save(credentials) {
      const normalized = parseCredentials(credentials)
      if (!normalized) throw new Error('Refusing to store invalid CLI credentials.')
      await makeDir(dir, { recursive: true })
      await write(path, `${JSON.stringify(normalized, null, 2)}\n`, {
        encoding: 'utf8',
        // Owner-only on POSIX; Windows ignores mode and relies on the user's
        // profile ACL, which is already account-scoped.
        mode: 0o600,
      })
    },
    async clear() {
      try {
        await remove(path, { force: true })
      } catch {
        // Nothing to clear.
      }
    },
  }
}

/** Reads the repository-local binding, or null when the repo is not bound. */
export async function readProjectConfig(
  cwd: string = process.cwd(),
): Promise<ProjectConfig | null> {
  let raw: string
  try {
    raw = await readFile(join(cwd, PROJECT_CONFIG_FILE), 'utf8')
  } catch {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    return parseProjectConfig(parsed)
  } catch {
    return null
  }
}

/** Writes the repository-local binding (non-secret only). */
export async function writeProjectConfig(cwd: string, config: ProjectConfig): Promise<void> {
  const normalized = parseProjectConfig(config)
  if (!normalized) throw new Error('Refusing to write an invalid project binding.')
  await mkdir(dirname(join(cwd, PROJECT_CONFIG_FILE)), { recursive: true })
  await writeFile(
    join(cwd, PROJECT_CONFIG_FILE),
    `${JSON.stringify(normalized, null, 2)}\n`,
    'utf8',
  )
}

export function defaultApiUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.SPECENTER_API_URL ?? 'http://localhost:3000').replace(/\/+$/, '')
}

export { AGENT_API_VERSION }
