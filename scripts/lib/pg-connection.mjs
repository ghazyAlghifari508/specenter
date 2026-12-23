/**
 * Shared PostgreSQL connection helpers for operational scripts.
 *
 * Parses connection strings without ever printing credentials.
 */

/**
 * @param {string} rawUrl
 * @returns {{host: string, port: string, user: string, password: string, database: string}}
 */
export function parseDatabaseUrl(rawUrl) {
  let url
  try {
    url = new URL(rawUrl)
  } catch {
    throw new Error('Database URL is not a valid URL')
  }

  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error('Database URL must use postgres:// or postgresql://')
  }

  const database = decodeURIComponent(url.pathname.replace(/^\//, ''))
  if (!database) {
    throw new Error('Database URL does not name a database')
  }

  // URL.hostname keeps IPv6 brackets; pg expects the bare address.
  const host = url.hostname.replace(/^\[(.*)\]$/, '$1')

  return {
    host,
    port: url.port || '5432',
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database,
  }
}

/**
 * Safe description for logs: host, port and database name only.
 * @param {string} rawUrl
 */
export function describeDatabase(rawUrl) {
  const connection = parseDatabaseUrl(rawUrl)
  return `${connection.host}:${connection.port}/${connection.database}`
}

/**
 * Removes known secrets from captured tool output before printing it.
 * @param {string} text
 * @param {Array<string | undefined>} secrets
 */
export function redactSecrets(text, secrets) {
  let result = text
  for (const secret of secrets) {
    if (secret && secret.length >= 3) {
      result = result.split(secret).join('***')
    }
  }
  return result
}

/**
 * Resolves a PostgreSQL client binary, honouring an explicit PG_BIN directory.
 * @param {string} name
 */
export function resolvePgBinary(name) {
  const suffix = process.platform === 'win32' ? '.exe' : ''
  const pgBin = process.env.PG_BIN
  if (pgBin) {
    return `${pgBin.replace(/[\\/]$/, '')}/${name}${suffix}`
  }
  return name
}
