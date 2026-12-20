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
    setupFiles: ['./tests/setup/load-env.ts'],
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    // The Tiptap PRD/AC and router-mounted dashboard/admin suites exceed the
    // default 5s per-test budget when many files run simultaneously. Six workers
    // and a 10s per-test ceiling keep the suite deterministic without changing
    // assertions.
    maxWorkers: 6,
    testTimeout: 10_000,
    exclude: ['tests/e2e/**', 'node_modules/**', '.output/**'],
  },
})
