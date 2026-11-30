// Maps signals from outside sessions (log lines and hook events) onto the task tracker, as session events of tasks
// marked "outside". Sessions that go quiet are dropped, because a closed terminal leaves no last line.
import type { SessionEventBody } from '@shared/ipc'
import type { TaskTracker } from '../tasks/tracker'
import { MAX_INPUT } from './hookPipe'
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

interface Call {
  name: string
  input: string
}

interface Waiting {
  toolName: string
  input: string
  requestId: string
  since: number
}

interface Seen {
  lastAt: number
  waiting: Waiting | null
  /** Logged tool calls without a result yet, by tool use id. */
  calls: Map<string, Call>
}

/** The hook's input arrives cut to this length (see `parseHookEvent`), so both sides are compared that way. */
const sameInput = (a: string, b: string): boolean => a.slice(0, MAX_INPUT) === b.slice(0, MAX_INPUT)

/**
 * The hook does not say which call it asks about, so it is matched by tool name and input. A result whose call was
 * never logged counts as the answer, and so does any call of that tool when none has exactly the asked input.
 */
function answersRequest(s: Seen, waiting: Waiting, resultId: string): boolean {
  const call = s.calls.get(resultId)
  if (!call) return true
  if (call.name !== waiting.toolName) return false
  if (sameInput(call.input, waiting.input)) return true
  return ![...s.calls.values()].some((c) => c.name === waiting.toolName && sameInput(c.input, waiting.input))
}

export const outsideId = (sessionId: string): string => `outside:${sessionId}`

export class OutsideSessions {
  private seen = new Map<string, Seen>()
  private counter = 0

  constructor(
    private tracker: TaskTracker,
    private isOwn: (sessionId: string, entrypoint?: string, cwd?: string) => boolean,
    private now: () => number = Date.now
  ) {}

  onRecord(r: LogRecord): void {
    if (this.isOwn(r.sessionId, r.entrypoint, r.cwd)) {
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
    s.waiting = { requestId, since: this.now(), toolName: h.toolName, input: h.input }
    this.emit(h.sessionId, {
      kind: 'permission_request',
      requestId,
      toolName: h.toolName,
      input: h.input,
      canAlwaysAllow: false
    })
  }

  private apply(r: LogRecord, signal: OutsideSignal): void {
    // Nothing to answer or stop in a session we never saw working, and a subagent's line does not list one.
    if (!this.seen.has(r.sessionId) && (r.sidechain || signal.kind === 'tool_result' || signal.kind === 'interrupted')) return
    const s = this.ensure(r.sessionId, r.cwd)
    // A line written before the question was asked says nothing about the answer (logs can arrive late).
    const answers = !!s.waiting && r.time >= s.waiting.since
    switch (signal.kind) {
      case 'prompt':
        if (answers) this.resolve(r.sessionId, s)
        this.emit(r.sessionId, { kind: 'user', id: '', text: '' })
        break
      case 'tool':
        s.calls.set(signal.id, { name: signal.name, input: signal.input })
        if (!r.sidechain) this.emit(r.sessionId, { kind: 'tool_use', id: '', name: signal.name, input: signal.input })
        break
      case 'text':
        this.emit(r.sessionId, { kind: 'text', id: '', text: signal.text })
        break
      case 'tool_result': {
        const { waiting } = s
        if (waiting && answers && signal.ids.some((id) => answersRequest(s, waiting, id))) this.resolve(r.sessionId, s)
        for (const id of signal.ids) s.calls.delete(id)
        break
      }
      case 'interrupted':
        this.resolve(r.sessionId, s)
        this.emit(r.sessionId, { kind: 'status', status: 'idle' })
        break
      case 'finish':
        s.waiting = null
        s.calls.clear()
        this.emit(r.sessionId, { kind: 'result', costUsd: 0, isError: false })
        break
      case 'error':
        s.waiting = null
        s.calls.clear()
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
      s = { lastAt: this.now(), waiting: null, calls: new Map() }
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
