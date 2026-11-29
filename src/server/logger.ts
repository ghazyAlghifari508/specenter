import '@tanstack/react-start/server-only'
import pino, { type Logger, type LoggerOptions } from 'pino'

/**
 * Creates a dormant server-side Pino logger instance without opening external transports.
 */
export function createServerLogger(options: LoggerOptions = {}): Logger {
  return pino({
    level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
    ...options,
  })
}
