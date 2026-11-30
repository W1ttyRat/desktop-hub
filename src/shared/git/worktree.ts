// Phase 69: session worktree contracts and pure helpers, shared by main, renderer and tests.

/** The worktree a session runs in (kept with the session so it can be resumed there). */
export interface WorktreeRef {
  path: string
  branch: string
}

export interface WorktreeInfo extends WorktreeRef {
  /** Branch it was created from; null when unknown. */
  base: string | null
  /** Uncommitted files (0 when the folder is gone). */
  dirty: number
  /** Ignored files and folders that removal deletes for good, without dependencies and build output. */
  ignored: string[]
  /** An open session tab runs in it. */
  open: boolean
}

export interface WorktreesInfo {
  /** The project is the root of a git repo with a checked-out branch that has commits. */
  available: boolean
  /** New sessions get a new branch unless unchecked. */
  byDefault: boolean
  /** The hub's worktrees of this project, including ones left behind by a crash. */
  items: WorktreeInfo[]
}

export interface GitWorktreeEntry {
  path: string
  /** null when detached or bare. */
  branch: string | null
}

/** `git worktree list --porcelain` */
export function parseWorktreeList(out: string): GitWorktreeEntry[] {
  const list: GitWorktreeEntry[] = []
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('worktree ')) list.push({ path: line.slice('worktree '.length), branch: null })
    const last = list[list.length - 1]
    if (last && line.startsWith('branch refs/heads/')) last.branch = line.slice('branch refs/heads/'.length)
  }
  return list
}

export const WORKTREES_SUFFIX = '-worktrees'

/** `wt-20261130-142501`; no slashes, so it doubles as the folder name. */
export function worktreeBranchName(now: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `wt-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`
}
