import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'
import { loadEnv } from 'vite'

// Ensure Sentry env vars from .env* files reach process.env so Nitro's
// auto-init picks them up during dev. In production, set these at the
// deployment level.
const env = loadEnv('development', process.cwd(), '')
if (env.SENTRY_DSN) {
  process.env.SENTRY_DSN = env.SENTRY_DSN
}
// Tag dev events separately; sample every trace so we see one when testing.
if (!process.env.SENTRY_ENVIRONMENT) {
  process.env.SENTRY_ENVIRONMENT = 'development'
}
if (!process.env.SENTRY_TRACES_SAMPLE_RATE) {
  process.env.SENTRY_TRACES_SAMPLE_RATE = '1.0'
}

export default defineConfig({
  server: {
    port: 3002,
    strictPort: true,
  },
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    tanstackStart({
      importProtection: {
        behavior: 'error',
        client: {
          specifiers: [
            'pg',
            'drizzle-orm',
            'drizzle-kit',
            'pg-boss',
            'better-auth',
            'pino',
            'midtrans-client',
            'ai',
            '@ai-sdk/openai-compatible',
          ],
          files: ['**/server/**', '**/db/**', '**/worker/**'],
        },
      },
    }),
    nitro(),
    viteReact(),
    tailwindcss(),
  ],
})
