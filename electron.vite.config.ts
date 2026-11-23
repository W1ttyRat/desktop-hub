import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const root = dirname(fileURLToPath(import.meta.url))

// ALLOW_LOCAL_LOGIN is a compile-time flag (see docs/DECISIONS.md).
// On for `electron-vite dev` and `--mode personal`; off for everything else (e.g. `--mode public`).
export default defineConfig(({ command, mode }) => {
  const allowLocalLogin = command === 'serve' || mode === 'personal'
  const define = { __ALLOW_LOCAL_LOGIN__: JSON.stringify(allowLocalLogin) }
  const alias = { '@shared': resolve(root, 'src/shared') }

  return {
    main: {
      define,
      resolve: { alias },
      build: { externalizeDeps: true }
    },
    preload: {
      define,
      resolve: { alias },
      build: {
        // sandbox: true requires a CommonJS preload.
        rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } }
      }
    },
    renderer: {
      define,
      resolve: { alias: { ...alias, '@renderer': resolve(root, 'src/renderer/src') } },
      plugins: [react()],
      build: {
        rollupOptions: { input: { index: resolve(root, 'src/renderer/index.html'), pet: resolve(root, 'src/renderer/pet.html'), quick: resolve(root, 'src/renderer/quick.html') } }
      }
    }
  }
})
