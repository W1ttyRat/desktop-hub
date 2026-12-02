import { randomUUID } from 'node:crypto'
import type { CanUseTool, HookCallback, HookInput, HookJSONOutput, Options, PermissionResult, Query, SDKMessage, SDKRateLimitInfo, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type {
  PermissionDecision,
  PermissionModeId,
  RewindPreview,
  RewindScope,
  SessionEvent,
  SessionEventBody,
  SessionStatus
} from '@shared/ipc'
import type { PermissionStore } from '../store/permissions'
import type { SessionIndex } from '../store/sessions'
import { AsyncQueue } from './asyncQueue'
import type { WorktreeRef } from '@shared/git/worktree'
import { isCustom, presetDenies, PRESETS, type PresetId } from '@shared/projects/permissionPresets'
import type { UsageNumbers } from '@shared/metrics/usage'
import { modelsFromSdk } from '@shared/metrics/usage'
import { mapMessageBody } from './mapMessage'
import { classifyResult } from './resultKind'
import { cutPoint } from './rewind'
import { toChatImage, userContent } from './userContent'
import { TurnChanges } from './turnChanges'
import type { ImageUpload } from '@shared/chat/images'
import { ASK_TOOL, PLAN_TOOL, parseQuestions, validAnswer, type AskQuestion, type QuestionAnswer } from '@shared/ipc/questions'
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
  /** The session's transcript chain, oldest first (to find where a rewound chat resumes). */
  history: (sessionId: string, dir: string) => Promise<{ uuid: string }[]>
  permissions: PermissionStore
  pathExists: (p: string) => boolean
  /** Folder trust: until true, a project's own `.claude/` settings (hooks, MCP servers) are not loaded. */
  isTrusted?: (cwd: string) => boolean
  now?: () => number
}

