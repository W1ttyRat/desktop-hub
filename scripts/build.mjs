// Build + package. Usage: node scripts/build.mjs [--dir]
//   --dir    → unpacked app only (release/win-unpacked), skips the NSIS installer.
// Download caches stay inside the project (.cache/), per the project-scoped tooling rule.
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const dir = process.argv.includes('--dir')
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

run(`npx electron-vite build`)
run(`npx electron-builder --win ${dir ? '--dir' : ''} --publish never`)
