import '@tanstack/react-start/server-only'
import { loadContactDeliveryConfig } from '@/server/contact/delivery'
import { normalizeServerEnvSource, serverEnvSchema, type ServerEnv } from '@/server/env'

/**
 * Production configuration validation.
 *
 * Classifies configuration into:
 * - required core configuration (a missing value is an error),
 * - optional integration configuration (a missing value disables the
 *   capability honestly and is reported as a warning),
 * - commercial launch configuration (unapproved pricing keeps paid checkout
 *   unavailable but does not block an otherwise valid free deployment),
 * - development-only configuration (never accepted as production defaults).
 *
 * Diagnostics name variables only. Values, secrets and connection strings are
 * never included.
 */
export type ConfigDiagnosticLevel = 'error' | 'warning'

export interface ConfigDiagnostic {
  level: ConfigDiagnosticLevel
  variable: string
  message: string
}

export type MidtransMode = 'disabled' | 'sandbox' | 'production'

export interface RuntimeIntegrations {
  auth: boolean
  googleOAuth: boolean
  githubOAuth: boolean
  ai: boolean
  midtrans: MidtransMode
  contactDelivery: boolean
  sentry: boolean
}

export interface RuntimeConfigurationReport {
  environment: 'development' | 'test' | 'production'
  ready: boolean
  errors: ConfigDiagnostic[]
  warnings: ConfigDiagnostic[]
  integrations: RuntimeIntegrations
}

const MIDTRANS_PRICE_VARIABLES = [
  'MIDTRANS_PRICE_STARTER_MONTHLY_IDR',
  'MIDTRANS_PRICE_STARTER_YEARLY_IDR',
  'MIDTRANS_PRICE_PRO_MONTHLY_IDR',
  'MIDTRANS_PRICE_PRO_YEARLY_IDR',
  'MIDTRANS_PRICE_MAX_MONTHLY_IDR',
  'MIDTRANS_PRICE_MAX_YEARLY_IDR',
] as const

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}

function validatePublicUrl(
  variable: 'APP_URL' | 'BETTER_AUTH_URL',
  value: string | undefined,
  errors: ConfigDiagnostic[],
  warnings: ConfigDiagnostic[],
): void {
  if (!value) {
    errors.push({ level: 'error', variable, message: 'Required in production.' })
    return
  }

  let url: URL
  try {
    url = new URL(value)
  } catch {
    errors.push({ level: 'error', variable, message: 'Must be an absolute URL.' })
    return
  }

  if (url.protocol !== 'https:') {
    if (isLoopbackHost(url.hostname)) {
      warnings.push({
        level: 'warning',
        variable,
        message:
          'Loopback HTTP is accepted for local verification only, not for a public deployment.',
      })
    } else {
      errors.push({
        level: 'error',
        variable,
        message: 'Must use HTTPS in production.',
      })
    }
  }
}

