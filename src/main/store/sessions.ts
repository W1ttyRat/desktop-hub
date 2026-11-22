import Store from 'electron-store'
import type { SessionIndexEntry } from '@shared/ipc'
import { pathKey } from '../projects/scanner'

export interface SessionIndex {
  list(cwd: string): SessionIndexEntry[]
  get(sessionId: string): SessionIndexEntry | undefined
  upsert(entry: SessionIndexEntry): void
}

const MAX_ENTRIES = 200

/** `{ sessionId, cwd, title, lastUsed }` index; the transcripts themselves stay with the SDK/CLI. */
export function createSessionIndex(): SessionIndex {
  const store = new Store<{ sessions: SessionIndexEntry[] }>({
    name: 'sessions',
    clearInvalidConfig: true,
    defaults: { sessions: [] }
  })
  return {
    list: (cwd) =>
      store
        .get('sessions')
        .filter((s) => pathKey(s.cwd) === pathKey(cwd))
        .sort((a, b) => b.lastUsed - a.lastUsed),
    get: (id) => store.get('sessions').find((s) => s.sessionId === id),
    upsert: (entry) => {
      const rest = store.get('sessions').filter((s) => s.sessionId !== entry.sessionId)
      store.set('sessions', [entry, ...rest].sort((a, b) => b.lastUsed - a.lastUsed).slice(0, MAX_ENTRIES))
    }
  }
}
