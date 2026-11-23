import { describe, expect, it } from 'vitest'
import { parseGitInfo } from './gitInfo'

describe('parseGitInfo', () => {
  it('parses branch, tracking and dirty count', () => {
    const i = parseGitInfo('## main...origin/main [ahead 2, behind 1]\n M a.ts\n?? b.ts\n', 'abc1234\tFix thing\t1700000000\n')
    expect(i).toEqual({
      isRepo: true,
      branch: 'main',
      dirtyCount: 2,
      ahead: 2,
      behind: 1,
      lastCommit: { hash: 'abc1234', subject: 'Fix thing', time: 1700000000000 }
    })
  })
  it('clean branch without upstream', () => {
    const i = parseGitInfo('## feature/x\n', 'abc\ts\t1\n')
    expect(i.branch).toBe('feature/x')
    expect(i.dirtyCount).toBe(0)
    expect(i.ahead).toBe(0)
  })
  it('no commits yet / detached head', () => {
    expect(parseGitInfo('## No commits yet on main\n?? a\n', '')).toMatchObject({ branch: 'main', dirtyCount: 1, lastCommit: null })
    expect(parseGitInfo('## HEAD (no branch)\n', '').branch).toBeNull()
  })
})
