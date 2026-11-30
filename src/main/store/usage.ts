import Store from 'electron-store'
import { sanitizeEntries, type UsageEntry } from '@shared/metrics/usage'

export interface UsageKv {
  get(): unknown
  set(v: UsageEntry[]): void
}

export interface UsageStore {
  list(): UsageEntry[]
  update(fn: (entries: UsageEntry[]) => UsageEntry[]): void
  clear(): void
}

export function createUsageStoreOn(kv: UsageKv): UsageStore {
  return {
    list: () => sanitizeEntries(kv.get()),
    update: (fn) => kv.set(fn(sanitizeEntries(kv.get()))),
    clear: () => kv.set([])
  }
}

/** Usage lives in the hub's own userData (`usage.json`). */
export function createUsageStore(): UsageStore {
  const store = new Store<{ entries: UsageEntry[] }>({ name: 'usage', clearInvalidConfig: true, defaults: { entries: [] } })
  return createUsageStoreOn({ get: () => store.get('entries'), set: (v) => store.set('entries', v) })
}
