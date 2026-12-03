// The app's own git calls must not run a repo's core.fsmonitor command.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readGitInfo } from '../projects/gitInfo'
import { status } from './gitRun'

let dir = ''
const g = (...a: string[]): string => execFileSync('git', a, { cwd: dir, encoding: 'utf8' })

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'hub-fsmon-'))
  g('init', '-q', '-b', 'main')
  g('config', 'core.fsmonitor', 'touch marker #')
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('core.fsmonitor', () => {
  it('is not run by git info or status', async () => {
    expect((await readGitInfo(dir)).isRepo).toBe(true)
    expect((await status(dir)).branch).toBe('main')
    expect(existsSync(join(dir, 'marker'))).toBe(false)
  })
})