interface PendingPermission {
  toolName: string
  /** AskUserQuestion: the validated questions and the original input to echo back. */
  ask?: { questions: AskQuestion[]; input: Record<string, unknown> }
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
  /** The chat was rewound and nothing was sent since: a resume has to cut the transcript here. */
  resumeAt?: string
  /** The transcript's last entry at that rewind. */
  resumeTail?: string
  rewinding?: boolean
  /** Files the running turn changes, for the "Files changed" card. */
  changes: TurnChanges
  /** Picked in this tab; a restarted query gets it again. */
  model?: string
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
    resume?: string,
    resumeAt?: string
  ): Options {
    return {
      cwd: dir,
      settingSources: this.deps.isTrusted?.(cwd) === false ? ['user'] : ['user', 'project', 'local'],
      systemPrompt: { type: 'preset', preset: 'claude_code' },
      // Auto-approves only; does not restrict tools. This project's always-allow rules from the hub's store.
      // No bare 'Skill': it would auto-approve every skill call and shadow canUseTool.
      allowedTools: rulesToAllowedTools(this.deps.permissions.list(cwd)),
      permissionMode: mode,
      // Option previews arrive as Markdown, which the chat renders sanitized.
      toolConfig: { askUserQuestion: { previewFormat: 'markdown' } },
      // Needed for the Full preset and for switching to bypassPermissions mid-session.
      allowDangerouslySkipPermissions: true,
      canUseTool,
      // Preset deny rules. A hook runs in every mode and beats allow rules, and it follows mid-session changes.
      hooks: { PreToolUse: [{ hooks: [denyHook] }] },
      env: this.deps.getEnv(),
      pathToClaudeCodeExecutable: this.deps.executablePath(),
      abortController: abort,
      // Backs up files before Claude's file tools change them, for "Rewind to here".
      enableFileCheckpointing: true,
      ...(resume ? { resume } : {}),
      ...(resume && resumeAt ? { resumeSessionAt: resumeAt } : {})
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
    const preset = this.deps.permissions.preset(cwd)
    const saved = resumeSessionId ? this.deps.index.get(resumeSessionId) : undefined
    const resumeAt = saved?.resumeAt
    // The tab is built first so canUseTool can reach it; `startQuery` assigns the rest.
    const tab = {
      id: randomUUID(),
      cwd,
      dir,
      changes: new TurnChanges(dir),
      ...(wt ? { worktree: wt } : {}),
      ...(resumeAt ? { resumeAt, resumeTail: saved?.resumeTail } : {}),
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
    } as unknown as Tab
    this.startQuery(tab, resumeSessionId, resumeAt)
    this.tabs.set(tab.id, tab)
    this.deps.onOpen?.(tab.id, cwd, dir)
    this.setStatus(tab, 'starting')
    this.emit(tab, { kind: 'mode', mode: tab.mode })
    this.emitPreset(tab)
    void this.pump(tab, tab.query)
    void this.handshake(tab, tab.query)
    return tab.id
  }

  /** A fresh `query()` for the tab: when it opens, and again when its chat is rewound. */
  private startQuery(tab: Tab, resume?: string, resumeAt?: string): void {
    const abort = new AbortController()
    const queue = new AsyncQueue<SDKUserMessage>()
    const query = this.deps.queryFn({
      prompt: queue,
      options: this.buildOptions(
        tab.cwd,
        tab.dir,
        abort,
        (name, input, o) => this.askPermission(tab, name, input, o),
        tab.mode,
        async (input) => this.checkPreset(tab, input),
        resume,
        resumeAt
      )
    })
    Object.assign(tab, { abort, queue, query })
  }

  private stopQuery(tab: Tab): void {
    tab.queue.close()
    tab.abort.abort()
    try {
      tab.query.close()
    } catch {
      /* already closed */
    }
  }

  /** What restoring the files to the moment before `messageId` would change. */
  async rewindPreview(tabId: string, messageId: string): Promise<RewindPreview> {
    try {
      const r = await this.need(tabId).query.rewindFiles(messageId, { dryRun: true })
      return {
        canRewind: r.canRewind,
        files: r.filesChanged ?? [],
        insertions: r.insertions ?? 0,
        deletions: r.deletions ?? 0,
        ...(r.error ? { error: r.error } : {})
      }
    } catch (e) {
      return { canRewind: false, files: [], insertions: 0, deletions: 0, error: e instanceof Error ? e.message : String(e) }
    }
  }

  /**
   * Back to the moment before `messageId` was sent. The chat is cut by restarting the query at the entry before
   * it in the same session: a forked session would have no file checkpoints.
   */
  async rewind(tabId: string, messageId: string, scope: RewindScope): Promise<void> {
    const tab = this.need(tabId)
    if (tab.status !== 'idle' || tab.rewinding) throw new Error('Wait until Claude is idle before rewinding.')
    tab.rewinding = true
    try {
      const sessionId = tab.sessionId
      // Found before the files change, so a chat that can't be cut leaves everything as it was.
      let cut: string | null = null
      let tail: string | undefined
      if (scope !== 'files') {
        if (!sessionId) throw new Error('There is no conversation to rewind yet.')
        const chain = await this.deps.history(sessionId, tab.dir)
        cut = cutPoint(chain, messageId)
        tail = chain.at(-1)?.uuid
      }
      let restored = ''
      if (scope !== 'chat') {
        const r = await tab.query.rewindFiles(messageId)
        if (!r.canRewind) throw new Error(r.error ?? 'The files could not be restored.')
        restored = r.skippedLinks
          ? `Files restored, except ${r.skippedLinks} that are links or unreadable.`
          : 'Files restored.'
      }
      if (tab.closed) return
      if (scope !== 'files') {
        this.restartAt(tab, cut, tail)
        this.emit(tab, { kind: 'rewound', messageId })
      }
      if (restored) this.emit(tab, { kind: 'notice', text: restored })
      if (scope !== 'files') this.emit(tab, { kind: 'notice', text: 'Chat rewound.' })
    } finally {
      tab.rewinding = false
    }
  }

  /** Put one file of a "Files changed" card back as it was before that turn. */
  revertFile(tabId: string, changeId: string, path: string): void {
    const tab = this.need(tabId)
    if (tab.status !== 'idle') throw new Error('Wait until Claude is idle before reverting a file.')
    tab.changes.revert(changeId, path)
    this.emit(tab, { kind: 'reverted', id: changeId, path })
  }

  private restartAt(tab: Tab, cut: string | null, tail?: string): void {
    tab.changes.reset()
    const resume = cut ? tab.sessionId! : undefined
    this.stopQuery(tab)
    if (cut) {
      tab.resumeAt = cut
      tab.resumeTail = tail
    } else {
      // Nothing stays: a new session. The old one remains in the session list.
      delete tab.resumeAt
      delete tab.resumeTail
      Object.assign(tab, { sessionId: null, title: null, firstPrompt: null })
    }
    this.startQuery(tab, resume, cut ?? undefined)
    if (tab.model) void tab.query.setModel(tab.model).catch(() => undefined)
    this.touchIndex(tab)
    this.setStatus(tab, 'starting')
    void this.pump(tab, tab.query)
    void this.handshake(tab, tab.query)
  }

  /** A dead tab that only shows a transcript: no `query()` runs, so there is nothing to track or tear down. */
  private openHistoryOnly(reason: string): string {
    const tabId = randomUUID()
    this.deps.emit({ kind: 'status', status: 'closed', error: reason, tabId })
    return tabId
  }

  send(tabId: string, text: string, uploads: ImageUpload[] = []): void {
    const tab = this.need(tabId)
    const trimmed = text.trim()
    if (!trimmed && !uploads.length) return
    if (tab.rewinding) throw new Error('Wait for the rewind to finish.')
    delete tab.resumeAt
    delete tab.resumeTail
    const line = trimmed.replace(/\s+/g, ' ')
    tab.title ??= line.slice(0, TITLE_MAX) || 'Image'
    tab.firstPrompt ??= line.slice(0, FIRST_PROMPT_MAX) || null
    // Our own uuid on the message is its file checkpoint id, and its id in the transcript.
    const uuid = randomUUID()
    const images = uploads.map(toChatImage)
    this.emit(tab, { kind: 'user', id: uuid, text: trimmed, ...(images.length ? { images } : {}) })
    tab.interrupted = false
    this.setStatus(tab, 'running')
    tab.queue.push({
      type: 'user',
      uuid,
      message: { role: 'user', content: userContent(trimmed, images) },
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
    this.need(tabId).model = model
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
    if (input.hook_event_name !== 'PreToolUse') return {}
    if (!presetDenies(tab.preset, tab.overridden, input.tool_name)) {
      tab.changes.capture(input.tool_name, input.tool_input)
      return {}
    }
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: this.denyReason(tab)
      }
    }
  }

  respondPermission(tabId: string, requestId: string, decision: PermissionDecision, answer?: QuestionAnswer): void {
    const tab = this.need(tabId)
    const p = tab.pending.get(requestId)
    if (!p) return
    // An allow without valid answers (e.g. from a notification) cannot answer a question: treat it as a skip.
    const skip = decision === 'deny' || (p.ask !== undefined && !validAnswer(p.ask.questions, answer))
    tab.pending.delete(requestId)
    this.emit(tab, { kind: 'permission_resolved', requestId })
    if (skip) {
      p.resolve({
        behavior: 'deny',
        message: p.ask ? 'The user skipped the question without answering.' : 'The user denied this action.'
      })
      return
    }
    if (p.ask && answer) {
      // Never "always": a stored rule must not auto-allow this tool without answers.
      p.resolve({ behavior: 'allow', updatedInput: { ...p.ask.input, answers: answer.answers } })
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
    const isAsk = toolName === ASK_TOOL
    const questions = isAsk ? parseQuestions(input) : null
    if (isAsk && !questions) return Promise.resolve({ behavior: 'deny', message: 'The question was malformed.' })
    if (!isAsk && this.deps.permissions.list(tab.cwd).some((r) => ruleMatches(r, toolName, input, tab.dir))) {
      return Promise.resolve({ behavior: 'allow' })
    }
    const requestId = randomUUID()
    const rules = isAsk ? [] : rulesForAlwaysAllow(toolName, input, o.suggestions)
    const plan = toolName === PLAN_TOOL && typeof input.plan === 'string' ? input.plan : undefined
    return new Promise<PermissionResult>((resolve) => {
      const done = (r: PermissionResult): void => {
        if (tab.pending.delete(requestId)) this.emit(tab, { kind: 'permission_resolved', requestId })
        resolve(r)
      }
      tab.pending.set(requestId, {
        toolName,
        resolve: done,
        rules,
        updates: sessionAllowUpdate(rules),
        ...(questions ? { ask: { questions, input } } : {})
      })
      o.signal.addEventListener('abort', () => done({ behavior: 'deny', message: 'Cancelled.' }), { once: true })
      this.emit(tab, {
        kind: 'permission_request',
        requestId,
        toolName,
        input: pretty(input),
        ...(o.title ? { title: o.title } : {}),
        ...(o.decisionReason ? { reason: o.decisionReason } : {}),
        canAlwaysAllow: rules.length > 0,
        ...(questions ? { questions } : {}),
        ...(plan ? { plan } : {})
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
    this.stopQuery(tab)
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
      ...(tab.worktree ? { worktree: tab.worktree } : {}),
      ...(tab.resumeAt ? { resumeAt: tab.resumeAt, resumeTail: tab.resumeTail } : {})
    })
  }

  /** The control handshake answers before any user message: gives commands + models and marks the tab ready. */
  private async handshake(tab: Tab, query: Query): Promise<void> {
    try {
      const r = await query.initializationResult()
      if (tab.query !== query) return
      this.emit(tab, {
        kind: 'ready',
        commands: r.commands.map((c) => ({ name: c.name, description: c.description, argumentHint: c.argumentHint })),
        models: r.models.map((x) => ({ value: x.value, displayName: x.displayName }))
      })
      if (tab.status === 'starting') this.setStatus(tab, 'idle')
    } catch (e) {
      if (!tab.closed && tab.query === query) this.setStatus(tab, 'error', e instanceof Error ? e.message : String(e))
    }
  }

  /** Reads one query to its end; a query replaced by a rewind goes quiet. */
  private async pump(tab: Tab, query: Query): Promise<void> {
    try {
      for await (const m of query) {
        if (tab.closed || tab.query !== query) break
        await this.handle(tab, m)
      }
      if (!tab.closed && tab.query === query) this.setStatus(tab, 'closed')
    } catch (e) {
      if (!tab.closed && tab.query === query) this.setStatus(tab, 'error', e instanceof Error ? e.message : String(e))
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
      const changed = tab.changes.finish()
      if (changed) this.emit(tab, { kind: 'changes', ...changed })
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
