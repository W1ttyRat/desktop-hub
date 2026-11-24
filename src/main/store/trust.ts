import Store from 'electron-store'
import { pathKey } from '../projects/scanner'

export interface TrustStore {
  has(path: string): boolean
  add(path: string): void
}

export interface TrustKv {
  get(): string[]
  set(v: string[]): void
}

export function createTrustStoreOn(kv: TrustKv): TrustStore {
  return {
    has: (p) => kv.get().includes(pathKey(p)),
    add: (p) => kv.set([...new Set([...kv.get(), pathKey(p)])])
  }
}

/** Folders whose own `.claude/` settings (hooks, MCP servers) the user allowed to load. Lives in userData (`trust.json`). */
export function createTrustStore(): TrustStore {
  const store = new Store<{ folders: string[] }>({ name: 'trust', clearInvalidConfig: true, defaults: { folders: [] } })
  return createTrustStoreOn({ get: () => store.get('folders'), set: (v) => store.set('folders', v) })
}
