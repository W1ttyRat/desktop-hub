import Store from 'electron-store'
import { pathKey } from '../projects/scanner'
import { dedupeRules, ruleKey, type PermissionRule } from '../claude/permissions'

export interface PermissionStore {
  list(cwd: string): PermissionRule[]
  add(cwd: string, rules: PermissionRule[]): void
  remove(cwd: string, rule: PermissionRule): void
}

/** Backing storage seam so the logic is testable without electron-store. */
export interface KeyValue {
  get(): Record<string, PermissionRule[]>
  set(v: Record<string, PermissionRule[]>): void
}

export function createPermissionStoreOn(kv: KeyValue): PermissionStore {
  return {
    list: (cwd) => kv.get()[pathKey(cwd)] ?? [],
    add: (cwd, rules) => {
      const all = kv.get()
      const k = pathKey(cwd)
      kv.set({ ...all, [k]: dedupeRules([...(all[k] ?? []), ...rules]) })
    },
    remove: (cwd, rule) => {
      const all = kv.get()
      const k = pathKey(cwd)
      kv.set({ ...all, [k]: (all[k] ?? []).filter((r) => ruleKey(r) !== ruleKey(rule)) })
    }
  }
}

/** Always-allow rules per project path, kept in the hub's own store, never inside the project's `.claude/`. */
export function createPermissionStore(): PermissionStore {
  const store = new Store<{ rules: Record<string, PermissionRule[]> }>({
    name: 'permissions',
    clearInvalidConfig: true,
    defaults: { rules: {} }
  })
  return createPermissionStoreOn({ get: () => store.get('rules'), set: (v) => store.set('rules', v) })
}
