import { randomUUID } from 'node:crypto'
import type { Options, Query, SDKMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { SessionEvent, SessionEventBody, SessionStatus } from '@shared/ipc'
import type { SessionIndex } from '../store/sessions'
import { AsyncQueue } from './asyncQueue'
import { mapMessageBody } from './mapMessage'

type QueryFn = (params: { prompt: AsyncIterable<SDKUserMessage>; options: Options }) => Query

export interface SessionManagerDeps {
  queryFn: QueryFn
  /** Child env for the current auth mode (throws if auth isn't set up). */
  getEnv: () => Record<string, string | undefined>
  executablePath: () => string
  emit: (e: SessionEvent) => void
  index: SessionIndex
  pathExists: (p: string) => boolean
  now?: () => number
}

interface Tab {
  id: string
  cwd: string
  queue: AsyncQueue<SDKUserMessage>
  abort: AbortController
  query: Query
  status: SessionStatus
  sessionId: string | null
  title: string | null
  closed: boolean
}

const TITLE_MAX = 60

/**
 * One tab = one live `query()` fed by a per-tab queue (streaming input). Everything the renderer sees goes
 * through `emit` as typed `SessionEvent`s. Tab close and app quit tear the child process down (`closeAll`).
 */
export class SessionManager {
  private tabs = new Map<string, Tab>()
  constructor(private deps: SessionManagerDeps) {}

  /** `options` that matter are all explicit here (see ARCHITECTURE "Session options"). */
  private buildOptions(cwd: string, abort: AbortController, resume?: string): Options {
    return {
      cwd,
      settingSources: ['user', 'project', 'local'],
      systemPrompt: { type: 'preset', preset: 'claude_code' },
      // Auto-approves only; does not restrict tools. Always-allow rules arrive in phase 4.
      allowedTools: ['Skill'],
      permissionMode: 'default',
      env: this.deps.getEnv(),
      pathToClaudeCodeExecutable: this.deps.executablePath(),
      abortController: abort,
      ...(resume ? { resume } : {})
    }
  }

  open(cwd: string, resumeSessionId?: string): string {
    if (!this.deps.pathExists(cwd)) {
      throw new Error(`The project folder no longer exists: ${cwd}`)
    }
    if (resumeSessionId) {
      const known = this.deps.index.get(resumeSessionId)
      if (known && known.cwd.toLowerCase() !== cwd.toLowerCase()) {
        throw new Error(
          `That session was started in ${known.cwd}. Sessions can only be resumed from the same folder; it may have been moved or renamed.`
        )
      }
    }
    const abort = new AbortController()
    const queue = new AsyncQueue<SDKUserMessage>()
    const query = this.deps.queryFn({ prompt: queue, options: this.buildOptions(cwd, abort, resumeSessionId) })
    const tab: Tab = {
      id: randomUUID(),
      cwd,
      queue,
      abort,
      query,
      status: 'starting',
      sessionId: resumeSessionId ?? null,
      title: resumeSessionId ? (this.deps.index.get(resumeSessionId)?.title ?? null) : null,
      closed: false
    }
    this.tabs.set(tab.id, tab)
    this.setStatus(tab, 'starting')
    void this.pump(tab)
    void this.handshake(tab)
    return tab.id
  }

  send(tabId: string, text: string): void {
    const tab = this.need(tabId)
    const trimmed = text.trim()
    if (!trimmed) return
    tab.title ??= trimmed.replace(/\s+/g, ' ').slice(0, TITLE_MAX)
    this.emit(tab, { kind: 'user', id: randomUUID(), text: trimmed })
    this.setStatus(tab, 'running')
    tab.queue.push({
      type: 'user',
      message: { role: 'user', content: trimmed },
      parent_tool_use_id: null
    })
  }

  async interrupt(tabId: string): Promise<void> {
    await this.need(tabId).query.interrupt()
  }

  async setModel(tabId: string, model: string): Promise<void> {
    await this.need(tabId).query.setModel(model)
    this.emit(this.need(tabId), { kind: 'notice', text: `Model set to ${model}` })
  }

  close(tabId: string): void {
    const tab = this.tabs.get(tabId)
    if (!tab) return
    this.tabs.delete(tabId)
    tab.closed = true
    tab.queue.close()
    tab.abort.abort()
    try {
      tab.query.close()
    } catch {
      /* already closed */
    }
  }

  closeAll(): void {
    for (const id of [...this.tabs.keys()]) this.close(id)
  }

  get openCount(): number {
    return this.tabs.size
  }

  private need(tabId: string): Tab {
    const tab = this.tabs.get(tabId)
    if (!tab) throw new Error('That tab is closed.')
    return tab
  }

  private emit(tab: Tab, body: SessionEventBody): void {
    if (!tab.closed) this.deps.emit({ ...body, tabId: tab.id })
  }

  private setStatus(tab: Tab, status: SessionStatus, error?: string): void {
    tab.status = status
    this.emit(tab, { kind: 'status', status, ...(error ? { error } : {}) })
  }

  private touchIndex(tab: Tab): void {
    if (!tab.sessionId) return
    this.deps.index.upsert({
      sessionId: tab.sessionId,
      cwd: tab.cwd,
      title: tab.title ?? '(untitled)',
      lastUsed: (this.deps.now ?? Date.now)()
    })
  }

  /** The control handshake answers before any user message: gives commands + models and marks the tab ready. */
  private async handshake(tab: Tab): Promise<void> {
    try {
      const r = await tab.query.initializationResult()
      this.emit(tab, {
        kind: 'ready',
        commands: r.commands.map((c) => ({ name: c.name, description: c.description, argumentHint: c.argumentHint })),
        models: r.models.map((x) => ({ value: x.value, displayName: x.displayName }))
      })
      if (tab.status === 'starting') this.setStatus(tab, 'idle')
    } catch (e) {
      if (!tab.closed) this.setStatus(tab, 'error', e instanceof Error ? e.message : String(e))
    }
  }

  private async pump(tab: Tab): Promise<void> {
    try {
      for await (const m of tab.query) {
        if (tab.closed) break
        await this.handle(tab, m)
      }
      if (!tab.closed) this.setStatus(tab, 'closed')
    } catch (e) {
      if (!tab.closed) this.setStatus(tab, 'error', e instanceof Error ? e.message : String(e))
    }
  }

  private async handle(tab: Tab, m: SDKMessage): Promise<void> {
    if (m.type === 'system' && m.subtype === 'init') {
      tab.sessionId = m.session_id
      this.touchIndex(tab)
      this.emit(tab, { kind: 'init', sessionId: m.session_id, model: m.model })
      return
    }
    // Subagent chatter is shown via the parent tool call.
    if ('parent_tool_use_id' in m && m.parent_tool_use_id) return
    if (m.type === 'assistant') {
      for (const b of mapMessageBody('assistant', m.message, m.uuid, false)) this.emit(tab, b)
      if (m.error) this.emit(tab, { kind: 'notice', text: `Claude reported: ${m.error}` })
    } else if (m.type === 'user' && !m.isSynthetic) {
      for (const b of mapMessageBody('user', m.message, m.uuid ?? randomUUID(), false)) this.emit(tab, b)
    } else if (m.type === 'result') {
      const isError = m.subtype !== 'success' || m.is_error
      this.emit(tab, {
        kind: 'result',
        costUsd: m.total_cost_usd,
        isError,
        ...(isError ? { error: m.subtype === 'success' ? m.result : m.subtype } : {})
      })
      this.touchIndex(tab)
      this.setStatus(tab, 'idle')
    }
  }
}
