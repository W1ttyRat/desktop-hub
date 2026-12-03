// Phase 23: runs git through execFile (no shell). Errors are returned as git printed them.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import {
  hasUnstaged, isStaged, isUntracked, notRepoStatus, parseBranches, parseLog, parseStashes, parseStatusZ,
  validRefName, validRelPath, validStashRef,
  type GitAction, type GitActionResult, type GitBranch, type GitFile, type GitLogEntry, type GitStash, type GitStatus
} from '@shared/git/git'

const LOCAL_MS = 15_000
const NET_MS = 120_000
const MAX_UNTRACKED = 200_000

export class GitError extends Error {}

export function git(cwd: string, args: string[], opts: { timeout?: number } = {}): Promise<string> {
  return new Promise((resolveP, reject) => {
    execFile(
      'git',
      ['-c', 'core.fsmonitor=false', ...args], // repo config must not run commands
      {
        cwd,
        timeout: opts.timeout ?? LOCAL_MS,
        windowsHide: true,
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'true', GIT_PAGER: 'cat' }
      },
      (err, stdout, stderr) => {
        if (!err) return resolveP(stdout.toString().trim() ? stdout : stderr) // git reports progress and results on stderr
        reject(new GitError((stderr || stdout || err.message).toString().trim() || err.message))
      }
    )
  })
}

export async function status(cwd: string): Promise<GitStatus> {
  try {
    return parseStatusZ(await git(cwd, ['status', '--porcelain=v1', '-z', '-b', '-uall']))
  } catch {
    return notRepoStatus()
  }
}

export async function branches(cwd: string): Promise<GitBranch[]> {
  return parseBranches(await git(cwd, ['branch', '-a', '--format=%(HEAD)%09%(refname)%09%(upstream:short)']))
}

export async function log(cwd: string, limit = 60): Promise<GitLogEntry[]> {
  try {
    return parseLog(await git(cwd, ['log', `-n${limit}`, '--format=%h%x1f%an%x1f%ct%x1f%s']))
  } catch {
    return [] // no commits yet
  }
}

export async function stashes(cwd: string): Promise<GitStash[]> {
  return parseStashes(await git(cwd, ['stash', 'list', '--format=%gd%x1f%gs']))
}

/** status paths are relative to the repo root, which may be above the project folder. */
async function repoRoot(cwd: string): Promise<string> {
  return (await git(cwd, ['rev-parse', '--show-toplevel'])).replace(/\r?\n$/, '')
}

/** Makes git read paths as file names, not globs. Not for every call: `stash` needs pathspec magic internally. */
const LITERAL = '--literal-pathspecs'

function safePath(cwd: string, file: unknown): string {
  if (!validRelPath(file)) throw new GitError(`Invalid file path: ${String(file)}`)
  const root = resolve(cwd)
  const abs = resolve(root, file)
  if (abs !== root && !abs.startsWith(root + sep)) throw new GitError('File is outside the repository')
  return file
}

/** Diff text for one file (staged or working tree); untracked files show their content. */
export async function diff(cwd: string, file: unknown, staged: boolean): Promise<string> {
  const root = await repoRoot(cwd)
  const f = safePath(root, file)
  const st = (await status(root)).files.find((x) => x.path === f)
  if (st && isUntracked(st) && !staged) {
    const abs = join(root, f)
    const size = (await stat(abs)).size
    if (size > MAX_UNTRACKED) return `(new file, ${size} bytes: too large to preview)`
    const text = await readFile(abs, 'utf8')
    if (text.includes('\0')) return '(new binary file)'
    return `(new untracked file)\n${text.split('\n').map((l) => `+${l}`).join('\n')}`
  }
  const out = await git(root, [LITERAL, 'diff', ...(staged ? ['--cached'] : []), '--no-color', '--no-ext-diff', '--no-textconv', '--', f])
  return out || '(no differences)'
}

/** Staged diff for the commit-message writer. */
export async function stagedDiff(cwd: string): Promise<{ stat: string; diff: string }> {
  const [s, d] = await Promise.all([
    git(cwd, ['diff', '--cached', '--stat', '--no-color']),
    git(cwd, ['diff', '--cached', '--no-color', '--no-ext-diff', '--no-textconv'])
  ])
  return { stat: s, diff: d }
}

function files(cwd: string, list: unknown): string[] {
  if (!Array.isArray(list) || list.length === 0) throw new GitError('No files given')
  return list.map((f) => safePath(cwd, f))
}

/** A rename is two index entries: acting on the new path alone leaves the old one deleted. */
function withRenameSources(entries: GitFile[], paths: string[]): string[] {
  return paths.flatMap((p) => {
    const f = entries.find((x) => x.path === p)
    return f?.from && (f.index === 'R' || f.worktree === 'R') ? [p, f.from] : [p]
  })
}

