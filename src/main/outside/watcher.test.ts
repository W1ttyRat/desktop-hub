// Tests following new and growing session logs in a temp folder.
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { LogRecord } from './parser'
import { FOLLOWED_LOG, LogWatcher } from './watcher'

const NAME = '01234567-89ab-cdef-0123-456789abcdef.jsonl'
let root: string
let seen: LogRecord[]
let watcher: LogWatcher

const line = (content: string, at = Date.now()): string =>
  `${JSON.stringify({ type: 'user', message: { content }, sessionId: content, cwd: 'C:\\p', timestamp: new Date(at).toISOString() })}\n`
const ids = (): string[] => seen.map((r) => r.sessionId)

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'hub-watch-'))
  mkdirSync(join(root, 'proj'))
  seen = []
  watcher = new LogWatcher(root, (r) => seen.push(r))
})

afterEach(() => {
  watcher.stop()
  rmSync(root, { recursive: true, force: true })
})

describe('LogWatcher', () => {
  it('follows session logs and their subagent logs only', () => {
    const session = NAME.replace('.jsonl', '')
    expect(FOLLOWED_LOG.test(`proj\\${NAME}`)).toBe(true)
    expect(FOLLOWED_LOG.test(`proj\\${session}\\subagents\\agent-a1b2.jsonl`)).toBe(true)
    expect(FOLLOWED_LOG.test(`proj\\${session}\\tool-results\\agent-a1b2.jsonl`)).toBe(false)
    expect(FOLLOWED_LOG.test('proj\\notes.jsonl')).toBe(false)
  })

  it('passes on new lines once, waiting for a half-written line to end', () => {
    watcher.start()
    const file = join(root, 'proj', NAME)
    const second = line('two')
    writeFileSync(file, line('one') + second.slice(0, 20))
    watcher.read(file)
    expect(ids()).toEqual(['one'])
    appendFileSync(file, second.slice(20))
    watcher.read(file)
    watcher.read(file)
    expect(ids()).toEqual(['one', 'two'])
  })

  it('skips lines written before it started', () => {
    const file = join(root, 'proj', NAME)
    writeFileSync(file, line('old', Date.now() - 60_000))
    watcher.start()
    appendFileSync(file, line('new'))
    watcher.read(file)
    expect(ids()).toEqual(['new'])
  })

  it('notices a subagent log by itself', async () => {
    const dir = join(root, 'proj', NAME.replace('.jsonl', ''), 'subagents')
    mkdirSync(dir, { recursive: true })
    watcher.start()
    writeFileSync(join(dir, 'agent-a1b2.jsonl'), line('sub'))
    await expect.poll(() => (watcher.poll(), ids()), { timeout: 5000 }).toEqual(['sub'])
  })

  it('notices appends by itself', async () => {
    watcher.start()
    writeFileSync(join(root, 'proj', NAME), line('auto'))
    await expect.poll(() => (watcher.poll(), ids()), { timeout: 5000 }).toEqual(['auto'])
  })
})
