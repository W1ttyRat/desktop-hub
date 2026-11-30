// Build + package. Usage: node scripts/build.mjs <personal|public> [--dir]
//   personal → ALLOW_LOCAL_LOGIN on;  public → off (local-login code not bundled).
//   --dir    → unpacked app only (release/win-unpacked), skips the NSIS installer.
// Download caches stay inside the project (.cache/), per the project-scoped tooling rule.
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const mode = process.argv[2]
if (mode !== 'personal' && mode !== 'public') {
  console.error('usage: node scripts/build.mjs <personal|public> [--dir]')
  process.exit(2)
}
const dir = process.argv.includes('--dir')
if (!existsSync(resolve('resources/live2d/core/live2dcubismcore.min.js'))) {
  console.warn('warning: no Live2D Cubism Core, this build has no Live2D style (see resources/live2d/README.md)')
}
const cache = resolve('.cache')
// electron-builder's cached tools are CommonJS `.js` files; without this the repo's "type": "module" applies to them.
mkdirSync(cache, { recursive: true })
writeFileSync(resolve(cache, 'package.json'), '{ "type": "commonjs" }')
const env = {
  ...process.env,
  ELECTRON_CACHE: resolve(cache, 'electron'),
  ELECTRON_BUILDER_CACHE: resolve(cache, 'electron-builder')
}
const run = (cmd) => execSync(cmd, { stdio: 'inherit', env })

run(`npx electron-vite build --mode ${mode}`)
run(`npx electron-builder --win ${dir ? '--dir' : ''} --publish never`)
