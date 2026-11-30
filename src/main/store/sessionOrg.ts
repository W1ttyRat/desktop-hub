import Store from 'electron-store'
import { pathKey } from '../projects/scanner'
import { protectedIds, sanitizeOrg, type SessionOrg } from '@shared/projects/sessionOrg'

export interface SessionOrgStore {
  get(path: string): SessionOrg
  set(path: string, org: unknown): void
  /** Pinned, named or grouped session ids in every project (kept in the capped session index). */
  allProtected(): Set<string>
}

export interface SessionOrgKv {
  get(): Record<string, SessionOrg>
  set(v: Record<string, SessionOrg>): void
}

export function createSessionOrgStoreOn(kv: SessionOrgKv): SessionOrgStore {
  return {
    get: (p) => sanitizeOrg(kv.get()[pathKey(p)]),
    set: (p, org) => kv.set({ ...kv.get(), [pathKey(p)]: sanitizeOrg(org) }),
    allProtected: () => new Set(Object.values(kv.get()).flatMap((o) => protectedIds(sanitizeOrg(o))))
  }
}

let shared: SessionOrgStore | null = null

/** Names, pins, groups and order of past sessions, per project, in the hub's userData (`session-org.json`). */
export function createSessionOrgStore(): SessionOrgStore {
  if (shared) return shared
  const store = new Store<{ orgs: Record<string, SessionOrg> }>({
    name: 'session-org',
    clearInvalidConfig: true,
    defaults: { orgs: {} }
  })
  shared = createSessionOrgStoreOn({ get: () => store.get('orgs'), set: (v) => store.set('orgs', v) })
  return shared
}
