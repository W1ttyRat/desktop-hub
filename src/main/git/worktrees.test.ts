// Tests session worktrees (create, list, merge, remove) against real git repositories in a temp folder.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseWorktreeList, worktreeBranchName } from '@shared/git/worktree'
import { baseBranch, createWorktree, listWorktrees, mergeWorktree, removeWorktree, worktreeOwner } from './worktrees'

let root = ''
let dir = ''
const g = (cwd: string, ...a: string[]): string => execFileSync('git', a, { cwd, encoding: 'utf8' })
const commit = (cwd: string, file: string, text: string): void => {
  writeFileSync(join(cwd, file), text)
  g(cwd, 'add', '.')
  g(cwd, 'commit', '-q', '-m', file)
}

beforeEach(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'hub-wt-')))
  dir = join(root, 'proj')
  mkdirSync(dir)
  g(dir, 'init', '-q', '-b', 'main')
  g(dir, 'config', 'user.email', 't@example.com')
  g(dir, 'config', 'user.name', 'Tester')
  g(dir, 'config', 'commit.gpgsign', 'false')
  g(dir, 'config', 'core.autocrlf', 'false')
  commit(dir, 'a.txt', 'one\n')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('worktree helpers', () => {
  it('parses the porcelain list and names branches', () => {
    expect(parseWorktreeList('worktree /a\nHEAD 1\nbranch refs/heads/main\n\nworktree /b\nHEAD 2\ndetached\n')).toEqual([
      { path: '/a', branch: 'main' },
      { path: '/b', branch: null }
    ])
    expect(worktreeBranchName(new Date(2026, 0, 2, 3, 4, 5))).toBe('wt-20260102-030405')
  })

  it('is not available outside a repo root or without commits', async () => {
    expect(await baseBranch(root)).toBeNull()
    mkdirSync(join(dir, 'sub'))
    expect(await baseBranch(join(dir, 'sub'))).toBeNull()
    expect(await baseBranch(dir)).toBe('main')
    await expect(createWorktree(root)).rejects.toThrow(/git repository/)
  })
})

describe('worktree lifecycle', () => {
  it('keeps edits apart, merges and removes', async () => {
    const now = new Date()
    const a = await createWorktree(dir, now)
    const b = await createWorktree(dir, now)
    expect(a.path).toBe(join(`${dir}-worktrees`, a.branch))
    expect(b.branch).toBe(`${a.branch}-2`)
    expect(await worktreeOwner(a.path, [dir])).toBe(dir)
    expect(await worktreeOwner(join(`${dir}-worktrees`, 'other'), [dir])).toBeNull()

    writeFileSync(join(a.path, 'new.txt'), 'x\n')
    expect(existsSync(join(dir, 'new.txt'))).toBe(false)
    expect((await listWorktrees(dir)).find((w) => w.branch === a.branch)).toMatchObject({ base: 'main', dirty: 1 })

    expect(await mergeWorktree(dir, a.path)).toMatchObject({ ok: false, error: expect.stringContaining('Commit') })
    expect((await removeWorktree(dir, a.path, false)).ok).toBe(false)

    commit(a.path, 'new.txt', 'x\n')
    expect((await mergeWorktree(dir, a.path)).ok).toBe(true)
    expect(existsSync(join(dir, 'new.txt'))).toBe(true)

    expect(await removeWorktree(dir, a.path, false)).toMatchObject({ ok: true, output: expect.stringContaining('merged branch') })
    writeFileSync(join(b.path, 'junk.txt'), 'y\n')
    expect((await removeWorktree(dir, b.path, true)).ok).toBe(true)
    expect(await listWorktrees(dir)).toEqual([])
    expect(existsSync(`${dir}-worktrees`)).toBe(false)
  }, 60_000)

  it('lists the ignored files removal would delete, without rebuildable folders', async () => {
    commit(dir, '.gitignore', '.env*\nnode_modules/\nsecrets/\n')
    const w = await createWorktree(dir)
    writeFileSync(join(w.path, '.env.local'), 'x\n')
    for (const folder of ['node_modules', 'secrets']) {
      mkdirSync(join(w.path, folder))
      writeFileSync(join(w.path, folder, 'f'), 'x\n')
    }
    expect((await listWorktrees(dir))[0]).toMatchObject({ dirty: 0, ignored: ['.env.local', 'secrets/'] })
  }, 60_000)

  it('stops on conflicts, lists them and undoes the merge', async () => {
    const w = await createWorktree(dir)
    commit(w.path, 'a.txt', 'theirs\n')
    commit(dir, 'a.txt', 'ours\n')
    const r = await mergeWorktree(dir, w.path)
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('a.txt') })
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('ours\n')
    expect(g(dir, 'status', '--porcelain')).toBe('')
    expect(await removeWorktree(dir, w.path, false)).toMatchObject({ ok: true, output: expect.stringContaining('was kept') })
  }, 60_000)
})
