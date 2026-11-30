import Store from 'electron-store'
import { appendEvent, sanitizeEvents, type StatEvent } from '@shared/metrics/stats'

export interface StatsKv {
  get(): unknown
  set(v: StatEvent[]): void
}

export interface StatsStore {
  list(): StatEvent[]
  add(e: StatEvent, now?: number): void
  clear(): void
  /** Write buffered events now. */
  flush(): void
}

export function createStatsStoreOn(kv: StatsKv): StatsStore {
  // Events wait in memory and are written in one go (a write per tool call rewrote up to 5000 events each time).
  let pending: StatEvent[] = []
  const flush = (): void => {
    if (!pending.length) return
    const batch = pending
    pending = []
    kv.set(batch.reduce((all, e) => appendEvent(all, e, e.t), sanitizeEvents(kv.get())))
  }
  return {
    list: () => (flush(), sanitizeEvents(kv.get())),
    add: (e) => void pending.push(e),
    clear: () => ((pending = []), kv.set([])),
    flush
  }
}

/** The light event log lives in userData (`stats.json`): timestamp + kind + project, nothing else. */
export function createStatsStore(): StatsStore {
  const store = new Store<{ events: StatEvent[] }>({ name: 'stats', clearInvalidConfig: true, defaults: { events: [] } })
  const s = createStatsStoreOn({ get: () => store.get('events'), set: (v) => store.set('events', v) })
  setInterval(s.flush, 5000).unref()
  return s
}
