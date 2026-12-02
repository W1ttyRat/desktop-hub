import { describe, expect, it, vi } from 'vitest'
import type { Query, SDKMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { SessionEvent, SessionIndexEntry } from '@shared/ipc'
import { SessionManager } from './sessionManager'
import { AsyncQueue } from './asyncQueue'
import { createPermissionStoreOn } from '../store/permissions'

/** A fake query(): consumes the prompt stream and answers each user message with text, a tool call and a result. */
function fakeQuery() {
  const calls = { interrupt: vi.fn(async () => undefined), setModel: vi.fn(async () => undefined), setPermissionMode: vi.fn(async () => undefined), close: vi.fn(), rewindFiles: vi.fn(async () => ({ canRewind: true }) as { canRewind: boolean; error?: string }) }
  let options: unknown
  const sent: SDKUserMessage[] = []
  const queryFn = ({ prompt, options: o }: { prompt: AsyncIterable<SDKUserMessage>; options: unknown }): Query => {
    // One stream per call: a rewind closes the old query and starts another.
    const out = new AsyncQueue<SDKMessage>()
    options = o
    out.push({ type: 'system', subtype: 'init', session_id: 'sess-1', model: 'sonnet' } as unknown as SDKMessage)
    void (async () => {
      for await (const m of prompt) {
        sent.push(m)
        out.push({
          type: 'assistant',
          uuid: 'a1',
          parent_tool_use_id: null,
          message: {
            content: [
              { type: 'text', text: 'hi there' },
              { type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'x' } }
            ]
          }
        } as unknown as SDKMessage)
        out.push({
          type: 'user',
          uuid: 'u1',
          parent_tool_use_id: null,
          message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'file text' }] }
        } as unknown as SDKMessage)
        out.push({
          type: 'result',
          subtype: 'success',
          is_error: false,
          result: 'ok',
          total_cost_usd: 0.0123
        } as unknown as SDKMessage)
      }
    })()
    const it = out[Symbol.asyncIterator]()
    return {
      [Symbol.asyncIterator]: () => it,
      next: () => it.next(),
      interrupt: calls.interrupt,
      setModel: calls.setModel,
      setPermissionMode: calls.setPermissionMode,
      rewindFiles: calls.rewindFiles,
      close: () => {
        calls.close()
        out.close()
      },
      initializationResult: async () => ({
        commands: [{ name: 'compact', description: 'd', argumentHint: '' }],
        models: [{ value: 'sonnet', displayName: 'Sonnet', description: '' }]
      })
    } as unknown as Query
  }
  return { queryFn, calls, sent, options: () => options as Record<string, unknown> }
}

function setup(over: { exists?: boolean | ((p: string) => boolean); known?: SessionIndexEntry; trusted?: boolean } = {}) {
  const events: SessionEvent[] = []
  const stored: SessionIndexEntry[] = over.known ? [over.known] : []
  const fq = fakeQuery()
  let rules: never = {} as never
  let presets: never = {} as never
  const permissions = createPermissionStoreOn(
    { get: () => rules, set: (v) => void (rules = v as never) },
    { get: () => presets, set: (v) => void (presets = v as never) }
  )
  const mgr = new SessionManager({
    queryFn: fq.queryFn as never,
    getEnv: () => ({ PATH: 'x' }),
    executablePath: () => 'claude.exe',
    emit: (e) => events.push(e),
    index: {
      all: () => [],
      list: () => stored,
      get: (id) => stored.find((s) => s.sessionId === id),
      upsert: (e) => {
        const i = stored.findIndex((s) => s.sessionId === e.sessionId)
        if (i >= 0) stored[i] = e
        else stored.push(e)
      }
    },
    permissions,
    history: async () => [{ uuid: 'first' }, { uuid: 'reply' }, { uuid: 'second' }],
    pathExists: (p) => (typeof over.exists === 'function' ? over.exists(p) : (over.exists ?? true)),
    isTrusted: () => over.trusted ?? true,
    now: () => 1000
  })
  return { mgr, events, stored, fq, permissions }
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 20))

/** Runs the preset's PreToolUse hook the way the SDK would; true = denied. */
async function denied(options: Record<string, unknown>, tool: string): Promise<boolean> {
  const hooks = options.hooks as { PreToolUse: { hooks: ((i: unknown) => Promise<unknown>)[] }[] }
  const out = await hooks.PreToolUse[0]!.hooks[0]!({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input: {} })
  return JSON.stringify(out).includes('"deny"')
}

