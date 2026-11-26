import Store from 'electron-store'
import type { SessionIndexEntry } from '@shared/ipc'
import { pathKey } from '../projects/scanner'

export interface SessionIndex {
  all(): SessionIndexEntry[]
  list(cwd: string): SessionIndexEntry[]
  get(sessionId: string): SessionIndexEntry | undefined
  upsert(entry: SessionIndexEntry): void
}

export interface SessionIndexKv {
  get(): SessionIndexEntry[]
  set(v: SessionIndexEntry[]): void
}

export const MAX_ENTRIES = 200

/**
 * `{ sessionId, cwd, title, firstPrompt, lastUsed }` index; the transcripts themselves stay with the SDK/CLI.
 * Capped at the newest MAX_ENTRIES, but ids from `keep()` (pinned / named / grouped) are never evicted.
 */
export function createSessionIndexOn(kv: SessionIndexKv, keep: () => Set<string> = () => new Set()): SessionIndex {
  return {
    all: () => kv.get(),
    list: (cwd) =>
      kv
        .get()
        .filter((s) => pathKey(s.cwd) === pathKey(cwd))
        .sort((a, b) => b.lastUsed - a.lastUsed),
    get: (id) => kv.get().find((s) => s.sessionId === id),
    upsert: (entry) => {
      const rest = kv.get().filter((s) => s.sessionId !== entry.sessionId)
      const all = [entry, ...rest].sort((a, b) => b.lastUsed - a.lastUsed)
      if (all.length <= MAX_ENTRIES) return kv.set(all)
      const kept = keep()
      kv.set(all.filter((s, i) => i < MAX_ENTRIES || kept.has(s.sessionId)))
    }
  }
}

export function createSessionIndex(keep?: () => Set<string>): SessionIndex {
  const store = new Store<{ sessions: SessionIndexEntry[] }>({
    name: 'sessions',
    clearInvalidConfig: true,
    defaults: { sessions: [] }
  })
  return createSessionIndexOn({ get: () => store.get('sessions'), set: (v) => store.set('sessions', v) }, keep)
}
