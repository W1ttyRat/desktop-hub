import { useEffect, useState } from 'react'
import type { LimitsView } from '@shared/metrics/limits'

/** Phase 39: the plan-limit snapshot from main, plus a clock that ticks each 30 s so countdowns stay honest. */
export function useLimits(): { view: LimitsView | null; now: number } {
  const [view, setView] = useState<LimitsView | null>(null)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    let live = true
    void window.hub.limits.get().then((v) => live && setView(v)).catch(() => undefined)
    const off = window.hub.limits.onChanged((v) => setView(v))
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => {
      live = false
      off()
      clearInterval(t)
    }
  }, [])
  return { view, now }
}
