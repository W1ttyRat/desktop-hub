import {
  describePermission,
  describeText,
  describeTool,
  toastFor,
  type Task,
  type ToastKind
} from '@shared/notifications/tasks'
import type { SessionEvent } from '@shared/ipc'

export interface TaskChange {
  tasks: Task[]
  /** Set when this very change deserves a toast. */
  toast: { kind: ToastKind; task: Task } | null
}

interface SessionMeta {
  pending: Map<string, { toolName: string; label: string }>
  lastText: string
}

const nameOf = (path: string): string => path.split(/[\\/]/).filter(Boolean).pop() ?? path

/**
 * Per-session and per-script status, aggregated in main (phase 15). Fed with the session event stream and the
 * pty state events; knows nothing about Electron, so it is plain-unit-testable. One `Task` per open Claude tab
 * and per saved-command run; shell ptys are not tasks.
 */
export class TaskTracker {
  private tasks = new Map<string, Task>()
  private meta = new Map<string, SessionMeta>()
  private listeners = new Set<(c: TaskChange) => void>()
  constructor(private now: () => number = Date.now) {}

  onChange(cb: (c: TaskChange) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  list(): Task[] {
    return [...this.tasks.values()]
  }

  private put(next: Task): void {
    const prev = this.tasks.get(next.id)
    const same =
      prev &&
      prev.state === next.state &&
      prev.summary === next.summary &&
      prev.permission?.requestId === next.permission?.requestId
    if (same) return
    const stateChanged = !prev || prev.state !== next.state || prev.permission?.requestId !== next.permission?.requestId
    const stored = { ...next, since: stateChanged ? this.now() : (prev?.since ?? this.now()) }
    this.tasks.set(next.id, stored)
    const kind = toastFor(prev, stored)
    this.emit(kind ? { kind, task: stored } : null)
  }

  private emit(toast: TaskChange['toast']): void {
    const change: TaskChange = { tasks: this.list(), toast }
    for (const l of this.listeners) l(change)
  }

  private drop(id: string): void {
    this.meta.delete(id)
    if (this.tasks.delete(id)) this.emit(null)
  }

  /** Dismiss a finished row: a session goes back to idle (its tab is still open), a script run is removed. */
  dismiss(id: string, since: number): void {
    const t = this.tasks.get(id)
    // `since` guards against a newer state that arrived while the click was on its way.
    if (!t || t.since !== since || (t.state !== 'done' && t.state !== 'failed')) return
    if (t.kind === 'script') this.drop(id)
    else this.put({ ...t, state: 'idle', summary: '' })
  }

  // ---- sessions ----
  openSession(tabId: string, cwd: string, outside = false): void {
    this.meta.set(tabId, { pending: new Map(), lastText: '' })
    this.put({
      id: tabId, kind: 'session', path: cwd, name: nameOf(cwd), state: 'idle', summary: '', permission: null, since: 0,
      ...(outside ? { outside } : {})
    })
  }

  closeSession(tabId: string): void {
    this.drop(tabId)
  }

  onSessionEvent(e: SessionEvent): void {
    const t = this.tasks.get(e.tabId)
    const m = this.meta.get(e.tabId)
    if (!t || !m) return
    const waiting = m.pending.size > 0
    const patch = (p: Partial<Task>): void => this.put({ ...t, ...p })
    switch (e.kind) {
      case 'user':
        m.lastText = ''
        if (!waiting) patch({ state: 'running', summary: 'Thinking…', permission: null })
        break
      case 'status':
        if (e.status === 'closed') this.drop(e.tabId)
        else if (e.status === 'error') patch({ state: 'failed', summary: e.error ?? 'Session error', permission: null })
        else if (e.status === 'idle' && (t.state === 'running' || t.state === 'waiting') && !waiting) {
          patch({ state: 'idle', summary: '', permission: null })
        }
        break
      case 'tool_use':
        if (!waiting) patch({ state: 'running', summary: describeTool(e.name, e.input) })
        break
      case 'text':
        m.lastText = describeText(e.text)
        if (!waiting && m.lastText) patch({ state: 'running', summary: m.lastText })
        break
      case 'permission_request': {
        m.pending.set(e.requestId, { toolName: e.toolName, label: describePermission(e.toolName, e.input) })
        this.syncWaiting(t, m)
        break
      }
      case 'permission_resolved':
        m.pending.delete(e.requestId)
        if (m.pending.size) this.syncWaiting(t, m)
        else patch({ state: 'running', summary: 'Working…', permission: null })
        break
      case 'result':
        m.pending.clear()
        if (e.isError) patch({ state: 'failed', summary: e.error ?? 'Failed', permission: null })
        else patch({ state: 'done', summary: m.lastText || 'Finished', permission: null })
        break
    }
  }

  private syncWaiting(t: Task, m: SessionMeta): void {
    const [requestId, p] = m.pending.entries().next().value as [string, { toolName: string; label: string }]
    this.put({
      ...t,
      state: 'waiting',
      summary: p.toolName === 'AskUserQuestion' ? 'Waiting: Claude asks a question' : `Waiting: allow ${p.toolName}?`,
      permission: { requestId, toolName: p.toolName, label: p.label }
    })
  }

  // ---- scripts (saved commands, phase 13) ----
  scriptState(run: { id: string; path: string; running: boolean; exitCode: number | null }, scriptName: string): void {
    const base = {
      id: run.id, kind: 'script' as const, path: run.path, name: nameOf(run.path), permission: null, since: 0
    }
    if (run.running) this.put({ ...base, state: 'running', summary: `Running ${scriptName}` })
    else if (run.exitCode === 0) this.put({ ...base, state: 'done', summary: scriptName })
    else this.put({ ...base, state: 'failed', summary: `${scriptName} exited with code ${run.exitCode ?? '?'}` })
  }

  /** A script the user stopped on purpose is neither done nor failed: it just leaves the list. */
  scriptStopped(id: string): void {
    this.drop(id)
  }
}
