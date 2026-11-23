import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PHONE, normalizeServer, phoneBlock, PhoneThrottle, reportMessage, sanitizePhone, scrubError, safeLine, taskMessage, validTopic
} from './phone'
import type { Task } from './tasks'

const task = (o: Partial<Task> = {}): Task => ({
  id: 't1', kind: 'session', path: 'C:\\x\\proj', name: 'proj', state: 'done', summary: 'Edited C:\\secret\\file.ts and sk-ant-abc123', permission: null, since: 1, ...o
})

describe('sanitizePhone', () => {
  it('defaults to off', () => expect(sanitizePhone(undefined)).toEqual(DEFAULT_PHONE))
  it('keeps valid values, rejects bad server', () => {
    const s = sanitizePhone({ enabled: true, server: 'http://evil.example', minGapSec: 99999, events: { failed: false } })
    expect(s.enabled).toBe(true)
    expect(s.server).toBe('https://ntfy.sh')
    expect(s.minGapSec).toBe(3600)
    expect(s.events.failed).toBe(false)
    expect(s.events.permission).toBe(true)
  })
  it('server rules', () => {
    expect(normalizeServer('https://ntfy.example.com/')).toBe('https://ntfy.example.com')
    expect(normalizeServer('http://localhost:8080')).toBe('http://localhost:8080')
    expect(normalizeServer('https://u:p@x.com')).toBeNull()
    expect(normalizeServer('ftp://x.com')).toBeNull()
  })
  it('topic validation', () => {
    expect(validTopic('hub-7f3k9x2m4q')).toBe(true)
    expect(validTopic('a b')).toBe(false)
    expect(validTopic('abc')).toBe(false)
  })
})

describe('phoneBlock', () => {
  const on = { ...DEFAULT_PHONE, enabled: true }
  it('master off', () => expect(phoneBlock(DEFAULT_PHONE, 'failed', 600, true)).toBe('disabled'))
  it('per-event switch', () => expect(phoneBlock(on, 'briefing', 600, true)).toBe('switch'))
  it('quiet hours wrap midnight', () => {
    const q = { ...on, quiet: { enabled: true, from: '22:00', to: '08:00' } }
    expect(phoneBlock(q, 'failed', 23 * 60, true)).toBe('quiet')
    expect(phoneBlock(q, 'failed', 12 * 60, true)).toBeNull()
  })
  it('only when away', () => {
    expect(phoneBlock(on, 'failed', 600, false)).toBe('present')
    expect(phoneBlock({ ...on, onlyWhenAway: false }, 'failed', 600, false)).toBeNull()
  })
})

describe('messages', () => {
  it('strips paths and keys, clips', () => {
    const m = taskMessage('finished', task(), false)
    expect(m.body).not.toMatch(/secret|sk-ant/)
    expect(safeLine('x'.repeat(200)).length).toBeLessThanOrEqual(80)
  })
  it('hideNames removes project name and summary', () => {
    const m = taskMessage('failed', task({ name: 'my-secret-project', summary: 'boom' }), true)
    expect(JSON.stringify(m)).not.toMatch(/my-secret-project|boom/)
    expect(taskMessage('permission', task({ name: 'my-secret-project' }), true).title).not.toMatch(/my-secret/)
  })
  it('permission is high priority', () => {
    const m = taskMessage('permission', task({ state: 'waiting', permission: { requestId: 'r', toolName: 'Bash', label: 'Bash: rm -rf C:\\x' } }), false)
    expect(m.priority).toBe(5)
    expect(m.body).toBe('Allow Bash?')
  })
  it('report message', () => {
    expect(reportMessage('report', '3 things', true).body).not.toMatch(/3 things/)
    expect(reportMessage('briefing', '2 commits', false).body).toBe('2 commits')
  })
})

describe('PhoneThrottle', () => {
  it('dedupes by key and enforces the gap, permission skips the gap', () => {
    const t = new PhoneThrottle()
    expect(t.allow('a', 'finished', 30, 0)).toBe(true)
    expect(t.allow('a', 'finished', 30, 60_000)).toBe(false)
    expect(t.allow('b', 'finished', 30, 10_000)).toBe(false)
    expect(t.allow('c', 'permission', 30, 10_000)).toBe(true)
    expect(t.allow('d', 'finished', 30, 70_000)).toBe(true)
  })
  it('forgets old keys', () => {
    const t = new PhoneThrottle(1000)
    expect(t.allow('a', 'failed', 0, 0)).toBe(true)
    expect(t.allow('a', 'failed', 0, 5000)).toBe(true)
  })
})

describe('scrubError', () => {
  it('removes topic and urls', () => {
    const m = scrubError(new Error('fetch failed https://ntfy.sh/hub-secret-topic1 hub-secret-topic1'), ['hub-secret-topic1'])
    expect(m).not.toMatch(/secret|ntfy/)
  })
})
