import Store from 'electron-store'
import { sanitizeSnapshot, type LimitsSnapshot } from '@shared/metrics/limits'

/** Last known plan-limit numbers (`limits.json` in userData): percentages and times only. */
export function createLimitsStore(): { load(): LimitsSnapshot; save(s: LimitsSnapshot): void } {
  const store = new Store<{ snapshot: unknown }>({ name: 'limits', clearInvalidConfig: true, defaults: { snapshot: null } })
  return { load: () => sanitizeSnapshot(store.get('snapshot')), save: (s) => store.set('snapshot', s) }
}
