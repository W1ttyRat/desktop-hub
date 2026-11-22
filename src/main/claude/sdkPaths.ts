import { createRequire } from 'node:module'
import { join } from 'node:path'
import { app } from 'electron'

/**
 * The Agent SDK (0.3.x) spawns a native `claude.exe` shipped in the optional dependency
 * `@anthropic-ai/claude-agent-sdk-win32-<arch>`. It does not need Node, so no ELECTRON_RUN_AS_NODE.
 * In a packaged build the SDK's own lookup would return a path inside app.asar, which can't be
 * spawned, so we always pass `pathToClaudeCodeExecutable` explicitly. electron-builder unpacks
 * the platform package via `asarUnpack` (electron-builder.yml).
 */
export function claudeExecutablePath(): string {
  const pkg = `@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}`
  const exe = process.platform === 'win32' ? 'claude.exe' : 'claude'
  if (app.isPackaged) {
    return join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', pkg, exe)
  }
  return createRequire(import.meta.url).resolve(`${pkg}/${exe}`)
}
