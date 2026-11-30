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
    // The Tiptap PRD/AC suites exceed the default 5s per-test budget when all
    // 37 test files spawn simultaneously on a workstation. Eight workers keeps
    // the suite deterministic without changing assertions or timeouts.
    maxWorkers: 8,
    exclude: ['tests/e2e/**', 'node_modules/**', '.output/**'],
  },
})
