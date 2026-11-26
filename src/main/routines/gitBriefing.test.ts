import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Project } from '@shared/ipc'
import { runGitBriefing } from './gitBriefing'

// Uses this repo itself (always a git repo with history) plus an empty non-repo folder.
const proj = (name: string, path: string): Project => ({ name, path, source: 'manual', missing: false, pinned: false, hidden: false, activity: null })

describe('runGitBriefing', () => {
  it('finds commits in a real repo and ignores non-repos', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'hub-brief-'))
    try {
      const now = Date.now()
      const b = await runGitBriefing([proj('self', process.cwd()), proj('empty', empty)], 0, now)
      const self = b.projects.find((p) => p.name === 'self')
      expect(self?.count).toBeGreaterThan(0)
      expect(self?.commits[0]?.hash).toMatch(/^[0-9a-f]+$/)
      expect(b.projects.some((p) => p.name === 'empty')).toBe(false)
      // A window in the far future has no commits.
      const none = await runGitBriefing([proj('self', process.cwd())], now + 86_400_000, now)
      expect(none.projects.every((p) => p.count === 0)).toBe(true)
    } finally {
      rmSync(empty, { recursive: true, force: true })
    }
  })
})
