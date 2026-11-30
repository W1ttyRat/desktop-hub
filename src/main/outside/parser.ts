// Turns one line of a Claude session log (~/.claude/projects/<project>/<session>.jsonl) into the few signals the hub
// reacts to. The log format is internal to Claude Code, so anything unexpected is ignored rather than trusted.

export type OutsideSignal =
  | { kind: 'prompt' }
  | { kind: 'tool'; id: string; name: string; input: string }
  | { kind: 'tool_result'; ids: string[] }
  | { kind: 'text'; text: string }
  | { kind: 'finish' }
  | { kind: 'error'; error: string }
  | { kind: 'interrupted' }

export interface LogRecord {
  sessionId: string
  cwd: string
  /** Epoch ms of the line. */
  time: number
  /** Which program wrote it: "cli", "claude-desktop", "sdk-ts"... */
  entrypoint: string
  /** Written by a subagent. */
  sidechain: boolean
  signals: OutsideSignal[]
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

const INTERRUPTED = '[Request interrupted by user'

function userSignals(content: unknown): OutsideSignal[] {
  const blocks: Obj[] =
    typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content.map(obj) : []
  const results = blocks.filter((b) => b.type === 'tool_result')
  if (results.length) return [{ kind: 'tool_result', ids: results.map((b) => str(b.tool_use_id)) }]
  const text = blocks.map((b) => str(b.text)).join('\n').trimStart()
  if (text.startsWith(INTERRUPTED)) return [{ kind: 'interrupted' }]
  // Local slash commands (/model, /clear...) and their output: no turn starts.
  if (text.startsWith('<local-command') || text.startsWith('<command-name>')) return []
  return blocks.length ? [{ kind: 'prompt' }] : []
}

function assistantSignals(line: Obj): OutsideSignal[] {
  const message = obj(line.message)
  const blocks = Array.isArray(message.content) ? message.content.map(obj) : []
  const text = blocks.filter((b) => b.type === 'text').map((b) => str(b.text)).join('\n').trim()
  if (line.isApiErrorMessage === true) return [{ kind: 'error', error: text.slice(0, 200) || 'API error' }]
  const out: OutsideSignal[] = []
  if (text) out.push({ kind: 'text', text: text.slice(0, 500) })
  for (const b of blocks) {
    if (b.type === 'tool_use') out.push({ kind: 'tool', id: str(b.id), name: str(b.name), input: JSON.stringify(b.input ?? {}) })
  }
  // A message is written one block per line, and each line repeats the stop reason: only the text line ends the turn.
  if (message.stop_reason === 'end_turn' && text) out.push({ kind: 'finish' })
  return out
}

export function parseLogLine(raw: string): LogRecord | null {
  let line: Obj
  try {
    line = obj(JSON.parse(raw))
  } catch {
    return null
  }
  if (line.type !== 'user' && line.type !== 'assistant') return null
  if (line.isMeta === true || line.isCompactSummary === true) return null
  const sessionId = str(line.sessionId)
  const cwd = str(line.cwd)
  const time = Date.parse(str(line.timestamp))
  if (!sessionId || !cwd || Number.isNaN(time)) return null
  let signals = line.type === 'user' ? userSignals(obj(line.message).content) : assistantSignals(line)
  // A subagent's lines carry its parent's session id. Only its tool calls and results count: they show whether a
  // question was answered.
  const sidechain = line.isSidechain === true
  if (sidechain) signals = signals.filter((s) => s.kind === 'tool' || s.kind === 'tool_result')
  if (!signals.length) return null
  return { sessionId, cwd, time, entrypoint: str(line.entrypoint), sidechain, signals }
}
