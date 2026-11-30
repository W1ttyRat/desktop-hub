// IPC: Usage, plan limit and stats contracts.
import type { UsageEntry } from '../metrics/usage'
import type { LimitsView } from '../metrics/limits'
import type { StatKind, StatsData, StatsRequest } from '../metrics/stats'

export interface UsageData {
  entries: UsageEntry[]
  titles: Record<string, string>
}

/** Part of `window.hub`; see HubApi in ./index. */
export interface MetricsApi {
  usage: {
    /** All stored entries plus session titles (by session id) for the list. */
    get(): Promise<UsageData>
    clear(): Promise<void>
    /** Save a CSV through a save dialog; the path, or null when cancelled. */
    exportCsv(): Promise<string | null>
    onChanged(cb: () => void): () => void
  }
  limits: {
    /** Plan limits (5-hour + weekly): the last snapshot and whether a refresh can run now. */
    get(): Promise<LimitsView>
    /** Throttled to one usage call per minute; needs an open session. */
    refresh(): Promise<LimitsView>
    onChanged(cb: (v: LimitsView) => void): () => void
  }
  stats: {
    /** Aggregated series for the charts (phase 31). */
    get(req: StatsRequest): Promise<StatsData>
    /** Log a mascot interaction (only 'poke' / 'praise' are accepted from the renderer). */
    log(kind: StatKind): Promise<void>
    /** Delete the event log (usage and git stay). */
    clear(): Promise<void>
    info(): Promise<{ events: number; today: string }>
    onChanged(cb: () => void): () => void
  }
}

export const metricsChannels = {
  usageGet: 'usage:get',
  usageClear: 'usage:clear',
  usageExport: 'usage:export',
  usageChanged: 'usage:changed',
  limitsGet: 'limits:get',
  limitsRefresh: 'limits:refresh',
  limitsChanged: 'limits:changed',
  statsGet: 'stats:get',
  statsLog: 'stats:log',
  statsClear: 'stats:clear',
  statsInfo: 'stats:info',
  statsChanged: 'stats:changed'
} as const
