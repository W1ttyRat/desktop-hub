// Phase 23: git toolbar contracts + pure output parsers (shared so main and tests use the same code).

export interface GitFile {
  path: string
  /** Index (staged) status letter, ' ' when none; '?' for untracked. */
  index: string
  /** Worktree status letter, ' ' when none; '?' for untracked. */
  worktree: string
  /** Rename source, when the entry is a rename/copy. */
  from?: string
}

export interface GitStatus {
  isRepo: boolean
  branch: string | null
  upstream: string | null
  ahead: number
  behind: number
  files: GitFile[]
}

export interface GitBranch {
  name: string
  current: boolean
  /** Remote-tracking branch with no local counterpart (switching creates a tracking branch). */
  remote: boolean
  upstream: string | null
}

export interface GitLogEntry {
  hash: string
  author: string
  time: number
  subject: string
}

export interface GitStash {
  ref: string
  message: string
}

/** Every write operation. Destructive ones are confirmed in the UI before they are sent. */
export type GitAction =
  | { type: 'stage'; files: string[] }
  | { type: 'unstage'; files: string[] }
  | { type: 'discard'; files: string[] }
  | { type: 'commit'; message: string }
  | { type: 'fetch' }
  | { type: 'pull' }
  | { type: 'push'; force: boolean }
  | { type: 'switchBranch'; name: string }
  | { type: 'createBranch'; name: string }
  | { type: 'deleteBranch'; name: string; force: boolean }
  | { type: 'stashPush'; message: string }
  | { type: 'stashPop'; ref: string }
  | { type: 'stashDrop'; ref: string }

/** Git's own output/errors are passed through as-is. */
export type GitActionResult = { ok: true; output: string } | { ok: false; error: string }
export type GitMessageResult = { ok: true; text: string } | { ok: false; error: string }

export const notRepoStatus = (): GitStatus => ({ isRepo: false, branch: null, upstream: null, ahead: 0, behind: 0, files: [] })

/** `git status --porcelain=v1 -z -b` */
export function parseStatusZ(out: string): GitStatus {
  const parts = out.split('\0')
  const head = parts.shift() ?? ''
  let branch: string | null = null
  let upstream: string | null = null
  let ahead = 0
  let behind = 0
  if (head.startsWith('## ')) {
    const h = head.slice(3)
    const noCommits = h.match(/^(?:No commits yet on|Initial commit on) (.+)$/)
    if (noCommits) branch = noCommits[1] ?? null
    else if (h.startsWith('HEAD (no branch)')) branch = null
    else {
      const m = h.match(/^(.+?)(?:\.\.\.(\S+))?(?: \[(.*)\])?$/)
      branch = m?.[1] ?? null
      upstream = m?.[2] ?? null
      const track = m?.[3] ?? ''
      ahead = Number(track.match(/ahead (\d+)/)?.[1] ?? 0)
      behind = Number(track.match(/behind (\d+)/)?.[1] ?? 0)
    }
  }
  const files: GitFile[] = []
  for (let i = 0; i < parts.length; i++) {
    const e = parts[i]
    if (!e || e.length < 4) continue
    const index = e[0] ?? ' '
    const worktree = e[1] ?? ' '
    const f: GitFile = { path: e.slice(3), index, worktree }
    if (index === 'R' || index === 'C' || worktree === 'R' || worktree === 'C') f.from = parts[++i]
    files.push(f)
  }
  return { isRepo: true, branch, upstream, ahead, behind, files }
}

export const isUntracked = (f: GitFile): boolean => f.index === '?'
export const isStaged = (f: GitFile): boolean => f.index !== ' ' && f.index !== '?'
export const hasUnstaged = (f: GitFile): boolean => f.worktree !== ' ' || f.index === '?'

/** `git branch -a --format=%(HEAD)%x09%(refname)%x09%(upstream:short)` */
export function parseBranches(out: string): GitBranch[] {
  const rows = out.split(/\r?\n/).filter(Boolean).map((l) => l.split('\t'))
  const locals = new Set<string>()
  const list: GitBranch[] = []
  for (const [head, ref, up] of rows) {
    if (!ref?.startsWith('refs/heads/')) continue
    const name = ref.slice('refs/heads/'.length)
    locals.add(name)
    list.push({ name, current: head === '*', remote: false, upstream: up || null })
  }
  for (const [, ref] of rows) {
    if (!ref?.startsWith('refs/remotes/')) continue
    const full = ref.slice('refs/remotes/'.length) // origin/feature
    const slash = full.indexOf('/')
    const name = slash >= 0 ? full.slice(slash + 1) : full
    if (name === 'HEAD' || locals.has(name) || list.some((b) => b.remote && b.name === name)) continue
    list.push({ name, current: false, remote: true, upstream: full })
  }
  return list
}

/** `git log --format=%h%x1f%an%x1f%ct%x1f%s` */
export function parseLog(out: string): GitLogEntry[] {
  return out
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => l.split('\x1f'))
    .filter((p) => p.length >= 4)
    .map(([hash, author, ct, ...subject]) => ({
      hash: hash ?? '',
      author: author ?? '',
      time: Number(ct) * 1000,
      subject: subject.join('\x1f')
    }))
}

/** `git stash list --format=%gd%x1f%gs` */
export function parseStashes(out: string): GitStash[] {
  return out
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const [ref, ...msg] = l.split('\x1f')
      return { ref: ref ?? '', message: msg.join('\x1f') }
    })
}

/** Human label for a file's status. */
export function fileLabel(f: GitFile): string {
  if (isUntracked(f)) return 'new'
  const c = isStaged(f) ? f.index : f.worktree
  const names: Record<string, string> = { M: 'modified', A: 'added', D: 'deleted', R: 'renamed', C: 'copied', U: 'conflict', T: 'type' }
  return names[c] ?? c
}

/** Names git accepts but we refuse to pass along (option injection, odd chars). */
export function validRefName(n: unknown): n is string {
  return (
    typeof n === 'string' && n.length > 0 && n.length < 200 && !n.startsWith('-') &&
    // eslint-disable-next-line no-control-regex
    !/[\s~^:?*[\\\x00-\x1f\x7f]/.test(n) && !n.includes('..')
  )
}
export const validStashRef = (r: unknown): r is string => typeof r === 'string' && /^stash@\{\d+\}$/.test(r)
export function validRelPath(p: unknown): p is string {
  return (
    typeof p === 'string' && p.length > 0 && !p.startsWith('-') && !/^([a-zA-Z]:|[\\/])/.test(p) &&
    !p.split(/[\\/]/).includes('..') && !p.includes('\0')
  )
}

/** Prompt for the one-shot commit message writer. */
export function commitMessagePrompt(stat: string, diff: string, cap = 24_000): string {
  const body = diff.length > cap ? `${diff.slice(0, cap)}\n[diff truncated]` : diff
  return (
    'Write a git commit message for the staged changes below. Use a short imperative subject line (max 72 characters), ' +
    'and only if useful a blank line and a brief body. Reply with the commit message only: no quotes, no code fences, no preamble.\n\n' +
    `Summary:\n${stat}\n\nDiff:\n${body}`
  )
}

/** Strip fences/quotes a model may wrap around the message. */
export function cleanCommitMessage(text: string): string {
  let t = text.trim()
  const fence = t.match(/^```[a-z]*\n([\s\S]*?)\n?```$/)
  if (fence) t = (fence[1] ?? '').trim()
  return t.replace(/^["'`]+|["'`]+$/g, '').trim()
}
