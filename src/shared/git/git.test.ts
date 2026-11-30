import { describe, expect, it } from 'vitest'
import {
  cleanCommitMessage, commitMessagePrompt, parseBranches, parseLog, parseStashes, parseStatusZ,
  validRefName, validRelPath, validStashRef
} from './git'

describe('parseStatusZ', () => {
  it('parses branch tracking, files and renames', () => {
    const s = parseStatusZ('## main...origin/main [ahead 2, behind 1]\0 M a.ts\0A  b.ts\0R  new.ts\0old.ts\0?? c d.txt\0')
    expect(s).toMatchObject({ branch: 'main', upstream: 'origin/main', ahead: 2, behind: 1 })
    expect(s.files).toEqual([
      { path: 'a.ts', index: ' ', worktree: 'M' },
      { path: 'b.ts', index: 'A', worktree: ' ' },
      { path: 'new.ts', index: 'R', worktree: ' ', from: 'old.ts' },
      { path: 'c d.txt', index: '?', worktree: '?' }
    ])
  })
  it('no commits yet / detached / no upstream', () => {
    expect(parseStatusZ('## No commits yet on main\0').branch).toBe('main')
    expect(parseStatusZ('## HEAD (no branch)\0').branch).toBeNull()
    expect(parseStatusZ('## feature/x\0')).toMatchObject({ branch: 'feature/x', upstream: null })
  })
})

describe('parseBranches / parseLog / parseStashes', () => {
  it('lists locals and remote-only branches', () => {
    const b = parseBranches('*\trefs/heads/main\torigin/main\n \trefs/heads/dev\t\n \trefs/remotes/origin/HEAD\t\n \trefs/remotes/origin/main\t\n \trefs/remotes/origin/topic\t\n')
    expect(b).toEqual([
      { name: 'main', current: true, remote: false, upstream: 'origin/main' },
      { name: 'dev', current: false, remote: false, upstream: null },
      { name: 'topic', current: false, remote: true, upstream: 'origin/topic' }
    ])
  })
  it('log and stash lines', () => {
    expect(parseLog('abc\x1fAnn\x1f1700000000\x1fFix: a\x1fb\n')).toEqual([{ hash: 'abc', author: 'Ann', time: 1700000000000, subject: 'Fix: a\x1fb' }])
    expect(parseStashes('stash@{0}\x1fOn main: wip\n')).toEqual([{ ref: 'stash@{0}', message: 'On main: wip' }])
  })
})

describe('validation and message helpers', () => {
  it('refuses option-like or odd names and paths', () => {
    expect(validRefName('feat/x')).toBe(true)
    for (const bad of ['-D', 'a b', 'a..b', 'a:b', '']) expect(validRefName(bad)).toBe(false)
    expect(validStashRef('stash@{3}')).toBe(true)
    expect(validStashRef('HEAD')).toBe(false)
    expect(validRelPath('src/a.ts')).toBe(true)
    for (const bad of ['../a', 'C:\\x', '/etc/passwd', '-rf']) expect(validRelPath(bad)).toBe(false)
  })
  it('caps the diff in the prompt and strips fences from the reply', () => {
    expect(commitMessagePrompt('stat', 'x'.repeat(100), 10)).toContain('[diff truncated]')
    expect(cleanCommitMessage('```\nAdd thing\n\nbody\n```')).toBe('Add thing\n\nbody')
    expect(cleanCommitMessage('"Add thing"')).toBe('Add thing')
  })
})
