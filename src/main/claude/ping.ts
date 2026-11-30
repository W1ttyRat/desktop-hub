import { query, type Options, type SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import { claudeExecutablePath } from './sdkPaths'

export interface OneShotResult {
  ok: boolean
  text: string
  apiKeySource?: string
  error?: string
  messages: SDKMessage[]
}

/**
 * Run a single prompt to completion. Used by the auth "test connection" button and the packaging spike.
 * Real sessions (phase 3) use streaming input instead.
 */
export async function oneShot(
  prompt: string,
  env: Record<string, string | undefined>,
  extra: Partial<Options> = {},
  timeoutMs = 90_000
): Promise<OneShotResult> {
  const abortController = new AbortController()
  const timer = setTimeout(() => abortController.abort(), timeoutMs)
  const messages: SDKMessage[] = []
  let text = ''
  let apiKeySource: string | undefined
  try {
    const q = query({
      prompt,
      options: {
        pathToClaudeCodeExecutable: claudeExecutablePath(),
        env,
        abortController,
        settingSources: [],
        tools: [],
        maxTurns: 1,
        persistSession: false, // no session log: it would look like a session outside the hub
        ...extra
      }
    })
    for await (const m of q) {
      messages.push(m)
      if (m.type === 'system' && m.subtype === 'init') apiKeySource = m.apiKeySource
      if (m.type === 'result') {
        if (m.subtype === 'success') {
          text = m.result
          return { ok: !m.is_error, text, apiKeySource, messages }
        }
        return { ok: false, text, apiKeySource, error: m.subtype, messages }
      }
    }
    return { ok: false, text, apiKeySource, error: 'no result message', messages }
  } catch (e) {
    return { ok: false, text, apiKeySource, error: e instanceof Error ? e.message : String(e), messages }
  } finally {
    clearTimeout(timer)
  }
}
