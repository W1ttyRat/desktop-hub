// Follows the Claude session logs read-only: one recursive folder watch, plus a slow poll of recently active files
// (Windows can report appends late). Only lines written after the watcher started are passed on.
import { closeSync, fstatSync, openSync, readSync, watch, type FSWatcher } from 'node:fs'
import { join } from 'node:path'
import { parseLogLine, type LogRecord } from './parser'

/** <project folder>/<session id>.jsonl, and that session's subagent logs in <session id>/subagents/. */
export const FOLLOWED_LOG = /^[^\\/]+[\\/][0-9a-f]{8}-[0-9a-f-]{27}([\\/]subagents[\\/]agent-[^\\/]+)?\.jsonl$/i

const MAX_READ = 4 * 1024 * 1024
/** First look at a log that existed before: only its tail can hold new lines. */
const FIRST_TAIL = 256 * 1024
const ACTIVE_MS = 10 * 60_000
const SKEW_MS = 2000

interface Followed {
  offset: number
  /** Bytes of a line still being written. */
  rest: Buffer
  /** The first chunk starts mid-file, so its first line is partial. */
  skipFirst: boolean
  changedAt: number
}

export class LogWatcher {
  private fsw: FSWatcher | null = null
  private files = new Map<string, Followed>()
  private startedAt = 0

  constructor(
    private root: string,
    private onRecord: (r: LogRecord) => void,
    private now: () => number = Date.now
  ) {}

  start(): void {
    this.startedAt = this.now()
    this.attach()
  }

  stop(): void {
    this.fsw?.close()
    this.fsw = null
    this.files.clear()
    this.startedAt = 0
  }

  /** Call every few seconds: attaches once the folder exists and re-reads recently active logs. */
  poll(): void {
    if (!this.startedAt) return
    this.attach()
    for (const [path, f] of this.files) {
      if (this.now() - f.changedAt <= ACTIVE_MS) this.read(path)
    }
  }

  private attach(): void {
    if (this.fsw) return
    try {
      this.fsw = watch(this.root, { recursive: true }, (_event, name) => {
        if (typeof name === 'string' && FOLLOWED_LOG.test(name)) this.read(join(this.root, name))
      })
      this.fsw.on('error', () => {
        this.fsw?.close()
        this.fsw = null
      })
    } catch {
      this.fsw = null // no logs yet: poll() tries again
    }
  }

  /** Pass on whatever was appended to one log since the last read. */
  read(path: string): void {
    let fd: number
    try {
      fd = openSync(path, 'r')
    } catch {
      this.files.delete(path)
      return
    }
    try {
      const st = fstatSync(fd)
      let f = this.files.get(path)
      if (!f) {
        const offset = st.birthtimeMs >= this.startedAt - SKEW_MS ? 0 : Math.max(0, st.size - FIRST_TAIL)
        f = { offset, rest: Buffer.alloc(0), skipFirst: offset > 0, changedAt: this.now() }
        this.files.set(path, f)
      }
      if (st.size < f.offset) {
        f.offset = st.size // rewritten: carry on from its new end
        f.rest = Buffer.alloc(0)
      }
      if (st.size === f.offset) return
      if (st.size - f.offset > MAX_READ) {
        f.offset = st.size - MAX_READ
        f.rest = Buffer.alloc(0)
        f.skipFirst = true
      }
      const chunk = Buffer.alloc(st.size - f.offset)
      const got = readSync(fd, chunk, 0, chunk.length, f.offset)
      f.offset += got
      f.changedAt = this.now()
      const data = Buffer.concat([f.rest, chunk.subarray(0, got)])
      const end = data.lastIndexOf(10)
      f.rest = Buffer.from(data.subarray(end + 1))
      if (end < 0) return
      const lines = data.subarray(0, end).toString('utf8').split('\n')
      if (f.skipFirst) {
        lines.shift()
        f.skipFirst = false
      }
      for (const line of lines) {
        const record = parseLogLine(line)
        if (record && record.time >= this.startedAt - SKEW_MS) this.onRecord(record)
      }
    } catch {
      /* a log we cannot read is simply not followed */
    } finally {
      closeSync(fd)
    }
  }
}
