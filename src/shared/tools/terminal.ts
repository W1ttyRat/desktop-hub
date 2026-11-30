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

/**
 * A saved command runs inside a shell that stays open (`-NoExit`), so the terminal accepts typing afterwards.
 * The command text travels in `HUB_CMD` (no quoting issues); when it finishes the shell prints a hidden OSC marker
 * carrying the exit code, which main strips from the output and turns into the run's "exited" state.
 */
export const DONE_PREFIX = '\x1b]777;hubdone;'
const DONE_SUFFIX = '\x07'
export const SCRIPT_BOOTSTRAP =
  'Invoke-Expression $env:HUB_CMD; $__ok = $?; $__le = $LASTEXITCODE; ' +
  '$__code = if ($__ok) { 0 } elseif ($__le) { $__le } else { 1 }; ' +
  "[Console]::Out.Write([string][char]27 + ']777;hubdone;' + $__code + [string][char]7)"

export interface DoneScan {
  /** Output with every marker removed. */
  text: string
  /** Incomplete marker tail held back until the next chunk. */
  carry: string
  /** Exit code if a marker completed in this chunk. */
  exitCode: number | null
}

/** Strips the done marker from a pty chunk (it may be split across chunks via `carry`). */
export function scanDone(carry: string, chunk: string): DoneScan {
  let buf = carry + chunk
  let text = ''
  let exitCode: number | null = null
  for (;;) {
    const at = buf.indexOf(DONE_PREFIX)
    if (at < 0) break
    const end = buf.indexOf(DONE_SUFFIX, at)
    if (end < 0) return { text: text + buf.slice(0, at), carry: buf.slice(at), exitCode }
    const n = Number.parseInt(buf.slice(at + DONE_PREFIX.length, end), 10)
    exitCode = Number.isFinite(n) ? n : 1
    text += buf.slice(0, at)
    buf = buf.slice(end + 1)
  }
  // Hold back a trailing partial prefix (e.g. just "\x1b]77").
  for (let k = Math.min(DONE_PREFIX.length - 1, buf.length); k > 0; k--) {
    if (DONE_PREFIX.startsWith(buf.slice(buf.length - k))) {
      return { text: text + buf.slice(0, buf.length - k), carry: buf.slice(buf.length - k), exitCode }
    }
  }
  return { text: text + buf, carry: '', exitCode }
}

export const termId =(path: string, commandId: string | null): string =>
  commandId === null ? `shell|${path}` : `cmd|${commandId}|${path}`

export const runningCount = (runs: Iterable<TermRun>, path: string): number => {
  let n = 0
  for (const r of runs) if (r.path === path && r.commandId !== null && r.running) n++
  return n
}
