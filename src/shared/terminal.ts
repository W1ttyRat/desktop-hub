/** Saved commands + terminal contracts. Shared by main (validation) and renderer (edits). */
export interface SavedCommand {
  id: string
  name: string
  command: string
  /** Working directory: empty = project folder; relative = inside the project; absolute allowed. */
  cwd: string
}

export const MAX_COMMANDS = 100

export function sanitizeCommands(v: unknown): SavedCommand[] {
  if (!Array.isArray(v)) return []
  const out: SavedCommand[] = []
  const seen = new Set<string>()
  for (const c of v) {
    if (out.length >= MAX_COMMANDS) break
    if (typeof c !== 'object' || c === null) continue
    const r = c as Record<string, unknown>
    if (typeof r.id !== 'string' || typeof r.command !== 'string') continue
    const id = r.id.slice(0, 64)
    const command = r.command.slice(0, 4000)
    if (!id || !command.trim() || seen.has(id)) continue
    seen.add(id)
    const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 80) : command.slice(0, 40)
    out.push({ id, name, command, cwd: typeof r.cwd === 'string' ? r.cwd.trim().slice(0, 500) : '' })
  }
  return out
}

/** One pty: the project's interactive shell (`commandId: null`) or one saved-command run. */
export interface TermRun {
  /** Pty id, unique per project + kind. */
  id: string
  path: string
  commandId: string | null
  running: boolean
  exitCode: number | null
}

export type TermEvent = { kind: 'data'; id: string; data: string } | { kind: 'state'; run: TermRun }

export interface TermOpenResult {
  run: TermRun
  /** Recent output to repaint when the panel is re-shown. */
  replay: string
}

export const REPLAY_LIMIT = 200_000

/** Keeps the last `limit` chars of output for replay. */
export function appendReplay(buf: string, chunk: string, limit = REPLAY_LIMIT): string {
  const next = buf + chunk
  return next.length > limit ? next.slice(next.length - limit) : next
}

export const termId = (path: string, commandId: string | null): string =>
  commandId === null ? `shell|${path}` : `cmd|${commandId}|${path}`

export const runningCount = (runs: Iterable<TermRun>, path: string): number => {
  let n = 0
  for (const r of runs) if (r.path === path && r.commandId !== null && r.running) n++
  return n
}
