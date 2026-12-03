// The app's own git calls must not run a repo's core.fsmonitor or textconv commands.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readGitInfo } from '../projects/gitInfo'
import { diff, stagedDiff, status } from './gitRun'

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

describe('textconv', () => {
  it('is not run by diffs', async () => {
    writeFileSync(join(dir, '.gitattributes'), 'f diff=y\n')
    g('config', 'diff.y.textconv', 'touch textconv-marker #')
    writeFileSync(join(dir, 'f'), 'a\n')
    g('add', 'f')
    writeFileSync(join(dir, 'f'), 'bb\n')
    expect(await diff(dir, 'f', false)).toContain('+bb')
    expect(await diff(dir, 'f', true)).toContain('+a')
    expect((await stagedDiff(dir)).diff).toContain('+a')
    expect(existsSync(join(dir, 'textconv-marker'))).toBe(false)
  })
})