export function evaluateRuntimeConfiguration(
  source: Record<string, string | undefined> = process.env,
): RuntimeConfigurationReport {
  const errors: ConfigDiagnostic[] = []
  const warnings: ConfigDiagnostic[] = []

  const parsed = serverEnvSchema.safeParse(normalizeServerEnvSource(source))
  const env: Partial<ServerEnv> = parsed.success ? parsed.data : {}

  if (!parsed.success) {
    const reported = new Set<string>()
    for (const issue of parsed.error.issues) {
      const variable = String(issue.path[0] ?? 'environment')
      if (reported.has(variable)) continue
      reported.add(variable)
      errors.push({
        level: 'error',
        variable,
        message: 'Invalid value or format. See docs/backend/deployment.md.',
      })
    }
  }

  const environment = env.NODE_ENV ?? 'development'
  const isProduction = environment === 'production'

  if (isProduction) {
    validatePublicUrl('APP_URL', env.APP_URL, errors, warnings)
    validatePublicUrl('BETTER_AUTH_URL', env.BETTER_AUTH_URL, errors, warnings)

    if (env.APP_URL && env.BETTER_AUTH_URL) {
      try {
        if (new URL(env.APP_URL).origin !== new URL(env.BETTER_AUTH_URL).origin) {
          warnings.push({
            level: 'warning',
            variable: 'BETTER_AUTH_URL',
            message:
              'Differs from APP_URL; both origins are trusted explicitly, never by wildcard.',
          })
        }
      } catch {
        // URL validity is reported by validatePublicUrl.
      }
    }

    if (!env.DATABASE_URL) {
      errors.push({ level: 'error', variable: 'DATABASE_URL', message: 'Required in production.' })
    }
    if (!env.BETTER_AUTH_SECRET) {
      errors.push({
        level: 'error',
        variable: 'BETTER_AUTH_SECRET',
        message: 'Required in production (at least 32 characters).',
      })
    }

    const oauthPairs = [
      ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
      ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
    ] as const
    for (const [idVariable, secretVariable] of oauthPairs) {
      const hasId = Boolean(env[idVariable])
      const hasSecret = Boolean(env[secretVariable])
      if (hasId !== hasSecret) {
        errors.push({
          level: 'error',
          variable: hasId ? secretVariable : idVariable,
          message: 'OAuth provider configuration is incomplete.',
        })
      } else if (!hasId) {
        warnings.push({
          level: 'warning',
          variable: idVariable,
          message: 'OAuth provider not configured; sign-in with this provider is unavailable.',
        })
      }
    }

    if (!env.NINE_ROUTER_BASE_URL || !env.NINE_ROUTER_API_KEY) {
      warnings.push({
        level: 'warning',
        variable: 'NINE_ROUTER_API_KEY',
        message: '9Router is not fully configured; AI generation is unavailable.',
      })
    }

    if (env.MIDTRANS_IS_PRODUCTION === 'true') {
      if (!env.MIDTRANS_SERVER_KEY) {
        errors.push({
          level: 'error',
          variable: 'MIDTRANS_SERVER_KEY',
          message: 'Required when MIDTRANS_IS_PRODUCTION=true.',
        })
      }
      if (!env.MIDTRANS_CLIENT_KEY) {
        errors.push({
          level: 'error',
          variable: 'MIDTRANS_CLIENT_KEY',
          message: 'Required when MIDTRANS_IS_PRODUCTION=true.',
        })
      }
    } else if (
      (env.MIDTRANS_SERVER_KEY || env.MIDTRANS_CLIENT_KEY) &&
      env.MIDTRANS_IS_PRODUCTION === undefined
    ) {
      warnings.push({
        level: 'warning',
        variable: 'MIDTRANS_IS_PRODUCTION',
        message: 'Unset; the sandbox environment is used. Set it explicitly before deployment.',
      })
    }

    const anyPriceConfigured = MIDTRANS_PRICE_VARIABLES.some((variable) =>
      Boolean(source[variable]?.trim()),
    )
    if (!anyPriceConfigured) {
      warnings.push({
        level: 'warning',
        variable: 'MIDTRANS_PRICE_*',
        message:
          'No approved IDR price is configured; paid checkout stays unavailable until commercial pricing is approved.',
      })
    } else if (!env.MIDTRANS_SERVER_KEY || !env.MIDTRANS_CLIENT_KEY) {
      warnings.push({
        level: 'warning',
        variable: 'MIDTRANS_SERVER_KEY',
        message: 'Prices are configured but Midtrans keys are incomplete; checkout is unavailable.',
      })
    }

    if (!loadContactDeliveryConfig(source)) {
      warnings.push({
        level: 'warning',
        variable: 'CONTACT_DELIVERY_WEBHOOK_URL',
        message:
          'Contact delivery is unavailable until a server-owned HTTPS webhook is configured.',
      })
    }

    if (!env.SENTRY_DSN) {
      warnings.push({
        level: 'warning',
        variable: 'SENTRY_DSN',
        message: 'Server error monitoring is disabled.',
      })
    }
  }

  const midtransMode: MidtransMode =
    env.MIDTRANS_SERVER_KEY && env.MIDTRANS_CLIENT_KEY
      ? env.MIDTRANS_IS_PRODUCTION === 'true'
        ? 'production'
        : 'sandbox'
      : 'disabled'

  return {
    environment,
    ready: errors.length === 0,
    errors,
    warnings,
    integrations: {
      auth: Boolean(env.BETTER_AUTH_SECRET && env.BETTER_AUTH_URL),
      googleOAuth: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      githubOAuth: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
      ai: Boolean(env.NINE_ROUTER_BASE_URL && env.NINE_ROUTER_API_KEY),
      midtrans: midtransMode,
      contactDelivery: loadContactDeliveryConfig(source) !== null,
      sentry: Boolean(env.SENTRY_DSN),
    },
  }
}
