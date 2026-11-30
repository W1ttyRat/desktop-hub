import { useEffect, useState } from 'react'
import type { StatsData, StatsPeriod } from '@shared/metrics/stats'

/** Loads aggregated statistics and refreshes (debounced) when usage or the event log changes. */
export function useStats(days: StatsPeriod, project: string | null): { data: StatsData | null; error: string | null } {
  const [data, setData] = useState<StatsData | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = (): void => {
      window.hub.stats
        .get({ days, project })
        .then((d) => {
          if (!live) return
          setData(d)
          setError(null)
        })
        .catch((e: unknown) => live && setError(e instanceof Error ? e.message : 'Could not load statistics'))
    }
    const later = (): void => {
      clearTimeout(timer)
      timer = setTimeout(load, 800)
    }
    load()
    const offs = [window.hub.usage.onChanged(later), window.hub.stats.onChanged(later)]
    return () => {
      live = false
      clearTimeout(timer)
      offs.forEach((o) => o())
    }
  }, [days, project])
  return { data, error }
}
