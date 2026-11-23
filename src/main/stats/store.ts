import Store from 'electron-store'
import { appendEvent, sanitizeEvents, type StatEvent } from '@shared/stats'

export interface StatsKv {
  get(): unknown
  set(v: StatEvent[]): void
}

export interface StatsStore {
  list(): StatEvent[]
  add(e: StatEvent, now?: number): void
  clear(): void
}

export function createStatsStoreOn(kv: StatsKv): StatsStore {
  return {
    list: () => sanitizeEvents(kv.get()),
    add: (e, now = Date.now()) => kv.set(appendEvent(sanitizeEvents(kv.get()), e, now)),
    clear: () => kv.set([])
  }
}

/** The light event log lives in userData (`stats.json`): timestamp + kind + project, nothing else. */
export function createStatsStore(): StatsStore {
  const store = new Store<{ events: StatEvent[] }>({ name: 'stats', clearInvalidConfig: true, defaults: { events: [] } })
  return createStatsStoreOn({ get: () => store.get('events'), set: (v) => store.set('events', v) })
}
