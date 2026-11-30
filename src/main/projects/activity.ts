// Collects the git side of project activity (last commit, recent commits, changed files) and caches it.
// No Electron imports here so it runs under Vitest.
import { USE_WINDOW_DAYS, type GitActivity } from '@shared/projects/projectList'
import { commitTimes } from '../git/gitRun'
import { readGitInfo } from './gitInfo'

export const ACTIVITY_TTL_MS = 60_000
const PARALLEL = 3
const MAX_TIMES = 500

export async function readGitActivity(path: string): Promise<GitActivity> {
  const info = await readGitInfo(path)
  if (!info.isRepo) return { lastCommit: null, commitTimes: [], dirty: false }
  const times = await commitTimes(path, USE_WINDOW_DAYS)
  return { lastCommit: info.lastCommit?.time ?? null, commitTimes: times.slice(0, MAX_TIMES), dirty: info.dirtyCount > 0 }
}

export interface ActivityTarget {
  key: string
  path: string
}

export interface ActivityCache {
  get(key: string): GitActivity | undefined
  /**
   * Reads every stale project, a few at a time. Resolves true when anything differs from the cache.
   * A call made while one is running joins it.
   */
  refresh(targets: readonly ActivityTarget[]): Promise<boolean>
}

export interface ActivityKv {
  get(): Record<string, GitActivity>
  set(v: Record<string, GitActivity>): void
}

/** The saved cache gives a settled order right after a restart; fresh git data replaces it in the background. */
export function createActivityCache(
  kv: ActivityKv,
  read: (path: string) => Promise<GitActivity> = readGitActivity,
  now: () => number = Date.now
): ActivityCache {
  let data: Map<string, GitActivity> | null = null
  const readAt = new Map<string, number>()
  let running: Promise<boolean> | null = null
  const load = (): Map<string, GitActivity> => (data ??= new Map(Object.entries(kv.get())))

  async function run(targets: readonly ActivityTarget[]): Promise<boolean> {
    const queue = targets.filter((t) => now() - (readAt.get(t.key) ?? -Infinity) >= ACTIVITY_TTL_MS)
    let changed = false
    const worker = async (): Promise<void> => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        try {
          const fresh = await read(t.path)
          readAt.set(t.key, now())
          if (JSON.stringify(load().get(t.key)) !== JSON.stringify(fresh)) {
            load().set(t.key, fresh)
            changed = true
          }
        } catch (e) {
          console.warn('[projects] activity failed:', e instanceof Error ? e.message : e)
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker))
    if (changed) kv.set(Object.fromEntries(load()))
    return changed
  }

  return {
    get: (key) => load().get(key),
    refresh: (targets) => (running ??= run(targets).finally(() => (running = null)))
  }
}
