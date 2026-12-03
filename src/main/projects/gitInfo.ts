// Read-only git info for a project folder. Never writes (`--no-optional-locks`, no index refresh).
import { execFile } from 'node:child_process'
import type { GitInfo } from '@shared/ipc'

const NOT_A_REPO: GitInfo = { isRepo: false, branch: null, dirtyCount: 0, ahead: 0, behind: 0, lastCommit: null }

/** Parses `git status --porcelain=v1 -b` plus the one-line `git log -1` output (`hash\tsubject\tunix-seconds`). */
export function parseGitInfo(status: string, log: string): GitInfo {
  const lines = status.split(/\r?\n/).filter(Boolean)
  const head = lines.find((l) => l.startsWith('## ')) ?? ''
  const dirtyCount = lines.filter((l) => !l.startsWith('## ')).length

  let branch: string | null = null
  const noCommits = head.match(/^## (?:No commits yet on|Initial commit on) (.+)$/)
  if (noCommits) branch = noCommits[1] ?? null
  else if (head.startsWith('## HEAD (no branch)')) branch = null
  else {
    const m = head.match(/^## ([^\s]+?)(?:\.\.\.\S+)?(?: \[(.*)\])?$/)
    branch = m?.[1] ?? null
  }
  const track = head.match(/\[(.*)\]$/)?.[1] ?? ''
  const ahead = Number(track.match(/ahead (\d+)/)?.[1] ?? 0)
  const behind = Number(track.match(/behind (\d+)/)?.[1] ?? 0)

  const [hash, subject, ts] = log.trim().split('\t')
  const seconds = Number(ts)
  const lastCommit = hash && subject !== undefined && Number.isFinite(seconds) ? { hash, subject, time: seconds * 1000 } : null
  return { isRepo: true, branch, dirtyCount, ahead, behind, lastCommit }
}

function git(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args], // repo config must not run commands
      { cwd, timeout: 8000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => (err ? reject(err) : resolve(stdout))
    )
  })
}

export async function readGitInfo(cwd: string): Promise<GitInfo> {
  let status: string
  try {
    status = await git(cwd, ['status', '--porcelain=v1', '-b'])
  } catch {
    return NOT_A_REPO // not a repo, or git missing
  }
  const log = await git(cwd, ['log', '-1', '--format=%h%x09%s%x09%ct']).catch(() => '')
  return parseGitInfo(status, log)
}
