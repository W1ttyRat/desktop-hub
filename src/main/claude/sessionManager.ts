import { randomUUID } from 'node:crypto'
import type { CanUseTool, HookCallback, HookInput, HookJSONOutput, Options, PermissionResult, Query, SDKMessage, SDKRateLimitInfo, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { PermissionDecision, PermissionModeId, SessionEvent, SessionEventBody, SessionStatus } from '@shared/ipc'
import type { PermissionStore } from '../store/permissions'
import type { SessionIndex } from '../store/sessions'
import { AsyncQueue } from './asyncQueue'
import type { WorktreeRef } from '@shared/git/worktree'
import { isCustom, presetDenies, PRESETS, type PresetId } from '@shared/projects/permissionPresets'
import type { UsageNumbers } from '@shared/metrics/usage'
import { modelsFromSdk } from '@shared/metrics/usage'
import { mapMessageBody } from './mapMessage'
import { classifyResult } from './resultKind'
import { rulesForAlwaysAllow, rulesToAllowedTools, ruleMatches, sessionAllowUpdate, type PermissionRule } from './permissions'

type QueryFn = (params: { prompt: AsyncIterable<SDKUserMessage>; options: Options }) => Query

export interface SessionManagerDeps {
  queryFn: QueryFn
  /** Child env for the current auth mode (throws if auth isn't set up). */
  getEnv: () => Record<string, string | undefined>
  executablePath: () => string
  emit: (e: SessionEvent) => void
  /** Phase 15: a tab opened / closed (feeds the background-task tracker). */
  onOpen?: (tabId: string, cwd: string, dir: string) => void
  onClose?: (tabId: string) => void
  /** Phase 22: cumulative per-model usage of a session after each result. */
  onUsage?: (snap: { sessionId: string; project: string; models: Record<string, UsageNumbers> }) => void
  /** Phase 39: a `rate_limit_event` (plan limits) and the end of a turn. */
  onRateLimit?: (info: SDKRateLimitInfo) => void
  onTurnEnd?: () => void
  index: SessionIndex
  permissions: PermissionStore
  pathExists: (p: string) => boolean
  /** Folder trust: until true, a project's own `.claude/` settings (hooks, MCP servers) are not loaded. */
  isTrusted?: (cwd: string) => boolean
  now?: () => number
}

interface PendingPermission {
  toolName: string
  resolve: (r: PermissionResult) => void
  rules: PermissionRule[]
  updates: ReturnType<typeof sessionAllowUpdate>
}

interface Tab {
  id: string
  /** The project folder: permissions, trust, the session index and usage belong to it. */
  cwd: string
  /** Where Claude works: the project folder, or the session's worktree. */
  dir: string
  worktree?: WorktreeRef
  queue: AsyncQueue<SDKUserMessage>
  abort: AbortController
  query: Query
  status: SessionStatus
  sessionId: string | null
  title: string | null
  /** Longer first prompt for search (index `firstPrompt`). */
  firstPrompt: string | null
  closed: boolean
  mode: PermissionModeId
  preset: PresetId
  /** The user picked a mode other than the preset's by hand: the preset's deny rules are lifted. */
  overridden: boolean
  addedRule: boolean
  pending: Map<string, PendingPermission>
  /** The user stopped the running reply; its result is "Stopped", not a failure. */
  interrupted?: boolean
}

const TITLE_MAX = 60
const FIRST_PROMPT_MAX = 2000
const INPUT_MAX = 4000

const pretty = (input: Record<string, unknown>): string => {
  const t = JSON.stringify(input, null, 2) ?? ''
  return t.length > INPUT_MAX ? `${t.slice(0, INPUT_MAX)}
… (truncated)` : t
}

/**
 * One tab = one live `query()` fed by a per-tab queue (streaming input). Everything the renderer sees goes
 * through `emit` as typed `SessionEvent`s. Tab close and app quit tear the child process down (`closeAll`).
 */
export class SessionManager {
  private tabs = new Map<string, Tab>()
  constructor(private deps: SessionManagerDeps) {}

  /** `options` that matter are all explicit here (see ARCHITECTURE "Session options"). */
  private buildOptions(
    cwd: string,
    dir: string,
    abort: AbortController,
    canUseTool: CanUseTool,
    mode: PermissionModeId,
    denyHook: HookCallback,
    resume?: string
  ): Options {
    return {
      cwd: dir,
      settingSources: this.deps.isTrusted?.(cwd) === false ? ['user'] : ['user', 'project', 'local'],
      systemPrompt: { type: 'preset', preset: 'claude_code' },
      // Auto-approves only; does not restrict tools. This project's always-allow rules from the hub's store.
      // No bare 'Skill': it would auto-approve every skill call and shadow canUseTool.
      allowedTools: rulesToAllowedTools(this.deps.permissions.list(cwd)),
      permissionMode: mode,
      // Needed for the Full preset and for switching to bypassPermissions mid-session.
      allowDangerouslySkipPermissions: true,
      canUseTool,
      // Preset deny rules. A hook runs in every mode and beats allow rules, and it follows mid-session changes.
      hooks: { PreToolUse: [{ hooks: [denyHook] }] },
      env: this.deps.getEnv(),
      pathToClaudeCodeExecutable: this.deps.executablePath(),
      abortController: abort,
      ...(resume ? { resume } : {})
    }
  }

  /** `worktree` is for new sessions; a resumed one returns to the worktree stored with it. */
  open(cwd: string, resumeSessionId?: string, worktree?: WorktreeRef): string {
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
    const wt = resumeSessionId ? this.deps.index.get(resumeSessionId)?.worktree : worktree
    if (wt && !this.deps.pathExists(wt.path)) {
      const gone = `This session ran in the worktree of ${wt.branch}, which no longer exists: ${wt.path}`
      if (!resumeSessionId) throw new Error(gone)
      return this.openHistoryOnly(`${gone}. Its history is read-only.`)
    }
    const dir = wt?.path ?? cwd
    const abort = new AbortController()
    const queue = new AsyncQueue<SDKUserMessage>()
    const preset = this.deps.permissions.preset(cwd)
    // The tab is built first so canUseTool can reach it; `query` is assigned right after.
    const tab = {
      id: randomUUID(),
      cwd,
      dir,
      ...(wt ? { worktree: wt } : {}),
      queue,
      abort,
      status: 'starting',
      sessionId: resumeSessionId ?? null,
      title: resumeSessionId ? (this.deps.index.get(resumeSessionId)?.title ?? null) : null,
      firstPrompt: resumeSessionId ? (this.deps.index.get(resumeSessionId)?.firstPrompt ?? null) : null,
      closed: false,
      mode: PRESETS[preset].mode,
      preset,
      overridden: false,
      addedRule: false,
      pending: new Map()
    } as Tab
    tab.query = this.deps.queryFn({
      prompt: queue,
      options: this.buildOptions(
        cwd,
        dir,
        abort,
        (name, input, o) => this.askPermission(tab, name, input, o),
        tab.mode,
        async (input) => this.checkPreset(tab, input),
        resumeSessionId
      )
    })
    this.tabs.set(tab.id, tab)
    this.deps.onOpen?.(tab.id, cwd, dir)
    this.setStatus(tab, 'starting')
    this.emit(tab, { kind: 'mode', mode: tab.mode })
    this.emitPreset(tab)
    void this.pump(tab)
    void this.handshake(tab)
    return tab.id
  }

  /** A dead tab that only shows a transcript: no `query()` runs, so there is nothing to track or tear down. */
  private openHistoryOnly(reason: string): string {
    const tabId = randomUUID()
    this.deps.emit({ kind: 'status', status: 'closed', error: reason, tabId })
    return tabId
  }

  send(tabId: string, text: string): void {
    const tab = this.need(tabId)
    const trimmed = text.trim()
    if (!trimmed) return
    tab.title ??= trimmed.replace(/\s+/g, ' ').slice(0, TITLE_MAX)
    tab.firstPrompt ??= trimmed.replace(/\s+/g, ' ').slice(0, FIRST_PROMPT_MAX)
    this.emit(tab, { kind: 'user', id: randomUUID(), text: trimmed })
    tab.interrupted = false
    this.setStatus(tab, 'running')
    tab.queue.push({
      type: 'user',
      message: { role: 'user', content: trimmed },
      parent_tool_use_id: null
    })
  }

  async interrupt(tabId: string): Promise<void> {
    const tab = this.need(tabId)
    if (tab.status === 'running') tab.interrupted = true
    await tab.query.interrupt()
  }

  async setModel(tabId: string, model: string): Promise<void> {
    await this.need(tabId).query.setModel(model)
    this.emit(this.need(tabId), { kind: 'notice', text: `Model set to ${model}` })
  }

  async setPermissionMode(tabId: string, mode: PermissionModeId): Promise<void> {
    const tab = this.need(tabId)
    await tab.query.setPermissionMode(mode)
    tab.overridden = mode !== PRESETS[tab.preset].mode
    this.applyMode(tab, mode)
  }

  /** Override the preset for this session. Resets "Custom"; "Always allow" rules still apply. */
  async setPreset(tabId: string, preset: PresetId): Promise<void> {
    const tab = this.need(tabId)
    const before = { preset: tab.preset, overridden: tab.overridden }
    // A preset with deny rules holds from now, not only once the mode call returns.
    if (PRESETS[preset].onlyTools) {
      Object.assign(tab, { preset, overridden: false })
      this.denyBlockedPending(tab)
    }
    try {
      await tab.query.setPermissionMode(PRESETS[preset].mode)
    } catch (e) {
      Object.assign(tab, before)
      throw e
    }
    tab.preset = preset
    tab.overridden = false
    tab.addedRule = false
    this.applyMode(tab, PRESETS[preset].mode)
  }

  private applyMode(tab: Tab, mode: PermissionModeId): void {
    tab.mode = mode
    this.denyBlockedPending(tab)
    this.emit(tab, { kind: 'mode', mode })
    this.emitPreset(tab)
  }

  /** Prompts opened before the deny rules took hold already passed the hook, so they are denied here. */
  private denyBlockedPending(tab: Tab): void {
    for (const p of [...tab.pending.values()]) {
      if (presetDenies(tab.preset, tab.overridden, p.toolName)) p.resolve({ behavior: 'deny', message: this.denyReason(tab) })
    }
  }

  private denyReason(tab: Tab): string {
    return `The ${PRESETS[tab.preset].label} preset allows only read-only tools.`
  }

  private emitPreset(tab: Tab): void {
    const custom = isCustom(tab.preset, tab.mode, tab.addedRule, tab.overridden)
    this.emit(tab, { kind: 'preset', preset: tab.preset, custom })
  }

  private checkPreset(tab: Tab, input: HookInput): HookJSONOutput {
    if (input.hook_event_name !== 'PreToolUse' || !presetDenies(tab.preset, tab.overridden, input.tool_name)) return {}
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: this.denyReason(tab)
      }
    }
  }

  respondPermission(tabId: string, requestId: string, decision: PermissionDecision): void {
    const tab = this.need(tabId)
    const p = tab.pending.get(requestId)
    if (!p) return
    tab.pending.delete(requestId)
    this.emit(tab, { kind: 'permission_resolved', requestId })
    if (decision === 'deny') {
      p.resolve({ behavior: 'deny', message: 'The user denied this action.' })
      return
    }
    if (decision === 'always' && p.rules.length) {
      this.deps.permissions.add(tab.cwd, p.rules)
      tab.addedRule = true
      this.emitPreset(tab)
      p.resolve({ behavior: 'allow', updatedPermissions: p.updates })
    } else {
      p.resolve({ behavior: 'allow' })
    }
  }

  /** `canUseTool`: stored always-allow rules first, then ask the HUD and wait for the answer. */
  private askPermission(
    tab: Tab,
    toolName: string,
    input: Record<string, unknown>,
    o: Parameters<CanUseTool>[2]
  ): Promise<PermissionResult> {
    if (this.deps.permissions.list(tab.cwd).some((r) => ruleMatches(r, toolName, input, tab.dir))) {
      return Promise.resolve({ behavior: 'allow' })
    }
    const requestId = randomUUID()
    const rules = rulesForAlwaysAllow(toolName, input, o.suggestions)
    return new Promise<PermissionResult>((resolve) => {
      const done = (r: PermissionResult): void => {
        if (tab.pending.delete(requestId)) this.emit(tab, { kind: 'permission_resolved', requestId })
        resolve(r)
      }
      tab.pending.set(requestId, { toolName, resolve: done, rules, updates: sessionAllowUpdate(rules) })
      o.signal.addEventListener('abort', () => done({ behavior: 'deny', message: 'Cancelled.' }), { once: true })
      this.emit(tab, {
        kind: 'permission_request',
        requestId,
        toolName,
        input: pretty(input),
        ...(o.title ? { title: o.title } : {}),
        ...(o.decisionReason ? { reason: o.decisionReason } : {}),
        canAlwaysAllow: rules.length > 0
      })
    })
  }

  close(tabId: string): void {
    const tab = this.tabs.get(tabId)
    if (!tab) return
    this.tabs.delete(tabId)
    tab.closed = true
    this.deps.onClose?.(tabId)
    for (const p of [...tab.pending.values()]) p.resolve({ behavior: 'deny', message: 'The tab was closed.' })
    tab.pending.clear()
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

  /** Phase 39: the experimental `usage` call on any open tab (feature-detected). Rejects when none is open. */
  async readUsage(): Promise<unknown> {
    const tabs = [...this.tabs.values()].filter((t) => !t.closed)
    const tab = tabs.find((t) => t.status === 'idle') ?? tabs[0]
    if (!tab) throw new Error('No open session')
    const fn = (tab.query as unknown as Record<string, unknown>)['usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET']
    if (typeof fn !== 'function') throw new Error('usage call missing in this SDK')
    return await (fn as (o: { skipBehaviors: boolean }) => Promise<unknown>).call(tab.query, { skipBehaviors: true })
  }

  /** Is an open tab working in this folder? */
  isDirOpen(path: string): boolean {
    return [...this.tabs.values()].some((t) => t.dir.toLowerCase() === path.toLowerCase())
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
      ...(tab.firstPrompt ? { firstPrompt: tab.firstPrompt } : {}),
      lastUsed: (this.deps.now ?? Date.now)(),
      ...(tab.worktree ? { worktree: tab.worktree } : {})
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
    if (m.type === 'system' && m.subtype === 'status' && m.permissionMode && m.permissionMode !== tab.mode) {
      // The CLI changed the mode itself (e.g. plan → default after the plan is approved).
      this.applyMode(tab, m.permissionMode)
      return
    }
    if (m.type === 'rate_limit_event') {
      this.deps.onRateLimit?.(m.rate_limit_info)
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
      const out = classifyResult({ subtype: m.subtype, isError: Boolean(m.is_error), result: 'result' in m ? m.result : undefined }, tab.interrupted === true)
      tab.interrupted = false
      if (out.kind === 'stopped') this.emit(tab, { kind: 'notice', text: 'Stopped' })
      this.emit(tab, {
        kind: 'result',
        costUsd: m.total_cost_usd,
        isError: out.kind === 'failed',
        ...(out.kind === 'failed' ? { error: out.error } : {})
      })
      if (tab.sessionId) this.deps.onUsage?.({ sessionId: tab.sessionId, project: tab.cwd, models: modelsFromSdk(m.modelUsage) })
      this.touchIndex(tab)
      this.setStatus(tab, 'idle')
      this.deps.onTurnEnd?.()
    }
  }
}
