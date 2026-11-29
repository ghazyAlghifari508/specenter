import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    port: 3000,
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
