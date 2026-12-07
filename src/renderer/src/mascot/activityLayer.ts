// The Claude activity layer: what hub sessions, saved scripts and outside sessions are doing.
import type { Expression } from '@shared/mascot/expression'
import type { SessionEvent } from '@shared/ipc'
import type { Task, TaskState } from '@shared/notifications/tasks'
import type { MascotState } from '@shared/mascot/mascot'
import type { PersonaEvent } from '@shared/mascot/persona'
import { T, type Hold } from './directorConfig'

interface TabActivity {
  running: boolean
  pending: Set<string>
  lastTextAt: number
}

export interface ActivityHost {
  now(): number
  /** Wake the mascot up. */
  touch(): void
  say(e: PersonaEvent): void
  /** A Claude session finished successfully. */
  sessionDone(): void
}

export class ActivityLayer {
  private tabs = new Map<string, TabActivity>()
  private resultHold: Hold | null = null
  private scriptStates = new Map<string, TaskState>()
  private lastActive = 0

  constructor(private host: ActivityHost) {}

  /** Phase 6a: fed from the session event stream. */
  onSession(e: SessionEvent): void {
    const t = this.host.now()
    this.host.touch()
    const tab = this.tabs.get(e.tabId) ?? { running: false, pending: new Set<string>(), lastTextAt: -Infinity }
    this.tabs.set(e.tabId, tab)
    switch (e.kind) {
      case 'status':
        tab.running = e.status === 'running'
        if (e.status === 'error') {
          this.resultHold = { state: 'sad', until: t + T.sadHold }
          this.host.say('error')
        }
        if (e.status === 'closed') this.tabs.delete(e.tabId)
        break
      case 'user':
        tab.running = true
        break
      case 'text':
        tab.running = true
        tab.lastTextAt = t
        break
      case 'tool_use':
        tab.running = true
        break
      case 'permission_request':
        tab.pending.add(e.requestId)
        this.host.say('permission')
        break
      case 'permission_resolved':
        tab.pending.delete(e.requestId)
        break
      case 'result':
        tab.running = false
        this.resultHold = e.isError
          ? { state: 'sad', until: t + T.sadHold }
          : { state: 'happy', until: t + T.happyHold, expression: 'proud' }
        if (!e.isError) this.host.sessionDone()
        this.host.say(e.isError ? 'error' : 'done')
        break
    }
  }

  /**
   * Phase 15: the cross-project summary (sessions of every project + saved scripts), called with the whole task list
   * on every change. Sessions already drive the mascot through `onSession`; this adds what that stream cannot see:
   * scripts and Claude sessions outside the hub (treated like a tab: busy while running, worried while waiting,
   * happy/sad at the end) and a "juggling several things" remark when the number of active tasks rises to two or more.
   */
  onTasks(tasks: readonly Task[]): void {
    const t = this.host.now()
    const seen = new Set<string>()
    for (const task of tasks) {
      if (task.kind !== 'script' && !task.outside) continue
      const key = `task:${task.id}`
      seen.add(key)
      const prev = this.scriptStates.get(key)
      this.scriptStates.set(key, task.state)
      const tab = this.tabs.get(key) ?? { running: false, pending: new Set<string>(), lastTextAt: -Infinity }
      this.tabs.set(key, tab)
      tab.running = task.state === 'running'
      if (tab.running && prev !== 'running') this.host.touch() // wakes a sleeping mascot
      const request = task.state === 'waiting' ? (task.permission?.requestId ?? '') : null
      if (request !== null && !tab.pending.has(request)) {
        this.host.touch()
        this.host.say('permission')
      }
      tab.pending = new Set(request === null ? [] : [request])
      if ((prev === 'running' || prev === 'waiting') && (task.state === 'done' || task.state === 'failed')) {
        this.host.touch()
        const failed = task.state === 'failed'
        this.resultHold = { state: failed ? 'sad' : 'happy', until: t + (failed ? T.sadHold : T.happyHold), ...(failed ? {} : { expression: 'proud' as const }) }
        if (!failed && task.outside) this.host.sessionDone()
        this.host.say(failed ? 'error' : 'done')
      }
    }
    for (const key of [...this.scriptStates.keys()]) {
      if (seen.has(key)) continue
      this.scriptStates.delete(key)
      this.tabs.delete(key)
    }
    const active = tasks.filter((x) => x.state === 'running' || x.state === 'waiting').length
    if (active >= 2 && this.lastActive < 2) {
      this.host.touch()
      this.host.say('multitask')
    }
    this.lastActive = active
  }

  /** The layer was switched off: drop what the tabs were doing. */
  clear(): void {
    this.tabs.clear()
    this.resultHold = null
  }

  /** A task list arrived while the layer is off. */
  forgetTasks(): void {
    this.scriptStates.clear()
    this.lastActive = 0
  }

  expire(t: number): void {
    if (this.resultHold && t >= this.resultHold.until) this.resultHold = null
  }

  permissionPending(): boolean {
    for (const tab of this.tabs.values()) if (tab.pending.size) return true
    return false
  }

  busy(): boolean {
    for (const tab of this.tabs.values()) if (tab.running || tab.pending.size) return true
    return false
  }

  /** The finished result's face; none while something still runs. */
  expression(): Expression | null {
    return this.busy() ? null : (this.resultHold?.expression ?? null)
  }

  /** Worried, talking or thinking while something runs, then the result for a while; null when quiet. */
  desired(t: number): MascotState | null {
    let running = false
    let talking = false
    for (const tab of this.tabs.values()) {
      if (tab.pending.size) return 'worried'
      if (tab.running) {
        running = true
        if (t - tab.lastTextAt < T.talkingGrace) talking = true
      }
    }
    if (running) return talking ? 'talking' : 'thinking'
    return this.resultHold?.state ?? null
  }
}
