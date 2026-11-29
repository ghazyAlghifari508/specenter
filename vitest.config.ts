import { resolve } from 'node:path'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [viteReact()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, './src'),
      '@tanstack/react-start/server-only': resolve(
        import.meta.dirname,
        './tests/setup/server-only-mock.ts',
      ),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    exclude: ['tests/e2e/**', 'node_modules/**', '.output/**'],
  },
})
