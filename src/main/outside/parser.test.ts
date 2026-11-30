// Tests turning session log lines into the signals the hub reacts to.
import { describe, expect, it } from 'vitest'
import { parseLogLine } from './parser'

const line = (type: 'user' | 'assistant', message: object, extra: object = {}): string =>
  JSON.stringify({
    type, message, sessionId: 's1', cwd: 'C:\\p', timestamp: '2026-11-30T10:00:00.000Z', entrypoint: 'cli', ...extra
  })
const kinds = (raw: string): string[] => parseLogLine(raw)?.signals.map((s) => s.kind) ?? []

describe('parseLogLine', () => {
  it('reads a typed prompt with its session facts', () => {
    expect(parseLogLine(line('user', { content: 'fix it' }))).toEqual({
      sessionId: 's1', cwd: 'C:\\p', time: Date.parse('2026-11-30T10:00:00.000Z'), entrypoint: 'cli',
      sidechain: false, signals: [{ kind: 'prompt' }]
    })
  })

  it('tells tool results and interrupts from prompts', () => {
    expect(kinds(line('user', { content: [{ type: 'tool_result', content: 'x', is_error: true }] }))).toEqual(['tool_result'])
    expect(kinds(line('user', { content: [{ type: 'text', text: '[Request interrupted by user]' }] }))).toEqual(['interrupted'])
  })

  it('reports tool use with its input', () => {
    const r = parseLogLine(line('assistant', {
      content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'npm test' } }], stop_reason: 'tool_use'
    }))
    expect(r?.signals).toEqual([{ kind: 'tool', id: 't1', name: 'Bash', input: '{"command":"npm test"}' }])
  })

  it('ends the turn on the text line only, since every block line repeats the stop reason', () => {
    expect(kinds(line('assistant', { content: [{ type: 'thinking', thinking: 'hm' }], stop_reason: 'end_turn' }))).toEqual([])
    expect(kinds(line('assistant', { content: [{ type: 'text', text: 'Done.' }], stop_reason: 'end_turn' }))).toEqual(['text', 'finish'])
  })

  it('reports an API error', () => {
    const raw = line('assistant', { content: [{ type: 'text', text: 'API Error: 529' }] }, { isApiErrorMessage: true })
    expect(parseLogLine(raw)?.signals).toEqual([{ kind: 'error', error: 'API Error: 529' }])
  })

  it("keeps only a subagent's tool calls and results", () => {
    const side = { isSidechain: true }
    expect(kinds(line('user', { content: [{ type: 'tool_result', content: 'x' }] }, side))).toEqual(['tool_result'])
    expect(parseLogLine(line('user', { content: 'task for the subagent' }, side))).toBeNull()
    expect(parseLogLine(line('user', { content: '[Request interrupted by user]' }, side))).toBeNull()
    expect(kinds(line('assistant', {
      content: [{ type: 'text', text: 'Done.' }, { type: 'tool_use', id: 't2', name: 'Bash', input: {} }], stop_reason: 'end_turn'
    }, side))).toEqual(['tool'])
    const apiError = { content: [{ type: 'text', text: 'API Error' }] }
    expect(parseLogLine(line('assistant', apiError, { ...side, isApiErrorMessage: true }))).toBeNull()
  })

  it('ignores meta lines, local commands, other record types and junk', () => {
    expect(parseLogLine(line('user', { content: 'x' }, { isMeta: true }))).toBeNull()
    expect(parseLogLine(line('user', { content: 'x' }, { isCompactSummary: true }))).toBeNull()
    expect(parseLogLine(line('user', { content: '<command-name>/clear</command-name>' }))).toBeNull()
    expect(parseLogLine(JSON.stringify({ type: 'attachment', sessionId: 's1' }))).toBeNull()
    expect(parseLogLine('{"type":"user",')).toBeNull()
  })
})
