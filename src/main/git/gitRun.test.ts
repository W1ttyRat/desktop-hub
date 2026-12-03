import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { branches, diff, log, run, stashes, status } from './gitRun'

let dir = ''
const g = (...a: string[]): string => execFileSync('git', a, { cwd: dir, encoding: 'utf8' })

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'hub-git-'))
  g('init', '-q', '-b', 'main')
  g('config', 'user.email', 't@example.com')
  g('config', 'user.name', 'Tester')
  g('config', 'commit.gpgsign', 'false')
  writeFileSync(join(dir, 'a.txt'), 'one\n')
  g('add', '.')
  g('commit', '-q', '-m', 'first')
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('git actions on a temp repo', () => {
  it('status sees modified and untracked files; stage / unstage', async () => {
    writeFileSync(join(dir, 'a.txt'), 'one\ntwo\n')
    writeFileSync(join(dir, 'b.txt'), 'new\n')
    let st = await status(dir)
    expect(st.branch).toBe('main')
    expect(st.files.map((f) => [f.path, f.index, f.worktree])).toEqual([['a.txt', ' ', 'M'], ['b.txt', '?', '?']])
    expect(await diff(dir, 'a.txt', false)).toContain('+two')
    expect(await diff(dir, 'b.txt', false)).toContain('+new')

    expect((await run(dir, { type: 'stage', files: ['a.txt', 'b.txt'] })).ok).toBe(true)
    st = await status(dir)
    expect(st.files.map((f) => f.index)).toEqual(['M', 'A'])
    expect(await diff(dir, 'a.txt', true)).toContain('+two')
    expect((await run(dir, { type: 'unstage', files: ['b.txt'] })).ok).toBe(true)
    expect((await status(dir)).files.find((f) => f.path === 'b.txt')?.index).toBe('?')
  })

  it('commit, log, branch create / switch / delete', async () => {
    expect((await run(dir, { type: 'commit', message: '  ' })).ok).toBe(false)
    expect((await run(dir, { type: 'commit', message: 'second' })).ok).toBe(true)
    expect((await log(dir)).map((c) => c.subject)).toEqual(['second', 'first'])

    expect((await run(dir, { type: 'createBranch', name: 'feat/x' })).ok).toBe(true)
    expect((await branches(dir)).find((b) => b.current)?.name).toBe('feat/x')
    expect((await run(dir, { type: 'switchBranch', name: 'main' })).ok).toBe(true)
    expect((await run(dir, { type: 'deleteBranch', name: 'feat/x', force: true })).ok).toBe(true)
    expect((await branches(dir)).map((b) => b.name)).toEqual(['main'])
  })

  it('stash push / pop and discard', async () => {
    writeFileSync(join(dir, 'a.txt'), 'changed\n')
    expect((await run(dir, { type: 'stashPush', message: 'wip' })).ok).toBe(true)
    expect(await stashes(dir)).toEqual([{ ref: 'stash@{0}', message: expect.stringContaining('wip') }])
    expect((await status(dir)).files).toEqual([])
    expect((await run(dir, { type: 'stashPop', ref: 'stash@{0}' })).ok).toBe(true)
    expect((await status(dir)).files).toHaveLength(2) // a.txt + untracked b.txt
    expect((await run(dir, { type: 'discard', files: ['a.txt', 'b.txt'] })).ok).toBe(true)
    expect((await status(dir)).files.map((f) => f.path)).toEqual([])
  })

  it('unstage and discard handle both sides of a rename', async () => {
    const paths = async (): Promise<string[]> => (await status(dir)).files.map((f) => f.index + f.worktree + f.path)

    g('mv', 'a.txt', 'r.txt')
    expect((await run(dir, { type: 'unstage', files: ['r.txt'] })).ok).toBe(true)
    expect(await paths()).toEqual([' Da.txt', '??r.txt'])

    g('add', '-A')
    expect((await run(dir, { type: 'discard', files: ['r.txt'] })).ok).toBe(true)
    expect(await paths()).toEqual([])
    expect(existsSync(join(dir, 'a.txt'))).toBe(true)

    g('mv', 'a.txt', 'r.txt')
    writeFileSync(join(dir, 'a.txt'), 'keep me\n')
    expect((await run(dir, { type: 'discard', files: ['r.txt'] })).ok).toBe(false)
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('keep me\n')
    rmSync(join(dir, 'a.txt'))
    expect((await run(dir, { type: 'discard', files: ['r.txt'] })).ok).toBe(true)

    g('mv', 'a.txt', 'r.txt')
    writeFileSync(join(dir, '.git', 'info', 'exclude'), 'a.txt\n')
    writeFileSync(join(dir, 'a.txt'), 'ignored\n')
    expect((await run(dir, { type: 'discard', files: ['r.txt'] })).ok).toBe(false)
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('ignored\n')
    rmSync(join(dir, 'a.txt'))
    writeFileSync(join(dir, '.git', 'info', 'exclude'), '')
    expect((await run(dir, { type: 'discard', files: ['r.txt'] })).ok).toBe(true)

    g('mv', 'a.txt', 'A.txt')
    expect((await run(dir, { type: 'discard', files: ['A.txt'] })).ok).toBe(true)
    expect(await paths()).toEqual([])
  })

  it('rejects unsafe input and reports git errors as-is', async () => {
    expect(await run(dir, { type: 'stage', files: ['../x'] })).toMatchObject({ ok: false })
    expect(await run(dir, { type: 'switchBranch', name: '--orphan' })).toMatchObject({ ok: false })
    expect(await run(dir, { type: 'stashPop', ref: 'HEAD' })).toMatchObject({ ok: false })
    const r = await run(dir, { type: 'switchBranch', name: 'nope' })
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('nope') })
  })

  it('pull and push against a local bare remote', async () => {
    const remote = mkdtempSync(join(tmpdir(), 'hub-git-remote-'))
    try {
      execFileSync('git', ['init', '-q', '--bare', '-b', 'main'], { cwd: remote })
      g('remote', 'add', 'origin', remote)
      expect((await run(dir, { type: 'push', force: false })).ok).toBe(true) // sets upstream
      const st = await status(dir)
      expect(st.upstream).toBe('origin/main')
      expect((await run(dir, { type: 'fetch' })).ok).toBe(true)
      expect((await run(dir, { type: 'pull' })).ok).toBe(true)
    } finally {
      rmSync(remote, { recursive: true, force: true })
    }
  })
})