describe('SessionManager', () => {
  it('sends each message with the id the renderer shows, and turns checkpoints on', async () => {
    const { mgr, fq, events } = setup()
    const tab = mgr.open('C:/proj')
    expect(fq.options().enableFileCheckpointing).toBe(true)
    await settle()
    mgr.send(tab, 'go')
    await settle()
    const shown = events.find((e) => e.kind === 'user')
    expect(fq.sent.at(-1)?.uuid).toBe(shown?.kind === 'user' ? shown.id : '')
    mgr.closeAll()
  })

  it('rewinding files only restores them and keeps the query', async () => {
    const { mgr, fq } = setup()
    const tab = mgr.open('C:/proj')
    await settle()
    await mgr.rewind(tab, 'second', 'files')
    expect(fq.calls.rewindFiles).toHaveBeenCalledWith('second')
    expect(fq.calls.close).not.toHaveBeenCalled()
    mgr.closeAll()
  })

  it('rewinding chat resumes the same session before the message and remembers the cut until a send', async () => {
    const { mgr, fq, events, stored } = setup()
    const tab = mgr.open('C:/proj')
    await settle()
    await mgr.rewind(tab, 'second', 'both')
    expect(fq.options()).toMatchObject({ resume: 'sess-1', resumeSessionAt: 'reply' })
    expect(events).toContainEqual({ kind: 'rewound', messageId: 'second', tabId: tab })
    expect(stored[0]).toMatchObject({ resumeAt: 'reply', resumeTail: 'second' })
    await settle()
    expect(events.filter((e) => e.kind === 'status').at(-1)).toMatchObject({ status: 'idle' })
    mgr.send(tab, 'again')
    await settle()
    expect(stored[0]?.resumeAt).toBeUndefined()
    mgr.closeAll()
  })

  it('rewinding past the first message starts a new session', async () => {
    const { mgr, fq } = setup()
    const tab = mgr.open('C:/proj')
    await settle()
    await mgr.rewind(tab, 'first', 'chat')
    expect(fq.calls.rewindFiles).not.toHaveBeenCalled()
    expect(fq.options().resume).toBeUndefined()
    expect(fq.options().resumeSessionAt).toBeUndefined()
    mgr.closeAll()
  })

  it('a resumed session applies a stored cut', () => {
    const { mgr, fq } = setup({ known: { sessionId: 's', cwd: 'C:/proj', title: 't', lastUsed: 1, resumeAt: 'reply' } })
    mgr.open('C:/proj', 's')
    expect(fq.options()).toMatchObject({ resume: 's', resumeSessionAt: 'reply' })
    mgr.closeAll()
  })

  it('keeps the chat when the files cannot be restored', async () => {
    const { mgr, fq } = setup()
    const tab = mgr.open('C:/proj')
    await settle()
    fq.calls.rewindFiles.mockResolvedValueOnce({ canRewind: false, error: 'No checkpoint' })
    await expect(mgr.rewind(tab, 'second', 'both')).rejects.toThrow('No checkpoint')
    expect(fq.calls.close).not.toHaveBeenCalled()
    mgr.closeAll()
  })

  it('starts in the project preset and lockdown denies edits and commands', async () => {
    const { mgr, fq, events, permissions } = setup()
    mgr.open('C:/proj')
    expect(fq.options().permissionMode).toBe('default')
    expect(await denied(fq.options(), 'Edit')).toBe(false)
    mgr.closeAll()
    permissions.setPreset('C:/proj', 'lockdown')
    mgr.open('C:/proj')
    expect(fq.options().permissionMode).toBe('plan')
    expect(await denied(fq.options(), 'Edit')).toBe(true)
    expect(await denied(fq.options(), 'Bash')).toBe(true)
    expect(await denied(fq.options(), 'Read')).toBe(false)
    expect(events).toContainEqual(expect.objectContaining({ kind: 'preset', preset: 'lockdown', custom: false }))
    mgr.closeAll()
  })

  it('a session override changes the mode and deny rules; a hand-picked mode shows as custom', async () => {
    const { mgr, fq, events } = setup()
    const tab = mgr.open('C:/proj')
    const last = (): unknown => events.filter((e) => e.kind === 'preset').at(-1)
    await mgr.setPreset(tab, 'lockdown')
    expect(fq.calls.setPermissionMode).toHaveBeenLastCalledWith('plan')
    expect(await denied(fq.options(), 'Write')).toBe(true)
    await mgr.setPermissionMode(tab, 'default')
    expect(last()).toMatchObject({ preset: 'lockdown', custom: true })
    expect(await denied(fq.options(), 'Write')).toBe(false)
    await mgr.setPreset(tab, 'trusted')
    expect(fq.calls.setPermissionMode).toHaveBeenLastCalledWith('acceptEdits')
    expect(last()).toMatchObject({ preset: 'trusted', custom: false })
    mgr.closeAll()
  })

  it('a worktree session runs in its folder, stays filed under the project and resumes there', async () => {
    const worktree = { path: 'C:/proj-worktrees/wt-1', branch: 'wt-1' }
    const { mgr, fq, stored } = setup()
    mgr.open('C:/proj', undefined, worktree)
    await settle()
    expect(fq.options().cwd).toBe(worktree.path)
    expect(stored[0]).toMatchObject({ cwd: 'C:/proj', worktree })
    expect(mgr.isDirOpen(worktree.path)).toBe(true)
    mgr.closeAll()
    mgr.open('C:/proj', 'sess-1')
    expect(fq.options().cwd).toBe(worktree.path)
    mgr.closeAll()
  })

  it('a resumed session whose worktree was removed opens as a closed, history-only tab', () => {
    const worktree = { path: 'C:/proj-worktrees/wt-1', branch: 'wt-1' }
    const known = { sessionId: 'sess-1', cwd: 'C:/proj', title: 't', lastUsed: 1, worktree }
    const { mgr, events, fq } = setup({ known, exists: (p) => p !== worktree.path })
    const tab = mgr.open('C:/proj', 'sess-1')
    expect(events).toEqual([{ kind: 'status', status: 'closed', error: expect.stringContaining('wt-1'), tabId: tab }])
    expect(fq.options()).toBeUndefined()
    expect(mgr.openCount).toBe(0)
  })

  it('an untrusted folder loads only user settings', () => {
    const { mgr, fq } = setup({ trusted: false })
    mgr.open('C:/proj')
    expect(fq.options().settingSources).toEqual(['user'])
    mgr.closeAll()
  })

  it('passes explicit options', () => {
    const { mgr, fq } = setup()
    mgr.open('C:\\proj')
    const o = fq.options()
    expect(o.cwd).toBe('C:\\proj')
    expect(o.settingSources).toEqual(['user', 'project', 'local'])
    expect(o.systemPrompt).toEqual({ type: 'preset', preset: 'claude_code' })
    expect(o.pathToClaudeCodeExecutable).toBe('claude.exe')
    expect(o.env).toEqual({ PATH: 'x' })
    expect(o.resume).toBeUndefined()
    mgr.closeAll()
  })

  it('streams a turn and indexes the session', async () => {
    const { mgr, events, stored } = setup()
    const tab = mgr.open('C:\\proj')
    await settle()
    expect(events.find((e) => e.kind === 'ready')).toMatchObject({ commands: [{ name: 'compact' }], models: [{ value: 'sonnet' }] })
    expect(events.find((e) => e.kind === 'init')).toMatchObject({ sessionId: 'sess-1' })
    mgr.send(tab, '  read the file  ')
    await settle()
    const kinds = events.map((e) => e.kind)
    expect(kinds).toEqual(expect.arrayContaining(['user', 'text', 'tool_use', 'tool_result', 'result']))
    expect(events.find((e) => e.kind === 'result')).toMatchObject({ costUsd: 0.0123, isError: false })
    const statuses = events.flatMap((e) => (e.kind === 'status' ? [e.status] : []))
    expect(statuses).toEqual(['starting', 'idle', 'running', 'idle'])
    expect(stored[0]).toMatchObject({ sessionId: 'sess-1', cwd: 'C:\\proj', title: 'read the file', firstPrompt: 'read the file', lastUsed: 1000 })
    mgr.closeAll()
  })

  it('forwards interrupt and setModel to the live query', async () => {
    const { mgr, fq } = setup()
    const tab = mgr.open('C:\\proj')
    await mgr.interrupt(tab)
    await mgr.setModel(tab, 'opus')
    expect(fq.calls.interrupt).toHaveBeenCalledOnce()
    expect(fq.calls.setModel).toHaveBeenCalledWith('opus')
    mgr.closeAll()
  })

  it('close tears the process down and silences the tab', async () => {
    const { mgr, events, fq } = setup()
    const tab = mgr.open('C:\\proj')
    await settle()
    mgr.close(tab)
    const before = events.length
    await settle()
    expect(fq.calls.close).toHaveBeenCalledOnce()
    expect(mgr.openCount).toBe(0)
    expect(events.length).toBe(before)
    expect(() => mgr.send(tab, 'x')).toThrow(/closed/)
  })

  describe('permissions', () => {
    type Can = (n: string, i: Record<string, unknown>, o: Record<string, unknown>) => Promise<{ behavior: string; updatedPermissions?: unknown[] }>
    const ask = (fq: ReturnType<typeof setup>['fq'], name: string, input: Record<string, unknown>, extra = {}) =>
      (fq.options().canUseTool as Can)(name, input, { signal: new AbortController().signal, ...extra })
    const reqs = (events: SessionEvent[]) => events.filter((e) => e.kind === 'permission_request')

    it('starts in default mode with canUseTool and the stored rules as allowedTools', () => {
      const { mgr, fq, permissions } = setup()
      permissions.add('C:\proj', [{ toolName: 'Bash', ruleContent: 'ls' }])
      mgr.open('C:\proj')
      const o = fq.options()
      expect(o.permissionMode).toBe('default')
      expect(o.allowedTools).toEqual(['Bash(ls)'])
      expect(o.canUseTool).toBeTypeOf('function')
      mgr.closeAll()
    })

    it('asks the HUD, then allows once', async () => {
      const { mgr, fq, events, permissions } = setup()
      const tab = mgr.open('C:\proj')
      const p = ask(fq, 'Edit', { file_path: 'a.txt' })
      await settle()
      const [r] = reqs(events) as Extract<SessionEvent, { kind: 'permission_request' }>[]
      expect(r).toMatchObject({ toolName: 'Edit', canAlwaysAllow: true })
      mgr.respondPermission(tab, r.requestId, 'allow')
      expect(await p).toEqual({ behavior: 'allow' })
      expect(events.at(-1)).toMatchObject({ kind: 'permission_resolved', requestId: r.requestId })
      expect(permissions.list('C:\proj')).toEqual([])
      mgr.closeAll()
    })

    describe('AskUserQuestion', () => {
      const qin = { questions: [{ question: 'Which?', header: 'H', multiSelect: false, options: [{ label: 'A', description: '' }, { label: 'B', description: '' }] }] }

      it('echoes the answers in updatedInput, never auto-allows, never offers always', async () => {
        const { mgr, fq, events, permissions } = setup()
        permissions.add('C:\proj', [{ toolName: 'AskUserQuestion' }])
        const tab = mgr.open('C:\proj')
        const p = ask(fq, 'AskUserQuestion', qin)
        await settle()
        const [r] = reqs(events) as Extract<SessionEvent, { kind: 'permission_request' }>[]
        expect(r).toMatchObject({ canAlwaysAllow: false })
        expect(r.questions).toHaveLength(1)
        expect(() => mgr.respondPermission(tab, r.requestId, 'allow')).toThrow()
        mgr.respondPermission(tab, r.requestId, 'allow', { answers: { 'Which?': 'B' } })
        expect(await p).toMatchObject({ behavior: 'allow', updatedInput: { answers: { 'Which?': 'B' } } })
        mgr.closeAll()
      })

      it('skip denies with a message', async () => {
        const { mgr, fq, events } = setup()
        const tab = mgr.open('C:\proj')
        const p = ask(fq, 'AskUserQuestion', qin)
        await settle()
        mgr.respondPermission(tab, (reqs(events)[0] as { requestId: string }).requestId, 'deny')
        expect(await p).toMatchObject({ behavior: 'deny', message: expect.stringContaining('skipped') })
        mgr.closeAll()
      })
    })

    it('deny returns a deny result', async () => {
      const { mgr, fq, events } = setup()
      const tab = mgr.open('C:\proj')
      const p = ask(fq, 'Edit', { file_path: 'a.txt' })
      await settle()
      mgr.respondPermission(tab, (reqs(events)[0] as { requestId: string }).requestId, 'deny')
      expect(await p).toMatchObject({ behavior: 'deny' })
      mgr.closeAll()
    })

    it('always allow stores the rule, applies in-session without a settings destination, and skips later prompts', async () => {
      const { mgr, fq, events, permissions } = setup()
      const tab = mgr.open('C:\proj')
      const suggestions = [
        { type: 'addRules', rules: [{ toolName: 'Edit' }], behavior: 'allow', destination: 'localSettings' },
        { type: 'setMode', mode: 'acceptEdits', destination: 'localSettings' }
      ]
      const p = ask(fq, 'Edit', { file_path: 'a.txt' }, { suggestions })
      await settle()
      mgr.respondPermission(tab, (reqs(events)[0] as { requestId: string }).requestId, 'always')
      const res = await p
      // a bare file rule stays hub-side (project-only); the SDK never sees it
      expect(res.updatedPermissions).toEqual([])
      expect(permissions.list('C:\proj')).toEqual([{ toolName: 'Edit' }])
      expect(await ask(fq, 'Edit', { file_path: 'b.txt' })).toEqual({ behavior: 'allow' })
      expect(reqs(events)).toHaveLength(1)
      mgr.closeAll()
    })

    it('switching to lockdown denies open prompts for blocked tools, before the mode call returns', async () => {
      const { mgr, fq, events } = setup()
      const tab = mgr.open('C:/proj')
      const edit = ask(fq, 'Edit', { file_path: 'a.txt' })
      await settle()
      const switching = mgr.setPreset(tab, 'lockdown')
      expect(await denied(fq.options(), 'Edit')).toBe(true)
      expect(await edit).toMatchObject({ behavior: 'deny' })
      await switching
      expect(events.filter((e) => e.kind === 'permission_resolved')).toHaveLength(1)
      mgr.closeAll()
    })

    it('a failed switch to lockdown keeps the old preset', async () => {
      const { mgr, fq } = setup()
      const tab = mgr.open('C:/proj')
      fq.calls.setPermissionMode.mockRejectedValueOnce(new Error('nope'))
      await expect(mgr.setPreset(tab, 'lockdown')).rejects.toThrow('nope')
      expect(await denied(fq.options(), 'Edit')).toBe(false)
      mgr.closeAll()
    })

    it('abort and tab close deny pending requests', async () => {
      const { mgr, fq, events } = setup()
      const tab = mgr.open('C:\proj')
      const ac = new AbortController()
      const p1 = (fq.options().canUseTool as Can)('Edit', {}, { signal: ac.signal })
      const p2 = ask(fq, 'Write', {})
      await settle()
      ac.abort()
      expect(await p1).toMatchObject({ behavior: 'deny' })
      mgr.close(tab)
      expect(await p2).toMatchObject({ behavior: 'deny' })
      expect(reqs(events)).toHaveLength(2)
    })

    it('setPermissionMode forwards to the query and emits the mode', async () => {
      const { mgr, fq, events } = setup()
      const tab = mgr.open('C:\proj')
      await mgr.setPermissionMode(tab, 'plan')
      expect(fq.calls.setPermissionMode).toHaveBeenCalledWith('plan')
      expect(events.filter((e) => e.kind === 'mode').at(-1)).toMatchObject({ mode: 'plan' })
      mgr.closeAll()
    })
  })

  it('closeAll closes every tab', () => {
    const { mgr } = setup()
    mgr.open('C:\\a')
    mgr.open('C:\\b')
    mgr.closeAll()
    expect(mgr.openCount).toBe(0)
  })

  it('resumes with the stored session id and same cwd', () => {
    const known = { sessionId: 'sess-1', cwd: 'C:\\proj', title: 't', lastUsed: 1 }
    const { mgr, fq } = setup({ known })
    mgr.open('C:\\proj', 'sess-1')
    expect(fq.options().resume).toBe('sess-1')
    mgr.closeAll()
  })

  it('explains when the folder moved or is gone', () => {
    const known = { sessionId: 'sess-1', cwd: 'C:\\old', title: 't', lastUsed: 1 }
    expect(() => setup({ known }).mgr.open('C:\\new', 'sess-1')).toThrow(/same folder/)
    expect(() => setup({ exists: false }).mgr.open('C:\\gone')).toThrow(/no longer exists/)
  })
})
