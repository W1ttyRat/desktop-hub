// Tracks the files Claude's file tools change during one turn: snapshot before, diff after, revert one file.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { createPatch } from 'diff'
import type { TurnFile } from '@shared/ipc'

const FILE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const MAX_BYTES = 1_000_000
const MAX_KEPT_TURNS = 20
const MAX_DIFF_CHARS = 60_000
// Diffing is synchronous in main, so larger files are shown without a diff.
const MAX_DIFF_BYTES = 300_000

interface Snapshot {
  /** The resolved path as given (the map keys are normalised). */
  abs: string
  /** Whether the file existed before the turn. */
  existed: boolean
  /** Size and mtime of a big file, to tell if it changed. */
  stamp?: string
  /** Bytes before the first change this turn; null = the file did not exist. */
  before: Buffer | null
  /** Too large to keep: shown, but not revertable. */
  big: boolean
}

interface Kept {
  /** What each file looked like when the turn ended, to refuse a revert over newer edits. */
  after: Map<string, Buffer | null>
  before: Map<string, Snapshot>
}

/** Map key for a path: Windows paths are case-insensitive. */
const keyOf = (abs: string): string => (process.platform === 'win32' ? abs.toLowerCase() : abs)
const stampOf = (abs: string): string => {
  const st = statSync(abs)
  return `${st.size}:${st.mtimeMs}`
}
const read = (abs: string): Buffer | null => (existsSync(abs) ? readFileSync(abs) : null)
const same = (a: Buffer | null, b: Buffer | null): boolean => (a === null || b === null ? a === b : a.equals(b))
const isBinary = (b: Buffer): boolean => b.subarray(0, 8000).includes(0)

/** The path a file tool will touch, or null for other tools and odd input. */
export function toolPath(name: string, input: unknown, dir: string): string | null {
  if (!FILE_TOOLS.has(name) || typeof input !== 'object' || input === null) return null
  const o = input as Record<string, unknown>
  const p = typeof o.file_path === 'string' ? o.file_path : typeof o.notebook_path === 'string' ? o.notebook_path : null
  return p ? resolve(dir, p) : null
}

export class TurnChanges {
  private snaps = new Map<string, Snapshot>()
  private kept = new Map<string, Kept>()
  private seq = 0

  constructor(private dir: string) {}

  /** Call before a tool runs. The first snapshot of a file in the turn wins. */
  capture(name: string, input: unknown): void {
    const abs = toolPath(name, input, this.dir)
    if (!abs || this.snaps.has(keyOf(abs))) return
    try {
      const existed = existsSync(abs)
      const big = existed && statSync(abs).size > MAX_BYTES
      this.snaps.set(keyOf(abs), {
        abs,
        existed,
        before: big ? null : read(abs),
        big,
        ...(big ? { stamp: stampOf(abs) } : {})
      })
    } catch {
      /* unreadable: left out */
    }
  }

  /** End of turn: the files that really changed, or null when none did. */
  finish(): { id: string; files: TurnFile[] } | null {
    const files: TurnFile[] = []
    const after = new Map<string, Buffer | null>()
    for (const [key, snap] of this.snaps) {
      let now: Buffer | null
      try {
        if (snap.big) {
          if (existsSync(snap.abs) && stampOf(snap.abs) === snap.stamp) continue
          now = existsSync(snap.abs) ? Buffer.alloc(0) : null
        } else now = read(snap.abs)
      } catch {
        continue
      }
      if (!snap.big && same(snap.before, now)) continue
      after.set(key, now)
      files.push(describe(snap.abs, this.dir, snap, now))
    }
    const before = this.snaps
    this.snaps = new Map()
    if (!files.length) return null
    const id = `c${++this.seq}`
    this.kept.set(id, { after, before })
    const oldest = this.kept.keys().next().value
    if (this.kept.size > MAX_KEPT_TURNS && oldest) this.kept.delete(oldest)
    return { id, files }
  }

  /** Forget the turn in progress and the kept cards (the chat was rewound). */
  reset(): void {
    this.snaps = new Map()
    this.kept.clear()
  }

  /** Put one file back as it was before the turn. Refuses if the file changed since the turn ended. */
  revert(id: string, path: string): void {
    const kept = this.kept.get(id)
    const key = keyOf(resolve(this.dir, path))
    const snap = kept?.before.get(key)
    if (!kept || !snap) throw new Error('This change is no longer available.')
    if (snap.big) throw new Error('The file was too large to keep a copy of.')
    const abs = snap.abs
    try {
      if (!same(read(abs), kept.after.get(key) ?? null)) {
        throw new Error('The file changed since this turn. Revert it by hand or with the rewind option.')
      }
      if (snap.before === null) rmSync(abs, { force: true })
      else {
        mkdirSync(dirname(abs), { recursive: true })
        writeFileSync(abs, snap.before)
      }
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('The file changed')) throw e
      throw new Error(`Could not revert this file: ${e instanceof Error ? e.message : String(e)}`)
    }
    kept.after.set(key, snap.before)
  }
}

function describe(abs: string, dir: string, snap: Snapshot, now: Buffer | null): TurnFile {
  const rel = relative(dir, abs)
  const path = rel && !rel.startsWith('..') && !isAbsolute(rel) ? rel.replace(/\\/g, '/') : abs
  const status = !snap.existed ? 'added' : now === null ? 'deleted' : 'modified'
  const base = { path, status, added: 0, removed: 0, diff: '', revertable: !snap.big } as const
  if (snap.big) return { ...base, note: 'Too large to compare.' }
  if ((snap.before && isBinary(snap.before)) || (now && isBinary(now))) return { ...base, note: 'Binary file.' }
  if ((snap.before?.length ?? 0) > MAX_DIFF_BYTES || (now?.length ?? 0) > MAX_DIFF_BYTES) {
    return { ...base, note: 'Too large to compare.' }
  }
  const patch = createPatch(path, snap.before?.toString('utf8') ?? '', now?.toString('utf8') ?? '', '', '', { context: 3 })
  // The first four lines are the file header.
  const lines = patch.split('\n').slice(4)
  let added = 0
  let removed = 0
  for (const l of lines) {
    if (l.startsWith('+')) added++
    else if (l.startsWith('-')) removed++
  }
  const text = lines.join('\n').trimEnd()
  return {
    ...base,
    added,
    removed,
    diff: text.length > MAX_DIFF_CHARS ? `${text.slice(0, MAX_DIFF_CHARS)}\n… (diff cut)` : text
  }
}
