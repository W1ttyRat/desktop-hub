import { describe, expect, it, vi } from 'vitest'
import type { Query, SDKMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { SessionEvent, SessionIndexEntry } from '@shared/ipc'
import { SessionManager } from './sessionManager'
import { AsyncQueue } from './asyncQueue'

/** A fake query(): consumes the prompt stream and answers each user message with text, a tool call and a result. */
function fakeQuery() {
  const out = new AsyncQueue<SDKMessage>()
  const calls = { interrupt: vi.fn(async () => undefined), setModel: vi.fn(async () => undefined), close: vi.fn() }
  let options: unknown
  const queryFn = ({ prompt, options: o }: { prompt: AsyncIterable<SDKUserMessage>; options: unknown }): Query => {
    options = o
    out.push({ type: 'system', subtype: 'init', session_id: 'sess-1', model: 'sonnet' } as unknown as SDKMessage)
    void (async () => {
      for await (const _m of prompt) {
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
  return { queryFn, calls, options: () => options as Record<string, unknown> }
}

function setup(over: { exists?: boolean; known?: SessionIndexEntry } = {}) {
  const events: SessionEvent[] = []
  const stored: SessionIndexEntry[] = over.known ? [over.known] : []
  const fq = fakeQuery()
  const mgr = new SessionManager({
    queryFn: fq.queryFn as never,
    getEnv: () => ({ PATH: 'x' }),
    executablePath: () => 'claude.exe',
    emit: (e) => events.push(e),
    index: {
      list: () => stored,
      get: (id) => stored.find((s) => s.sessionId === id),
      upsert: (e) => {
        const i = stored.findIndex((s) => s.sessionId === e.sessionId)
        if (i >= 0) stored[i] = e
        else stored.push(e)
      }
    },
    pathExists: () => over.exists ?? true,
    now: () => 1000
  })
  return { mgr, events, stored, fq }
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 20))

describe('SessionManager', () => {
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
    expect(stored[0]).toMatchObject({ sessionId: 'sess-1', cwd: 'C:\\proj', title: 'read the file', lastUsed: 1000 })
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
