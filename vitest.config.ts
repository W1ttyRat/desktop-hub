import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: { alias: { '@shared': resolve(root, 'src/shared') } },
  define: { __ALLOW_LOCAL_LOGIN__: 'true' },
  test: { include: ['src/**/*.test.ts'], environment: 'node' }
})
