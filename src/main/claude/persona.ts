import type { AuthMode } from '@shared/ipc'
import { BOND_NAMES } from '@shared/mascot/bond'
import { sanitizeLine, type PersonaEvent } from '@shared/mascot/persona'

export const PERSONA_MODEL = 'claude-haiku-5-5'
export const PERSONA_TIMEOUT_MS = 8000

const SITUATION: Record<PersonaEvent, string> = {
  done: 'a coding task you were helping with just finished successfully',
  error: 'a coding task just failed with an error',
  permission: 'Claude is waiting for the user to approve a tool permission',
  poke: 'the user just poked you on the screen',
  petted: 'the user is petting you',
  offline: 'the internet connection just dropped',
  online: 'the internet connection just came back',
  notification: 'a desktop notification just arrived',
  morning: 'it is early morning and the user just started their day',
  multitask: 'several background tasks (coding sessions or scripts) are now running at the same time',
  hover: 'the user moved their mouse cursor close to you on the desktop',
  wake: 'the user came back after a long time away and you just woke up',
  praise: 'the user just complimented you or gave you a treat, and you are pleased',
  break: 'the user has been working for a long time without a pause; gently suggest a short break, a stretch or a glass of water',
  breakover: 'the break countdown the user started has just ended; welcome them back to work',
  todo: 'the user just added a todo item to their list',
  dirty: 'the project the user is looking at has many uncommitted git changes',
  remark: 'you are wandering around the app window and feel like making a tiny idle remark',
  stat: 'today is a record or unusually busy day in the usage statistics; comment on the busy day',
  goodmove: 'you are playing a board game against the user and they just made a strong move',
  gamewon: 'the user just beat you at a board game',
  gamelost: 'you just beat the user at a board game',
  gamedraw: 'your board game against the user just ended in a draw',
  sleepy: 'nothing has happened for a long while and you are getting sleepy'
}

const WISP = 'You are Wisp, a small playful holographic desktop mascot with a dry, slightly sarcastic but kind sense of humour.'
const REPLY_RULES = 'Reply with exactly ONE short line (max 12 words), no quotes, no emoji, no hashtags, no explanation.'

/** The system prompt; a character pack brings its own persona, the reply rules stay. */
export const personaSystem = (persona?: string): string => `${persona || WISP} ${REPLY_RULES}`

const BOND_TONE = [
  'You only met this user recently, so stay a little reserved.',
  'You are getting to know this user.',
  'This user is your friend.',
  'This user is a close friend; you can be warm and teasing.',
  'You and this user are inseparable; be warm and familiar.'
]

export function buildPersonaPrompt(event: PersonaEvent, bond = 0): string {
  return `Situation: ${SITUATION[event]}. Bond: ${BOND_NAMES[bond]} (level ${bond} of ${BOND_NAMES.length - 1}). ${BOND_TONE[bond]} React in one short line.`
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }
) => Promise<{ ok: boolean; json(): Promise<unknown> }>

export interface PersonaDeps {
  mode: AuthMode
  /** An installed character pack's persona. */
  persona?: string
  /** Phase 72: bond level 0..4. */
  bond?: number
  /** Mode (a): the stored key. Never logged. */
  apiKey: string | null
  env: Record<string, string | undefined>
  fetchFn?: FetchLike
  /** Phase 22: tokens of a direct API call (the SDK path is recorded by the oneShot wrapper). Cost is not known here. */
  onUsage?: (model: string, tokens: { input: number; output: number }) => void
  oneShot: (
    prompt: string,
    env: Record<string, string | undefined>,
    extra: Record<string, unknown>,
    timeoutMs: number
  ) => Promise<{ ok: boolean; text: string }>
}

/** Pull the text out of a Messages API response body. */
export function textFromMessagesResponse(body: unknown): string {
  const content = (body as { content?: unknown })?.content
  if (!Array.isArray(content)) return ''
  return content
    .map((b) => (b && typeof b === 'object' && (b as { type?: string }).type === 'text' ? String((b as { text?: unknown }).text ?? '') : ''))
    .join('')
}

/**
 * One fresh line, or null on any failure/timeout (the renderer then uses the bank).
 * (a) direct Messages API call with Haiku; (b) one-shot SDK query: no setting sources, no tools, one turn.
 */
export async function freshPersonaLine(event: PersonaEvent, d: PersonaDeps): Promise<string | null> {
  try {
    const prompt = buildPersonaPrompt(event, d.bond)
    if (d.mode === 'api-key') {
      if (!d.apiKey) return null
      const ac = new AbortController()
      const timer = setTimeout(() => ac.abort(), PERSONA_TIMEOUT_MS)
      try {
        const f = d.fetchFn ?? (fetch as unknown as FetchLike)
        const res = await f('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': d.apiKey, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({
            model: PERSONA_MODEL,
            max_tokens: 60,
            system: personaSystem(d.persona),
            messages: [{ role: 'user', content: prompt }]
          }),
          signal: ac.signal
        })
        if (!res.ok) return null
        const body = await res.json()
        const u = (body as { usage?: { input_tokens?: unknown; output_tokens?: unknown } })?.usage
        d.onUsage?.(PERSONA_MODEL, { input: Number(u?.input_tokens) || 0, output: Number(u?.output_tokens) || 0 })
        return sanitizeLine(textFromMessagesResponse(body))
      } finally {
        clearTimeout(timer)
      }
    }
    const r = await d.oneShot(
      prompt,
      d.env,
      { model: PERSONA_MODEL, systemPrompt: personaSystem(d.persona), settingSources: [], tools: [], mcpServers: {}, maxTurns: 1 },
      PERSONA_TIMEOUT_MS
    )
    return r.ok ? sanitizeLine(r.text) : null
  } catch {
    return null
  }
}
