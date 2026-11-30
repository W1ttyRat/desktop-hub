// Maps signals from outside sessions (log lines and hook events) onto the task tracker, as session events of tasks
// marked "outside". Sessions that go quiet are dropped, because a closed terminal leaves no last line.
import type { SessionEventBody } from '@shared/ipc'
import type { TaskTracker } from '../tasks/tracker'
import type { LogRecord, OutsideSignal } from './parser'

export const EXPIRE_MS = {
  /** The longest tool call (a 10 minute command) writes nothing while it runs. */
  running: 11 * 60_000,
  waiting: 60 * 60_000,
  finished: 30 * 60_000
}

export interface HookSignal {
  sessionId: string
  cwd: string
  toolName: string
  /** Tool input as JSON. */
  input: string
}

interface Seen {
  lastAt: number
  waiting: { requestId: string; since: number } | null
}

export const outsideId = (sessionId: string): string => `outside:${sessionId}`

export class OutsideSessions {
  private seen = new Map<string, Seen>()
  private counter = 0

  constructor(
    private tracker: TaskTracker,
    private isOwn: (sessionId: string, entrypoint?: string) => boolean,
    private now: () => number = Date.now
  ) {}

  onRecord(r: LogRecord): void {
    if (this.isOwn(r.sessionId, r.entrypoint)) {
      this.drop(r.sessionId)
      return
    }
    for (const s of r.signals) this.apply(r, s)
  }

  /** A hook said Claude is about to ask the user for permission. */
  onPermissionHook(h: HookSignal): void {
    if (this.isOwn(h.sessionId)) return
    const s = this.ensure(h.sessionId, h.cwd)
    this.resolve(h.sessionId, s)
    const requestId = `hook-${++this.counter}`
    s.waiting = { requestId, since: this.now() }
    this.emit(h.sessionId, {
      kind: 'permission_request',
      requestId,
      toolName: h.toolName,
      input: h.input,
      canAlwaysAllow: false
    })
  }

  private apply(r: LogRecord, signal: OutsideSignal): void {
    // Nothing to answer or stop in a session we never saw working.
    if (!this.seen.has(r.sessionId) && (signal.kind === 'tool_result' || signal.kind === 'interrupted')) return
    const s = this.ensure(r.sessionId, r.cwd)
    // A line written before the question was asked says nothing about the answer (logs can arrive late).
    const answers = !!s.waiting && r.time >= s.waiting.since
    switch (signal.kind) {
      case 'prompt':
        if (answers) this.resolve(r.sessionId, s)
        this.emit(r.sessionId, { kind: 'user', id: '', text: '' })
        break
      case 'tool':
        this.emit(r.sessionId, { kind: 'tool_use', id: '', name: signal.name, input: signal.input })
        break
      case 'text':
        this.emit(r.sessionId, { kind: 'text', id: '', text: signal.text })
        break
      case 'tool_result':
        if (answers) this.resolve(r.sessionId, s)
        break
      case 'interrupted':
        this.resolve(r.sessionId, s)
        this.emit(r.sessionId, { kind: 'status', status: 'idle' })
        break
      case 'finish':
        s.waiting = null
        this.emit(r.sessionId, { kind: 'result', costUsd: 0, isError: false })
        break
      case 'error':
        s.waiting = null
        this.emit(r.sessionId, { kind: 'result', costUsd: 0, isError: true, error: signal.error })
        break
    }
  }

  sweep(): void {
    const states = new Map(this.tracker.list().map((t) => [t.id, t.state]))
    for (const [id, s] of this.seen) {
      const state = states.get(outsideId(id))
      const limit = state === 'waiting' ? EXPIRE_MS.waiting : state === 'running' ? EXPIRE_MS.running : EXPIRE_MS.finished
      if (this.now() - s.lastAt > limit) this.drop(id)
    }
  }

  clear(): void {
    for (const id of [...this.seen.keys()]) this.drop(id)
  }

  private ensure(sessionId: string, cwd: string): Seen {
    let s = this.seen.get(sessionId)
    if (!s) {
      s = { lastAt: this.now(), waiting: null }
      this.seen.set(sessionId, s)
      this.tracker.openSession(outsideId(sessionId), cwd, true)
    }
    s.lastAt = this.now()
    return s
  }

  private resolve(sessionId: string, s: Seen): void {
    if (!s.waiting) return
    const { requestId } = s.waiting
    s.waiting = null
    this.emit(sessionId, { kind: 'permission_resolved', requestId })
  }

  private emit(sessionId: string, body: SessionEventBody): void {
    this.tracker.onSessionEvent({ ...body, tabId: outsideId(sessionId) })
  }

  private drop(sessionId: string): void {
    if (this.seen.delete(sessionId)) this.tracker.closeSession(outsideId(sessionId))
  }
}
