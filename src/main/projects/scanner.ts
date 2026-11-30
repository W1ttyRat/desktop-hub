// Lists project folders: the top-level folders of Documents plus manually added folders.
// Reads exactly one directory level and never descends into project contents (node_modules included).
// No Electron imports here so it runs under Vitest.
import { readdir, stat } from 'node:fs/promises'
import type { Dirent, Stats } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import type { Project, ProjectSource } from '@shared/ipc'
import { WORKTREES_SUFFIX } from '@shared/git/worktree'

export interface ScanFs {
  readdir(path: string, opts: { withFileTypes: true }): Promise<Dirent[]>
  stat(path: string): Promise<Stats>
}

const nodeFs: ScanFs = { readdir: (p, o) => readdir(p, o), stat: (p) => stat(p) }

/** Folder names never shown as projects (compared lowercased). */
const SKIP_NAMES = new Set(['node_modules', '$recycle.bin', 'system volume information'])

export interface ScannedFolder {
  path: string
  name: string
  source: ProjectSource
  missing: boolean
}

export interface ProjectPrefs {
  pinned: readonly string[]
  hidden: readonly string[]
}

/** Stable identity for a folder path (case-insensitive on Windows). */
export function pathKey(p: string, platform: NodeJS.Platform = process.platform): string {
  const r = resolve(p)
  return platform === 'win32' ? r.toLowerCase() : r
}

function skipName(name: string): boolean {
  return name.startsWith('.') || SKIP_NAMES.has(name.toLowerCase())
}

async function isDir(p: string, fs: ScanFs): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory()
  } catch {
    return false
  }
}

/**
 * Symlinks/junctions count only if they point at a directory we can list.
 * Windows' legacy junctions ("My Music" etc.) fail with EPERM and drop out.
 */
async function isListableDir(p: string, fs: ScanFs): Promise<boolean> {
  if (!(await isDir(p, fs))) return false
  try {
    await fs.readdir(p, { withFileTypes: true })
    return true
  } catch {
    return false
  }
}

/** Top-level folders of `root`. Returns [] if `root` cannot be read. */
export async function listTopLevelDirs(root: string, fs: ScanFs = nodeFs): Promise<string[]> {
  let entries: Dirent[]
  try {
    entries = await fs.readdir(root, { withFileTypes: true })
  } catch {
    return []
  }
  const names = new Set(entries.map((e) => e.name.toLowerCase()))
  /** `<project>-worktrees` next to its project holds session worktrees (phase 69), not a project. */
  const isWorktrees = (name: string): boolean =>
    name.toLowerCase().endsWith(WORKTREES_SUFFIX) && names.has(name.slice(0, -WORKTREES_SUFFIX.length).toLowerCase())
  const out: string[] = []
  for (const e of entries) {
    if (skipName(e.name) || isWorktrees(e.name)) continue
    const full = join(root, e.name)
    if (e.isDirectory()) out.push(full)
    else if (e.isSymbolicLink() && (await isListableDir(full, fs))) out.push(full)
  }
  return out
}

/** Distinct roots by path key, order kept. */
export function uniqueRoots(roots: readonly string[]): string[] {
  const seen = new Set<string>()
  return roots.map((r) => resolve(r)).filter((r) => !seen.has(pathKey(r)) && seen.add(pathKey(r)))
}

/**
 * Folders of every Documents root first, then manual folders not already listed.
 * Missing manual folders are kept and flagged.
 */
export async function scanFolders(
  opts: { documentsDirs: readonly string[]; manualDirs: readonly string[] },
  fs: ScanFs = nodeFs
): Promise<ScannedFolder[]> {
  const seen = new Set<string>()
  const out: ScannedFolder[] = []
  for (const root of uniqueRoots(opts.documentsDirs)) {
    for (const p of await listTopLevelDirs(root, fs)) {
      if (seen.has(pathKey(p))) continue
      seen.add(pathKey(p))
      out.push({ path: p, name: basename(p), source: 'documents', missing: false })
    }
  }
  for (const raw of opts.manualDirs) {
    const p = resolve(raw)
    const key = pathKey(p)
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ path: p, name: basename(p) || p, source: 'manual', missing: !(await isDir(p, fs)) })
  }
  return out
}

/** Applies pin/hide prefs and sorts: pinned first, then by name. The service adds activity and the saved order. */
export function toProjects(folders: readonly ScannedFolder[], prefs: ProjectPrefs): Project[] {
  const pinned = new Set(prefs.pinned.map((p) => pathKey(p)))
  const hidden = new Set(prefs.hidden.map((p) => pathKey(p)))
  return folders
    .map((f) => ({ ...f, pinned: pinned.has(pathKey(f.path)), hidden: hidden.has(pathKey(f.path)), activity: null }))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}
