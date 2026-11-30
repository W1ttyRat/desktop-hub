import type { AuthMode } from '@shared/ipc'
import { OWN_SESSION_ENV } from '../outside/hooks'

type Env = Record<string, string | undefined>

/**
 * Build the environment for the Claude Code child process.
 * The SDK's `env` option REPLACES the child's environment (verified in sdk.mjs 0.3.330),
 * so we always start from the parent env to keep PATH, USERPROFILE, etc.
 *
 * - 'api-key'     → parent env + ANTHROPIC_API_KEY = stored key
 *                   (+ CLAUDE_CONFIG_DIR = a hub-owned dir when `isolatedConfigDir` is given, i.e. in the public build)
 * - 'local-login' → parent env minus ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN, so a stray key in the
 *                   Windows environment can't silently override the machine's Claude Code login.
 */
export function buildChildEnv(
  mode: AuthMode,
  apiKey: string | null,
  base: Env = process.env,
  isolatedConfigDir?: string
): Env {
  const env: Env = { ...base, CLAUDE_AGENT_SDK_CLIENT_APP: 'desktop-hub/0.1.0' }
  env[OWN_SESSION_ENV] = '1' // the outside-session hook skips the hub's own sessions
  delete env.ELECTRON_RUN_AS_NODE // never leak this into a non-Node child
  if (mode === 'api-key') {
    if (!apiKey) throw new Error('API key mode selected but no key is stored')
    env.ANTHROPIC_API_KEY = apiKey
    delete env.ANTHROPIC_AUTH_TOKEN
    // Public build: never fall back to the machine's stored claude.ai login (see DECISIONS).
    if (isolatedConfigDir) env.CLAUDE_CONFIG_DIR = isolatedConfigDir
  } else {
    delete env.ANTHROPIC_API_KEY
    delete env.ANTHROPIC_AUTH_TOKEN
  }
  return env
}
