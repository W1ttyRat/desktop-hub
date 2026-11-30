// Phase 69: git worktrees for parallel sessions. They live next to the project in `<project>-worktrees/<branch>`.
// The base branch is kept in the repo's git config, so worktrees left by a crash can still be merged or removed.
import { rmdir } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import type { GitActionResult } from '@shared/git/git'
import {
  parseWorktreeList, WORKTREES_SUFFIX, worktreeBranchName,
  type GitWorktreeEntry, type WorktreeInfo, type WorktreeRef
} from '@shared/git/worktree'
import { pathKey } from '../projects/scanner'
import { git, GitError, status } from './gitRun'

const CHECKOUT_MS = 120_000

/** Ignored folders that can be rebuilt, so losing them needs no warning. */
const REBUILDABLE = new Set(['node_modules', 'dist', 'out', 'build', 'release', 'coverage', 'target', '.next', '.vite', '__pycache__', '.venv'])

export const worktreesDir = (project: string): string => resolve(project) + WORKTREES_SUFFIX

const succeeds = (p: Promise<unknown>): Promise<boolean> => p.then(() => true, () => false)

async function allWorktrees(project: string): Promise<GitWorktreeEntry[]> {
  const out = await git(project, ['worktree', 'list', '--porcelain'])
  return parseWorktreeList(out).map((w) => ({ ...w, path: resolve(w.path) }))
}

async function ignoredFiles(path: string): Promise<string[]> {
  // `--directory` lists a wholly ignored folder once instead of every file in it. No folder, nothing to lose.
  const out = await git(path, ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory']).catch(() => '')
  // The last part is skipped for files, so a file that happens to be named `build` or `out` is still listed.
  return out.split('\0').filter((f) => f && !f.split('/').slice(0, -1).some((part) => REBUILDABLE.has(part)))
}

/** The current branch when a worktree can be made from this folder, else null. */
export async function baseBranch(project: string): Promise<string | null> {
  try {
    // A subfolder of a repo is refused: the worktree would check out the whole repository.
    if ((await git(project, ['rev-parse', '--is-inside-work-tree', '--show-prefix'])).trim() !== 'true') return null
    await git(project, ['rev-parse', '--verify', '-q', 'HEAD'])
    return (await git(project, ['symbolic-ref', '--short', '-q', 'HEAD'])).trim() || null
  } catch {
    return null
  }
}

/** The hub's worktrees of this project: those inside `<project>-worktrees`. */
async function ownWorktrees(project: string): Promise<WorktreeRef[]> {
  const root = pathKey(worktreesDir(project))
  const all = await allWorktrees(project).catch(() => [])
  return all.flatMap((w) => (w.branch && pathKey(dirname(w.path)) === root ? [{ path: w.path, branch: w.branch }] : []))
}

export async function listWorktrees(project: string, isOpen: (path: string) => boolean = () => false): Promise<WorktreeInfo[]> {
  return Promise.all(
    (await ownWorktrees(project)).map(async (w) => ({
      ...w,
      base: await git(project, ['config', '--get', `branch.${w.branch}.hubBase`]).then((s) => s.trim() || null, () => null),
      dirty: (await status(w.path)).files.length,
      ignored: await ignoredFiles(w.path),
      open: isOpen(w.path)
    }))
  )
}

/** The project that `path` is a hub worktree of, if it is one of `projects`. */
export async function worktreeOwner(path: string, projects: readonly string[]): Promise<string | null> {
  const parent = dirname(resolve(path))
  if (!basename(parent).endsWith(WORKTREES_SUFFIX)) return null
  const owner = projects.find((p) => pathKey(worktreesDir(p)) === pathKey(parent))
  if (!owner) return null
  return (await ownWorktrees(owner)).some((w) => pathKey(w.path) === pathKey(path)) ? owner : null
}

/** New branch from the project's current branch, checked out in its own folder. */
export async function createWorktree(project: string, now = new Date()): Promise<WorktreeRef> {
  const base = await baseBranch(project)
  if (!base) throw new GitError('A new branch needs a git repository root with a checked-out branch and at least one commit.')
  const stem = worktreeBranchName(now)
  let branch = stem
  for (let n = 2; await succeeds(git(project, ['rev-parse', '--verify', '-q', `refs/heads/${branch}`])); n++) branch = `${stem}-${n}`
  const path = join(worktreesDir(project), branch)
  await git(project, ['worktree', 'add', '-q', '-b', branch, path, 'HEAD'], { timeout: CHECKOUT_MS })
  await git(project, ['config', `branch.${branch}.hubBase`, base])
  return { path, branch }
}

async function need(project: string, path: string): Promise<WorktreeInfo> {
  const w = (await listWorktrees(project)).find((x) => pathKey(x.path) === pathKey(path))
  if (!w) throw new GitError('Unknown worktree')
  return w
}

const fail = (e: unknown): GitActionResult => ({ ok: false, error: e instanceof Error ? e.message : String(e) })

/**
 * Merges the worktree's branch into its base (fast-forward when possible), in whichever folder has the base
 * checked out. On conflicts the merge is undone, so that folder stays usable, and the files are listed.
 */
export async function mergeWorktree(project: string, path: string): Promise<GitActionResult> {
  try {
    const w = await need(project, path)
    if (!w.base) throw new GitError(`The base branch of ${w.branch} is not known.`)
    if (w.dirty > 0) throw new GitError(`Commit the ${w.dirty} uncommitted file(s) in the worktree first.`)
    const target = (await allWorktrees(project)).find((x) => x.branch === w.base)
    if (!target) throw new GitError(`${w.base} is not checked out. Switch the project folder to ${w.base} first.`)
    if (await succeeds(git(target.path, ['rev-parse', '--verify', '-q', 'MERGE_HEAD'])))
      throw new GitError(`Another merge is already in progress in ${target.path}.`)
    try {
      return { ok: true, output: (await git(target.path, ['merge', '--no-edit', w.branch])).trim() }
    } catch (e) {
      const conflicts = (await git(target.path, ['diff', '--name-only', '--diff-filter=U'])).trim()
      if (!conflicts) throw e
      await git(target.path, ['merge', '--abort'])
      throw new GitError(
        `Merge stopped, conflicts in:\n${conflicts}\n\nThe merge was undone. Merge ${w.base} into ${w.branch} in the worktree, resolve the conflicts there, then merge again.`
      )
    }
  } catch (e) {
    return fail(e)
  }
}

/** Removes the folder; `force` also drops uncommitted changes. The branch is deleted only when git sees it as merged. */
export async function removeWorktree(project: string, path: string, force: boolean): Promise<GitActionResult> {
  try {
    const w = await need(project, path)
    await git(project, ['worktree', 'remove', ...(force ? ['--force'] : []), w.path], { timeout: CHECKOUT_MS })
    const deleted = await succeeds(git(project, ['branch', '-d', '--', w.branch]))
    await rmdir(worktreesDir(project)).catch(() => undefined) // only succeeds when empty
    return {
      ok: true,
      output: deleted
        ? `Removed the worktree and the merged branch ${w.branch}.`
        : `Removed the worktree. Branch ${w.branch} has unmerged commits and was kept.`
    }
  } catch (e) {
    return fail(e)
  }
}
