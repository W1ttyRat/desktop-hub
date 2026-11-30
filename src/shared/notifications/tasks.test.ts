import { describe, expect, it } from 'vitest'
import {
  DEFAULT_NOTIFY, describePermission, describeText, describeTool, inQuietHours, sanitizeNotify, shouldToast,
  summarize, summaryLine, toastFor, toastText, type Task
} from './tasks'

const task = (o: Partial<Task>): Task => ({
  id: 't', kind: 'session', path: 'C:\\p\\app', name: 'app', state: 'idle', summary: '', permission: null, since: 0, ...o
})

describe('describeTool', () => {
  it('writes a short present-tense line per tool', () => {
    expect(describeTool('Edit', JSON.stringify({ file_path: 'C:\\x\\src\\app.ts' }))).toBe('Editing app.ts')
    expect(describeTool('Bash', JSON.stringify({ command: 'npm test' }))).toBe('Running npm test')
    expect(describeTool('Read', JSON.stringify({ file_path: '/a/b/c.md' }))).toBe('Reading c.md')
    expect(describeTool('Grep', JSON.stringify({ pattern: 'foo' }))).toBe('Searching foo')
    expect(describeTool('mcp__x__y', '{}')).toBe('Using mcp__x__y')
  })
  it('survives truncated JSON', () => {
    expect(describeTool('Edit', '{"file_path": "C:\\\\x\\\\a.ts", "old_str…\n… (truncated)')).toBe('Editing a file')
  })
  it('permission label falls back to the tool name', () => {
    expect(describePermission('Bash', JSON.stringify({ command: 'ls' }))).toBe('Running ls')
    expect(describePermission('CustomTool', '{}')).toBe('CustomTool')
  })
  it('text summary is the first non-empty line, clipped', () => {
    expect(describeText('\n\nHello there\nsecond')).toBe('Hello there')
    expect(describeText('x'.repeat(200)).length).toBeLessThanOrEqual(70)
  })
})

describe('summaries', () => {
  it('counts states and ignores idle', () => {
    const s = summarize([task({ state: 'running' }), task({ state: 'waiting' }), task({ state: 'idle' }), task({ state: 'failed' })])
    expect(s).toEqual({ running: 1, waiting: 1, failed: 1, done: 0 })
    expect(summaryLine(s)).toBe('1 waiting for you, 1 running, 1 failed')
    expect(summaryLine({ running: 0, waiting: 0, failed: 0, done: 2 })).toBe('')
  })
})

describe('quiet hours', () => {
  const q = { enabled: true, from: '22:00', to: '08:00' }
  it('wraps past midnight', () => {
    expect(inQuietHours(q, 23 * 60)).toBe(true)
    expect(inQuietHours(q, 7 * 60 + 59)).toBe(true)
    expect(inQuietHours(q, 8 * 60)).toBe(false)
    expect(inQuietHours(q, 12 * 60)).toBe(false)
  })
  it('handles same-day windows, empty windows and disabled', () => {
    expect(inQuietHours({ enabled: true, from: '09:00', to: '17:00' }, 10 * 60)).toBe(true)
    expect(inQuietHours({ enabled: true, from: '09:00', to: '17:00' }, 18 * 60)).toBe(false)
    expect(inQuietHours({ enabled: true, from: '09:00', to: '09:00' }, 9 * 60)).toBe(false)
    expect(inQuietHours({ ...q, enabled: false }, 23 * 60)).toBe(false)
  })
})

describe('notify settings', () => {
  it('sanitizes junk to defaults', () => {
    expect(sanitizeNotify(null)).toEqual(DEFAULT_NOTIFY)
    expect(sanitizeNotify({ permission: 'yes', quiet: { from: '25:99', enabled: true } }).quiet).toEqual({ enabled: true, from: '22:00', to: '08:00' })
    expect(sanitizeNotify({ finished: false }).finished).toBe(false)
  })
  it('shouldToast honours master switch, per-event switch and quiet hours', () => {
    expect(shouldToast(DEFAULT_NOTIFY, 'permission', 600)).toBe(true)
    expect(shouldToast({ ...DEFAULT_NOTIFY, enabled: false }, 'permission', 600)).toBe(false)
    expect(shouldToast({ ...DEFAULT_NOTIFY, finished: false }, 'finished', 600)).toBe(false)
    expect(shouldToast({ ...DEFAULT_NOTIFY, quiet: { enabled: true, from: '22:00', to: '08:00' } }, 'failed', 23 * 60)).toBe(false)
  })
})

describe('toastFor', () => {
  const perm = (id: string): Task => task({ state: 'waiting', permission: { requestId: id, toolName: 'Bash', label: 'Running ls' } })
  it('toasts a new permission request once, again for the next one', () => {
    expect(toastFor(task({ state: 'running' }), perm('1'))).toBe('permission')
    expect(toastFor(perm('1'), perm('1'))).toBeNull()
    expect(toastFor(perm('1'), perm('2'))).toBe('permission')
  })
  it('toasts finish only after work, and always failures', () => {
    expect(toastFor(task({ state: 'running' }), task({ state: 'done' }))).toBe('finished')
    expect(toastFor(task({ state: 'idle' }), task({ state: 'done' }))).toBeNull()
    expect(toastFor(task({ state: 'running' }), task({ state: 'failed' }))).toBe('failed')
    expect(toastFor(undefined, task({ state: 'running' }))).toBeNull()
  })
  it('toast text names the project', () => {
    expect(toastText('permission', perm('1')).title).toBe('app needs you')
    expect(toastText('failed', task({ kind: 'script', summary: 'build exited with code 1' })).title).toContain('failed')
  })
})