async function perform(cwd: string, a: GitAction): Promise<string> {
  switch (a.type) {
    case 'stage': {
      const root = await repoRoot(cwd)
      return git(root, [LITERAL, 'add', '--', ...files(root, a.files)])
    }
    case 'unstage': {
      const root = await repoRoot(cwd)
      const list = withRenameSources((await status(root)).files, files(root, a.files))
      // `restore --staged` fails before the first commit; `rm --cached` handles that case
      const hasHead = await git(root, ['rev-parse', '--verify', 'HEAD']).then(() => true, () => false)
      return hasHead ? git(root, [LITERAL, 'restore', '--staged', '--', ...list]) : git(root, [LITERAL, 'rm', '--cached', '-r', '-q', '--', ...list])
    }
    case 'discard': {
      const root = await repoRoot(cwd)
      const wanted = files(root, a.files)
      const st = await status(root)
      const out: string[] = []
      const untracked: string[] = []
      const added: string[] = []
      const tracked: string[] = []
      for (const p of wanted) {
        const f = st.files.find((x) => x.path === p)
        if (!f) continue
        if (isUntracked(f)) untracked.push(p)
        else if (f.index === 'A') added.push(p)
        else if (isStaged(f) || hasUnstaged(f)) tracked.push(...withRenameSources(st.files, [p]))
      }
      // restoring a rename source would overwrite a new file created under the old name
      // the disk check covers ignored files, which status does not list; a case-only rename is the same file on Windows
      const clash =
        st.files.find((x) => isUntracked(x) && tracked.includes(x.path))?.path ??
        st.files.find((x) => x.from && tracked.includes(x.from) && x.from.toLowerCase() !== x.path.toLowerCase() && existsSync(join(root, x.from)))?.from
      if (clash) throw new GitError(`Move or delete the untracked file first: ${clash}`)
      if (untracked.length) out.push(await git(root, [LITERAL, 'clean', '-f', '--', ...untracked]))
      if (added.length) out.push(await git(root, [LITERAL, 'rm', '-f', '-q', '--', ...added]))
      if (tracked.length) out.push(await git(root, [LITERAL, 'restore', '--source=HEAD', '--staged', '--worktree', '--', ...tracked]))
      return out.join('')
    }
    case 'commit': {
      const m = typeof a.message === 'string' ? a.message.trim() : ''
      if (!m) throw new GitError('Commit message is empty')
      return git(cwd, ['commit', '-m', m])
    }
    case 'fetch':
      return git(cwd, ['fetch', '--all', '--prune'], { timeout: NET_MS })
    case 'pull':
      return git(cwd, ['pull', '--ff-only'], { timeout: NET_MS })
    case 'push': {
      const st = await status(cwd)
      const flag = a.force === true ? ['--force-with-lease'] : []
      if (!st.upstream && st.branch) return git(cwd, ['push', ...flag, '--set-upstream', 'origin', st.branch], { timeout: NET_MS })
      return git(cwd, ['push', ...flag], { timeout: NET_MS })
    }
    case 'switchBranch':
      if (!validRefName(a.name)) throw new GitError('Invalid branch name')
      return git(cwd, ['switch', a.name])
    case 'createBranch':
      if (!validRefName(a.name)) throw new GitError('Invalid branch name')
      return git(cwd, ['switch', '-c', a.name])
    case 'deleteBranch':
      if (!validRefName(a.name)) throw new GitError('Invalid branch name')
      return git(cwd, ['branch', a.force === true ? '-D' : '-d', '--', a.name])
    case 'stashPush':
      return git(cwd, ['stash', 'push', '--include-untracked', ...(a.message?.trim() ? ['-m', a.message.trim()] : [])])
    case 'stashPop':
      if (!validStashRef(a.ref)) throw new GitError('Invalid stash')
      return git(cwd, ['stash', 'pop', a.ref])
    case 'stashDrop':
      if (!validStashRef(a.ref)) throw new GitError('Invalid stash')
      return git(cwd, ['stash', 'drop', a.ref])
    default:
      throw new GitError('Unknown git action')
  }
}

export async function run(cwd: string, a: GitAction): Promise<GitActionResult> {
  try {
    return { ok: true, output: (await perform(cwd, a)).trim() }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** Phase 31: commit times (ms) of the last `days` days, all branches reachable from HEAD. Empty for non-repos. */
export async function commitTimes(cwd: string, days: number): Promise<number[]> {
  try {
    const out = await git(cwd, ['log', `--since=${Math.max(1, Math.floor(days))}.days`, '--format=%ct'])
    return out.split(/\r?\n/).map((l) => Number(l.trim()) * 1000).filter((n) => Number.isFinite(n) && n > 0)
  } catch {
    return []
  }
}

/** Phase 31: files touched most often in the last `days` days (top `limit`). */
export async function changedFiles(cwd: string, days: number, limit = 8): Promise<Array<{ file: string; count: number }>> {
  try {
    const out = await git(cwd, ['log', `--since=${Math.max(1, Math.floor(days))}.days`, '--name-only', '--format='], { timeout: 30_000 })
    const m = new Map<string, number>()
    for (const l of out.split(/\r?\n/)) if (l.trim()) m.set(l.trim(), (m.get(l.trim()) ?? 0) + 1)
    return [...m.entries()].map(([file, count]) => ({ file, count })).sort((a, b) => b.count - a.count || a.file.localeCompare(b.file)).slice(0, limit)
  } catch {
    return []
  }
}