describe('project in a subfolder of a repo', () => {
  it('previews, stages, unstages and discards root-relative paths', async () => {
    const sub = join(dir, 'sub')
    mkdirSync(sub)
    writeFileSync(join(sub, 's.txt'), 'new\n')
    const state = async (): Promise<string | undefined> => (await status(sub)).files.find((f) => f.path === 'sub/s.txt')?.index

    expect(await diff(sub, 'sub/s.txt', false)).toContain('+new')
    expect((await run(sub, { type: 'stage', files: ['sub/s.txt'] })).ok).toBe(true)
    expect(await state()).toBe('A')
    expect(await diff(sub, 'sub/s.txt', true)).toContain('+new')
    expect((await run(sub, { type: 'unstage', files: ['sub/s.txt'] })).ok).toBe(true)
    expect(await state()).toBe('?')
    expect((await run(sub, { type: 'discard', files: ['sub/s.txt'] })).ok).toBe(true)
    expect(existsSync(join(sub, 's.txt'))).toBe(false)
  })
})

describe('file names that look like globs', () => {
  it('touches only the named file', async () => {
    const names = ['[id].txt', 'i.txt']
    for (const n of names) writeFileSync(join(dir, n), 'new\n')
    const index = async (): Promise<Array<string | undefined>> => {
      const { files } = await status(dir)
      return names.map((n) => files.find((f) => f.path === n)?.index)
    }

    expect((await run(dir, { type: 'stage', files: ['[id].txt'] })).ok).toBe(true)
    expect(await index()).toEqual(['A', '?'])
    expect((await run(dir, { type: 'stage', files: ['i.txt'] })).ok).toBe(true)
    expect(await diff(dir, '[id].txt', true)).not.toContain('b/i.txt')
    expect((await run(dir, { type: 'unstage', files: ['[id].txt'] })).ok).toBe(true)
    expect(await index()).toEqual(['?', 'A'])
    expect((await run(dir, { type: 'discard', files: ['[id].txt'] })).ok).toBe(true)
    expect(names.map((n) => existsSync(join(dir, n)))).toEqual([false, true])
    expect((await run(dir, { type: 'discard', files: ['i.txt'] })).ok).toBe(true)
  })

  it('diffs and restores only the named committed file', async () => {
    const names = ['[id].txt', 'i.txt']
    const read = (n: string): string => readFileSync(join(dir, n), 'utf8')
    for (const n of names) writeFileSync(join(dir, n), 'old\n')
    g('add', '.')
    g('commit', '-q', '-m', 'glob names')
    for (const n of names) writeFileSync(join(dir, n), 'changed\n')

    expect(await diff(dir, '[id].txt', false)).not.toContain('b/i.txt')
    expect((await run(dir, { type: 'discard', files: ['[id].txt'] })).ok).toBe(true)
    expect(read('[id].txt')).toContain('old')
    expect(read('i.txt')).toContain('changed')
    g('restore', 'i.txt')
  })
})
